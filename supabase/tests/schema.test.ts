/**
 * Schéma Supabase proposé (supabase/migrations), exécuté sur PostgreSQL embarqué avec une doublure de
 * Supabase : isolement des comptes, droits payants vérifiés en base, cycle de vie d'un abonnement,
 * résumé d'analyse sans contenu, consentement au stockage, suppression du compte, privilèges.
 *
 * Les identifiants Stripe ci-dessous (cus_Test…, price_Test…, sub_Test…) sont des données de test dans
 * une base en mémoire détruite à la fin de chaque test : aucun compte ni abonnement Stripe n'existe.
 */
import type { PGlite, PGliteInterface } from '@electric-sql/pglite';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  FORBIDDEN_RECORD_KEYS,
  toAnalysisRecord,
  type AnalysisRecord,
} from '@/lib/cloud/analysis-record';
import { buildRichPdf } from '@/test/pdf-fixtures';
import { analyzeInNode } from '@/test/node-engine';
import {
  anon,
  as,
  createMigratedDatabase,
  rows,
  service,
  signUp,
  user,
  type TestUser,
} from './database';

let template: PGlite;
let db: PGliteInterface;
let RECORD: AnalysisRecord;

beforeAll(async () => {
  template = await createMigratedDatabase();
  RECORD = toAnalysisRecord(await analyzeInNode(await buildRichPdf()));
});

afterAll(async () => {
  await template.close();
});

beforeEach(async () => {
  db = await template.clone();
});

afterEach(async () => {
  await db.close();
});

/* -------------------------------------------------------------------------------------------------- */
/* Données de test                                                                                     */
/* -------------------------------------------------------------------------------------------------- */

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);

interface SubscriptionState {
  subscription: string;
  customer: string;
  price: string;
  status: string;
  stateAt: string;
  livemode: boolean;
  cancelAtPeriodEnd: boolean;
}

async function registerPrice(planId = 'pro', price = 'price_TestPro'): Promise<void> {
  await as(db, service, (tx) =>
    tx.query(
      `insert into billing.prices (stripe_price_id, plan_id, currency, unit_amount, recurring_interval, livemode)
       values ($1, $2, 'eur', 1490, 'month', false)`,
      [price, planId],
    ),
  );
}

async function registerCustomer(account: TestUser, customer = 'cus_TestA'): Promise<void> {
  await as(db, service, (tx) =>
    tx.query(
      `insert into billing.customers (workspace_id, stripe_customer_id, livemode) values ($1, $2, false)`,
      [account.workspaceId, customer],
    ),
  );
}

async function applyState(state: Partial<SubscriptionState> = {}): Promise<string> {
  const s: SubscriptionState = {
    subscription: 'sub_TestA',
    customer: 'cus_TestA',
    price: 'price_TestPro',
    status: 'active',
    stateAt: '2026-12-07T10:00:00Z',
    livemode: false,
    cancelAtPeriodEnd: false,
    ...state,
  };
  return as(db, service, async (tx) => {
    const { rows: result } = await tx.query<{ result: string }>(
      `select billing.apply_subscription_state($1, $2, $3, $4, 1, $5, null, '2027-01-07T10:00:00Z', null, null, $6, $7)
         as result`,
      [s.subscription, s.customer, s.price, s.status, s.cancelAtPeriodEnd, s.livemode, s.stateAt],
    );
    return result[0]?.result ?? '';
  });
}

async function subscribePro(account: TestUser, suffix = 'A'): Promise<void> {
  await registerPrice('pro', `price_TestPro${suffix}`);
  await registerCustomer(account, `cus_Test${suffix}`);
  const result = await applyState({
    subscription: `sub_Test${suffix}`,
    customer: `cus_Test${suffix}`,
    price: `price_TestPro${suffix}`,
  });
  expect(result).toBe('applied');
}

async function planOf(account: TestUser): Promise<string | undefined> {
  const result = await db.query<{ plan_id: string }>(
    'select plan_id from public.workspaces where id = $1',
    [account.workspaceId],
  );
  return result.rows[0]?.plan_id;
}

interface AnalysisRow {
  id: string;
  score: number | null;
  grade: string | null;
  page_count: number | null;
  sha256: string | null;
  engine_version: string;
  access: string;
  problem_count: number;
  warning_count: number;
  unverified_count: number;
  analyzed_at: Date;
}

async function saveAnalysis(
  account: TestUser,
  record: unknown = RECORD,
  links: { versionId?: string; workspaceId?: string } = {},
): Promise<AnalysisRow> {
  return as(db, user(account.id), async (tx) => {
    const result = await tx.query<AnalysisRow>(
      `insert into public.analyses (workspace_id, record, document_version_id)
       values ($1, $2::jsonb, $3) returning *`,
      [links.workspaceId ?? account.workspaceId, JSON.stringify(record), links.versionId ?? null],
    );
    const row = result.rows[0];
    if (!row) throw new Error('Insertion sans résultat');
    return row;
  });
}

async function createDocument(account: TestUser, label = 'Contrat type'): Promise<string> {
  const result = await rows<{ id: string }>(
    db,
    user(account.id),
    'insert into public.documents (workspace_id, label) values ($1, $2) returning id',
    [account.workspaceId, label],
  );
  const id = result[0]?.id;
  if (!id) throw new Error('Document non créé');
  return id;
}

async function addVersion(
  account: TestUser,
  documentId: string,
  sha256: string,
  workspaceId = account.workspaceId,
): Promise<{ id: string; version_number: number }> {
  const result = await rows<{ id: string; version_number: number }>(
    db,
    user(account.id),
    `insert into public.document_versions (document_id, workspace_id, sha256, size_bytes)
     values ($1, $2, $3, 1024) returning id, version_number`,
    [documentId, workspaceId, sha256],
  );
  const version = result[0];
  if (!version) throw new Error('Version non créée');
  return version;
}

const RLS = /row-level security/;
const DENIED = /permission denied/;

/* -------------------------------------------------------------------------------------------------- */

describe('inscription et isolement des comptes', () => {
  it('crée un profil, un espace personnel en offre gratuite et le rôle de propriétaire', async () => {
    const alice = await signUp(db, 'alice@example.test');
    expect(await planOf(alice)).toBe('free');
    const members = await rows<{ role: string }>(
      db,
      user(alice.id),
      'select role from public.workspace_members where workspace_id = $1',
      [alice.workspaceId],
    );
    expect(members).toEqual([{ role: 'owner' }]);
    const profiles = await rows<{ id: string }>(
      db,
      user(alice.id),
      'select id from public.profiles',
    );
    expect(profiles).toEqual([{ id: alice.id }]);
  });

  it('n’ouvre rien aux visiteurs anonymes', async () => {
    await signUp(db, 'alice@example.test');
    for (const table of ['plans', 'workspaces', 'profiles', 'analyses', 'documents', 'consents']) {
      await expect(rows(db, anon, `select * from public.${table}`)).rejects.toThrow(DENIED);
    }
    await expect(
      rows(db, anon, `select * from public.get_workspace_billing(gen_random_uuid())`),
    ).rejects.toThrow(DENIED);
  });

  it('isole les espaces : un utilisateur ne voit ni ne modifie ceux des autres', async () => {
    const alice = await signUp(db, 'alice@example.test');
    const bob = await signUp(db, 'bob@example.test');
    await subscribePro(bob, 'B');
    await saveAnalysis(bob);

    const seen = await rows<{ id: string }>(db, user(alice.id), 'select id from public.workspaces');
    expect(seen).toEqual([{ id: alice.workspaceId }]);
    expect(await rows(db, user(alice.id), 'select * from public.analyses')).toEqual([]);
    expect(
      await rows(db, user(alice.id), 'select * from public.profiles where id = $1', [bob.id]),
    ).toEqual([]);
    const renamed = await rows(
      db,
      user(alice.id),
      `update public.workspaces set name = 'Piraté' where id = $1 returning id`,
      [bob.workspaceId],
    );
    expect(renamed).toEqual([]);
    // Même avec un espace Pro visé, l'insertion dans l'espace d'un autre est refusée.
    await expect(saveAnalysis(alice, RECORD, { workspaceId: bob.workspaceId })).rejects.toThrow(
      RLS,
    );
    expect(
      await rows(db, user(alice.id), 'select * from public.get_workspace_billing($1)', [
        bob.workspaceId,
      ]),
    ).toEqual([]);
  });

  it('interdit à un client de s’attribuer une offre, un rôle ou un abonnement', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await expect(
      rows(db, user(alice.id), `update public.workspaces set plan_id = 'pro' where id = $1`, [
        alice.workspaceId,
      ]),
    ).rejects.toThrow(DENIED);
    await expect(
      rows(
        db,
        user(alice.id),
        `update public.workspace_members set role = 'admin' where user_id = $1`,
        [alice.id],
      ),
    ).rejects.toThrow(DENIED);
    await expect(
      rows(db, user(alice.id), `insert into public.workspaces (name) values ('Autre espace')`),
    ).rejects.toThrow(DENIED);
    await expect(rows(db, user(alice.id), 'select * from billing.subscriptions')).rejects.toThrow(
      DENIED,
    );
    await expect(
      rows(db, user(alice.id), `select billing.sync_workspace_plan($1)`, [alice.workspaceId]),
    ).rejects.toThrow(DENIED);
    const renamed = await rows<{ name: string }>(
      db,
      user(alice.id),
      `update public.workspaces set name = 'Cabinet Martin' where id = $1 returning name`,
      [alice.workspaceId],
    );
    expect(renamed).toEqual([{ name: 'Cabinet Martin' }]);
  });
});

describe('offre gratuite', () => {
  it('refuse l’historique, la bibliothèque, les lots et les modèles sans abonnement', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await expect(saveAnalysis(alice)).rejects.toThrow(RLS);
    await expect(createDocument(alice)).rejects.toThrow(RLS);
    await expect(
      rows(
        db,
        user(alice.id),
        `insert into public.batches (workspace_id, file_count) values ($1, 3)`,
        [alice.workspaceId],
      ),
    ).rejects.toThrow(RLS);
    await expect(
      rows(
        db,
        user(alice.id),
        `insert into public.report_templates (workspace_id, name) values ($1, 'Agence')`,
        [alice.workspaceId],
      ),
    ).rejects.toThrow(RLS);
    const plans = await rows<{ id: string }>(
      db,
      user(alice.id),
      'select id from public.plans order by rank',
    );
    expect(plans.map((plan) => plan.id)).toEqual(['free', 'pro']);
  });
});

describe('cycle de vie d’un abonnement (webhook Stripe)', () => {
  it('ouvre l’offre Pro avec un abonnement actif et la retire à sa fin, sans perte de données', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await registerPrice();
    await registerCustomer(alice);
    expect(await applyState({ status: 'active' })).toBe('applied');
    expect(await planOf(alice)).toBe('pro');
    const saved = await saveAnalysis(alice);

    const billing = await rows<{ plan_id: string; status: string; cancel_at_period_end: boolean }>(
      db,
      user(alice.id),
      'select plan_id, status, cancel_at_period_end from public.get_workspace_billing($1)',
      [alice.workspaceId],
    );
    expect(billing).toEqual([{ plan_id: 'pro', status: 'active', cancel_at_period_end: false }]);

    // Échec de paiement : les droits restent ouverts pendant les nouvelles tentatives de Stripe.
    expect(await applyState({ status: 'past_due', stateAt: '2026-12-08T10:00:00Z' })).toBe(
      'applied',
    );
    expect(await planOf(alice)).toBe('pro');

    expect(await applyState({ status: 'canceled', stateAt: '2026-12-09T10:00:00Z' })).toBe(
      'applied',
    );
    expect(await planOf(alice)).toBe('free');
    await expect(saveAnalysis(alice)).rejects.toThrow(RLS);
    // Les données restent consultables et supprimables.
    expect(await rows(db, user(alice.id), 'select id from public.analyses')).toEqual([
      { id: saved.id },
    ]);
    expect(await rows(db, user(alice.id), 'delete from public.analyses returning id')).toEqual([
      { id: saved.id },
    ]);
  });

  it('ignore un état plus ancien reçu en retard', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await registerPrice();
    await registerCustomer(alice);
    expect(await applyState({ status: 'canceled', stateAt: '2026-12-09T10:00:00Z' })).toBe(
      'applied',
    );
    expect(await applyState({ status: 'active', stateAt: '2026-12-07T10:00:00Z' })).toBe(
      'ignored:stale',
    );
    expect(await planOf(alice)).toBe('free');
  });

  it('ignore un client, un prix ou un mode (test/production) inconnus', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await registerPrice();
    await registerCustomer(alice);
    expect(await applyState({ customer: 'cus_Inconnu' })).toBe('ignored:unknown_customer');
    expect(await applyState({ price: 'price_Inconnu' })).toBe('ignored:unknown_price');
    expect(await applyState({ livemode: true })).toBe('ignored:unknown_customer');
    expect(await planOf(alice)).toBe('free');
  });

  it('n’ouvre pas de droits pour un paiement initial incomplet', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await registerPrice();
    await registerCustomer(alice);
    for (const status of ['incomplete', 'incomplete_expired', 'unpaid', 'paused']) {
      expect(await applyState({ status, stateAt: new Date().toISOString() })).toBe('applied');
      expect(await planOf(alice)).toBe('free');
    }
  });

  it('retient l’offre la plus élevée quand plusieurs abonnements sont actifs (offre supérieure)', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await db.query(
      `insert into public.plans (id, name, rank, features, limits)
       values ('team', 'Équipe', 20, '{history,library,compare,batch,custom_reports,dashboard,team}', '{"members_max": 10}')`,
    );
    await registerPrice('pro', 'price_TestPro');
    await registerPrice('team', 'price_TestTeam');
    await registerCustomer(alice);
    await applyState({ subscription: 'sub_TestPro', price: 'price_TestPro' });
    await applyState({ subscription: 'sub_TestTeam', price: 'price_TestTeam' });
    expect(await planOf(alice)).toBe('team');
    await applyState({
      subscription: 'sub_TestTeam',
      price: 'price_TestTeam',
      status: 'canceled',
      stateAt: '2026-12-10T10:00:00Z',
    });
    expect(await planOf(alice)).toBe('pro');
  });

  it('traite chaque événement Stripe une seule fois, sauf s’il a échoué', async () => {
    const claim = () =>
      rows<{ claimed: boolean }>(
        db,
        service,
        `select billing.claim_webhook_event('evt_Test1', 'invoice.paid', false) as claimed`,
      );
    expect(await claim()).toEqual([{ claimed: true }]);
    // Traitement interrompu (pas de complete_webhook_event) : Stripe renvoie l'événement, on le retraite.
    expect(await claim()).toEqual([{ claimed: true }]);
    await rows(db, service, `select billing.complete_webhook_event('evt_Test1')`);
    expect(await claim()).toEqual([{ claimed: false }]);
    const events = await rows<{ attempts: number }>(
      db,
      service,
      'select attempts from billing.webhook_events',
    );
    expect(events).toEqual([{ attempts: 3 }]);
  });
});

describe('analyses enregistrées', () => {
  it('dérive les colonnes de synthèse du résumé produit par le navigateur', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await subscribePro(alice);
    const saved = await saveAnalysis(alice);
    expect(saved).toMatchObject({
      score: RECORD.summary.score,
      grade: RECORD.summary.grade,
      page_count: 3,
      sha256: RECORD.document.sha256,
      engine_version: RECORD.engineVersion,
      access: 'opened',
      problem_count: RECORD.summary.checks.problem,
      warning_count: RECORD.summary.checks.warning,
      unverified_count: RECORD.summary.checks.unverified,
    });
    expect(saved.analyzed_at.toISOString()).toBe(new Date(RECORD.analyzedAt).toISOString());
  });

  it('refuse un résumé qui porterait du contenu, inconnu, trop grand ou incohérent', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await subscribePro(alice);
    const [first, ...rest] = RECORD.checks;
    const withExcerpt = {
      ...RECORD,
      checks: [{ ...first, excerpt: { text: 'Contenu' } }, ...rest],
    };
    await expect(saveAnalysis(alice, withExcerpt)).rejects.toThrow('forbidden key');
    await expect(saveAnalysis(alice, { ...RECORD, title: 'Contrat' })).rejects.toThrow(
      'forbidden key',
    );
    await expect(saveAnalysis(alice, { ...RECORD, recordVersion: 2 })).rejects.toThrow(
      'unsupported',
    );
    await expect(saveAnalysis(alice, { ...RECORD, padding: 'x'.repeat(70_000) })).rejects.toThrow(
      'too large',
    );
    await expect(
      saveAnalysis(alice, {
        ...RECORD,
        document: { ...RECORD.document, sizeBytes: 21 * 1024 * 1024 },
      }),
    ).rejects.toThrow(/check constraint/);
    await expect(
      saveAnalysis(alice, { ...RECORD, engineVersion: 'v2; drop table' }),
    ).rejects.toThrow(/check constraint/);
  });

  it('couvre en base chacune des clés interdites par le code', async () => {
    for (const key of FORBIDDEN_RECORD_KEYS) {
      const { rows: result } = await db.query<{ found: boolean }>(
        `select private.json_has_content_keys(jsonb_build_object('checks', jsonb_build_array(jsonb_build_object($1::text, 'x')))) as found`,
        [key],
      );
      expect(result, key).toEqual([{ found: true }]);
    }
    const { rows: real } = await db.query<{ found: boolean }>(
      'select private.json_has_content_keys($1::jsonb) as found',
      [JSON.stringify(RECORD)],
    );
    expect(real).toEqual([{ found: false }]);
  });

  it('agrège les problèmes fréquents des seules analyses de l’utilisateur', async () => {
    const alice = await signUp(db, 'alice@example.test');
    const bob = await signUp(db, 'bob@example.test');
    await subscribePro(alice, 'A');
    await subscribePro(bob, 'B');
    const target = RECORD.checks.find((check) => check.status === 'passed');
    if (!target) throw new Error('Aucun contrôle réussi dans le document de test');
    const degraded = {
      ...RECORD,
      checks: RECORD.checks.map((check) =>
        check.id === target.id ? { ...check, status: 'problem' } : check,
      ),
    };
    await saveAnalysis(alice);
    await saveAnalysis(alice, degraded);
    await saveAnalysis(bob, degraded);

    const expected = new Map<string, { problems: number; warnings: number }>();
    for (const record of [RECORD, degraded]) {
      for (const check of record.checks) {
        const entry = expected.get(check.id) ?? { problems: 0, warnings: 0 };
        if (check.status === 'problem') entry.problems += 1;
        if (check.status === 'warning') entry.warnings += 1;
        expected.set(check.id, entry);
      }
    }
    const frequency = await rows<{
      check_id: string;
      problems: number;
      warnings: number;
      occurrences: number;
    }>(db, user(alice.id), 'select * from public.issue_frequency($1)', [alice.workspaceId]);
    expect(frequency.length).toBeGreaterThan(0);
    for (const row of frequency) {
      expect(row, row.check_id).toEqual({ ...row, ...expected.get(row.check_id), occurrences: 2 });
    }
    expect(frequency.find((row) => row.check_id === target.id)).toMatchObject({ problems: 1 });
    // L'espace d'un autre n'apporte rien, même en le désignant.
    expect(
      await rows(db, user(alice.id), 'select * from public.issue_frequency($1)', [bob.workspaceId]),
    ).toEqual([]);
  });
});

describe('bibliothèque de documents', () => {
  it('numérote les versions et refuse de les rattacher à un autre espace', async () => {
    const alice = await signUp(db, 'alice@example.test');
    const bob = await signUp(db, 'bob@example.test');
    await subscribePro(alice, 'A');
    await subscribePro(bob, 'B');
    const documentId = await createDocument(alice);
    expect((await addVersion(alice, documentId, SHA_A)).version_number).toBe(1);
    expect((await addVersion(alice, documentId, SHA_B)).version_number).toBe(2);
    await expect(addVersion(alice, documentId, SHA_A)).rejects.toThrow(/duplicate key/);

    // Bob vise le document d'Alice depuis son propre espace : même réponse que pour un document inexistant.
    await expect(addVersion(bob, documentId, SHA_A, bob.workspaceId)).rejects.toThrow(
      'document not found in this workspace',
    );
    await expect(addVersion(bob, crypto.randomUUID(), SHA_A, bob.workspaceId)).rejects.toThrow(
      'document not found in this workspace',
    );
    // Et depuis l'espace d'Alice : la politique RLS l'interdit.
    await expect(addVersion(bob, documentId, SHA_A, alice.workspaceId)).rejects.toThrow(RLS);
  });

  it('rattache une analyse à une version de son propre espace uniquement', async () => {
    const alice = await signUp(db, 'alice@example.test');
    const bob = await signUp(db, 'bob@example.test');
    await subscribePro(alice, 'A');
    await subscribePro(bob, 'B');
    const version = await addVersion(alice, await createDocument(alice), SHA_A);
    await expect(saveAnalysis(alice, RECORD, { versionId: version.id })).resolves.toBeTruthy();
    await expect(saveAnalysis(bob, RECORD, { versionId: version.id })).rejects.toThrow(
      /foreign key/,
    );
  });

  it('applique les quotas de l’offre', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await subscribePro(alice);
    await db.query(
      `update public.plans set limits = limits || '{"report_templates_max": 1}' where id = 'pro'`,
    );
    const create = () =>
      rows(
        db,
        user(alice.id),
        `insert into public.report_templates (workspace_id, name) values ($1, 'Agence')`,
        [alice.workspaceId],
      );
    await create();
    await expect(create()).rejects.toThrow('quota_exceeded:report_templates_max');
  });
});

describe('stockage des PDF', () => {
  async function enableFileStorage(maxFiles: number): Promise<void> {
    await db.query(
      `update public.plans
       set features = array_append(features, 'library_files'), limits = limits || jsonb_build_object('stored_files_max', $1::int)
       where id = 'pro'`,
      [maxFiles],
    );
  }

  async function consent(account: TestUser, sha256: string): Promise<string> {
    const result = await rows<{ id: string }>(
      db,
      user(account.id),
      `insert into public.consents (workspace_id, purpose, subject_sha256, notice_version)
       values ($1, 'document_upload', $2, 'depot-2026-12') returning id`,
      [account.workspaceId, sha256],
    );
    const id = result[0]?.id;
    if (!id) throw new Error('Consentement non créé');
    return id;
  }

  function upload(account: TestUser, name: string) {
    return rows(
      db,
      user(account.id),
      `insert into storage.objects (bucket_id, name) values ('documents', $1)`,
      [name],
    );
  }

  it('refuse tout dépôt tant que le stockage n’est pas activé dans l’offre', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await subscribePro(alice);
    const documentId = await createDocument(alice);
    const version = await addVersion(alice, documentId, SHA_A);
    await expect(consent(alice, SHA_A)).rejects.toThrow(RLS);
    await expect(
      upload(alice, `${alice.workspaceId}/${documentId}/${version.id}.pdf`),
    ).rejects.toThrow(RLS);
  });

  it('exige le consentement de la personne qui dépose, pour ce fichier précis, toujours en vigueur', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await subscribePro(alice);
    await enableFileStorage(10);
    const documentId = await createDocument(alice);
    const version = await addVersion(alice, documentId, SHA_A);
    const path = `${alice.workspaceId}/${documentId}/${version.id}.pdf`;

    await expect(upload(alice, path)).rejects.toThrow(RLS);

    const otherFile = await consent(alice, SHA_B);
    await expect(
      rows(
        db,
        user(alice.id),
        'update public.document_versions set storage_consent_id = $1 where id = $2',
        [otherFile, version.id],
      ),
    ).rejects.toThrow('storage consent does not match this file');

    const consentId = await consent(alice, SHA_A);
    await rows(
      db,
      user(alice.id),
      'update public.document_versions set storage_consent_id = $1 where id = $2',
      [consentId, version.id],
    );
    await expect(
      upload(alice, `${alice.workspaceId}/${documentId}/${crypto.randomUUID()}.pdf`),
    ).rejects.toThrow(RLS);
    await expect(upload(alice, `${alice.workspaceId}/${version.id}.pdf`)).rejects.toThrow(RLS);
    await upload(alice, path);
    const visible = () =>
      rows<{ name: string }>(
        db,
        user(alice.id),
        `select name from storage.objects where bucket_id = 'documents'`,
      );
    expect(await visible()).toEqual([{ name: path }]);

    // Retrait du consentement : le fichier devient aussitôt inaccessible, la version n'y est plus liée,
    // et le nettoyage périodique le désigne pour suppression.
    await rows(db, user(alice.id), 'update public.consents set revoked_at = now() where id = $1', [
      consentId,
    ]);
    expect(await visible()).toEqual([]);
    const versions = await rows<{ storage_consent_id: string | null }>(
      db,
      user(alice.id),
      'select storage_consent_id from public.document_versions where id = $1',
      [version.id],
    );
    expect(versions).toEqual([{ storage_consent_id: null }]);
    expect(await rows(db, service, 'select private.orphaned_stored_files() as name')).toEqual([
      { name: path },
    ]);
    await expect(
      rows(db, user(alice.id), 'select private.orphaned_stored_files()'),
    ).rejects.toThrow(DENIED);
  });

  it('laisse un membre supprimer un fichier conservé (parcours normal : supprimer, puis retirer)', async () => {
    const alice = await signUp(db, 'alice@example.test');
    await subscribePro(alice);
    await enableFileStorage(10);
    const documentId = await createDocument(alice);
    const version = await addVersion(alice, documentId, SHA_A);
    const consentId = await consent(alice, SHA_A);
    await rows(
      db,
      user(alice.id),
      'update public.document_versions set storage_consent_id = $1 where id = $2',
      [consentId, version.id],
    );
    const path = `${alice.workspaceId}/${documentId}/${version.id}.pdf`;
    await upload(alice, path);
    const deleted = await rows(
      db,
      user(alice.id),
      `delete from storage.objects where bucket_id = 'documents' and name = $1 returning name`,
      [path],
    );
    expect(deleted).toEqual([{ name: path }]);
    await rows(db, user(alice.id), 'update public.consents set revoked_at = now() where id = $1', [
      consentId,
    ]);
    expect(await rows(db, service, 'select private.orphaned_stored_files() as name')).toEqual([]);
  });

  it('refuse le dépôt au-delà du nombre de fichiers de l’offre, et chez un autre utilisateur', async () => {
    const alice = await signUp(db, 'alice@example.test');
    const bob = await signUp(db, 'bob@example.test');
    await subscribePro(alice, 'A');
    await subscribePro(bob, 'B');
    await enableFileStorage(1);
    const documentId = await createDocument(alice);
    const paths: string[] = [];
    for (const sha256 of [SHA_A, SHA_B]) {
      const version = await addVersion(alice, documentId, sha256);
      const consentId = await consent(alice, sha256);
      await rows(
        db,
        user(alice.id),
        'update public.document_versions set storage_consent_id = $1 where id = $2',
        [consentId, version.id],
      );
      paths.push(`${alice.workspaceId}/${documentId}/${version.id}.pdf`);
    }
    const [firstPath, secondPath] = paths as [string, string];
    await expect(upload(bob, firstPath)).rejects.toThrow(RLS);
    await upload(alice, firstPath);
    await expect(upload(alice, secondPath)).rejects.toThrow(RLS);
  });
});

describe('suppression du compte', () => {
  it('supprime l’espace personnel et toutes ses données, sans toucher aux autres comptes', async () => {
    const alice = await signUp(db, 'alice@example.test');
    const bob = await signUp(db, 'bob@example.test');
    await subscribePro(alice, 'A');
    await subscribePro(bob, 'B');
    const version = await addVersion(alice, await createDocument(alice), SHA_A);
    await saveAnalysis(alice, RECORD, { versionId: version.id });
    await saveAnalysis(bob);

    await db.query('delete from auth.users where id = $1', [alice.id]);

    const remaining = await db.query<{ table_name: string; count: number }>(
      `select 'workspaces' as table_name, count(*)::int as count from public.workspaces where id = $1
       union all select 'documents', count(*)::int from public.documents where workspace_id = $1
       union all select 'document_versions', count(*)::int from public.document_versions where workspace_id = $1
       union all select 'analyses', count(*)::int from public.analyses where workspace_id = $1
       union all select 'customers', count(*)::int from billing.customers where workspace_id = $1
       union all select 'subscriptions', count(*)::int from billing.subscriptions where workspace_id = $1
       union all select 'profiles', count(*)::int from public.profiles where id = $2`,
      [alice.workspaceId, alice.id],
    );
    expect(remaining.rows.filter((row) => row.count > 0)).toEqual([]);
    expect(await rows(db, user(bob.id), 'select id from public.analyses')).toHaveLength(1);
    expect(await planOf(bob)).toBe('pro');
  });
});

describe('privilèges des rôles de l’API', () => {
  it('active RLS sur toutes les tables des schémas public et billing', async () => {
    const { rows: unprotected } = await db.query<{ table: string }>(
      `select n.nspname || '.' || c.relname as table
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('public', 'billing') and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(unprotected).toEqual([]);
  });

  it('n’accorde que les privilèges prévus, colonne par colonne pour les écritures', async () => {
    const { rows: tablePrivileges } = await db.query<{ grant: string }>(
      `select r.role || ' ' || p.privilege || ' ' || c.relname as grant
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       cross join (values ('anon'), ('authenticated')) as r(role)
       cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER'))
         as p(privilege)
       where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege(r.role, c.oid, p.privilege)
       order by 1`,
    );
    const readable = [
      'analyses',
      'batches',
      'consents',
      'document_versions',
      'documents',
      'plans',
      'profiles',
      'report_templates',
      'workspace_members',
      'workspaces',
    ];
    const deletable = ['analyses', 'batches', 'document_versions', 'documents', 'report_templates'];
    expect(tablePrivileges.map((row) => row.grant)).toEqual(
      [
        ...readable.map((table) => `authenticated SELECT ${table}`),
        ...deletable.map((table) => `authenticated DELETE ${table}`),
      ].sort(),
    );

    const { rows: columnPrivileges } = await db.query<{ grant: string }>(
      `select privilege_type || ' ' || table_name || '.' || column_name as grant
       from information_schema.column_privileges
       where grantee in ('anon', 'authenticated') and table_schema = 'public'
         and privilege_type in ('INSERT', 'UPDATE')
       order by 1`,
    );
    expect(columnPrivileges.map((row) => row.grant)).toEqual(
      [
        'INSERT analyses.batch_id',
        'INSERT analyses.document_version_id',
        'INSERT analyses.record',
        'INSERT analyses.workspace_id',
        'INSERT batches.file_count',
        'INSERT batches.label',
        'INSERT batches.workspace_id',
        'INSERT consents.notice_version',
        'INSERT consents.purpose',
        'INSERT consents.subject_sha256',
        'INSERT consents.workspace_id',
        'INSERT document_versions.document_id',
        'INSERT document_versions.file_name',
        'INSERT document_versions.sha256',
        'INSERT document_versions.size_bytes',
        'INSERT document_versions.storage_consent_id',
        'INSERT document_versions.workspace_id',
        'INSERT documents.label',
        'INSERT documents.workspace_id',
        'INSERT report_templates.is_default',
        'INSERT report_templates.name',
        'INSERT report_templates.settings',
        'INSERT report_templates.workspace_id',
        'UPDATE analyses.document_version_id',
        'UPDATE batches.label',
        'UPDATE consents.revoked_at',
        'UPDATE document_versions.file_name',
        'UPDATE document_versions.storage_consent_id',
        'UPDATE documents.archived_at',
        'UPDATE documents.label',
        'UPDATE profiles.display_name',
        'UPDATE report_templates.is_default',
        'UPDATE report_templates.name',
        'UPDATE report_templates.settings',
        'UPDATE workspaces.name',
      ].sort(),
    );
  });

  it('réserve le schéma billing au rôle des Edge Functions et fixe le search_path des fonctions', async () => {
    const { rows: access } = await db.query<{ role: string; billing: boolean; private: boolean }>(
      `select r.role, has_schema_privilege(r.role, 'billing', 'USAGE') as billing,
              has_schema_privilege(r.role, 'private', 'USAGE') as private
       from (values ('anon'), ('authenticated'), ('service_role')) as r(role) order by 1`,
    );
    expect(access).toEqual([
      { role: 'anon', billing: false, private: false },
      { role: 'authenticated', billing: false, private: true },
      { role: 'service_role', billing: true, private: true },
    ]);
    const { rows: executable } = await db.query<{ fn: string }>(
      `select p.oid::regprocedure::text as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'billing' and (has_function_privilege('authenticated', p.oid, 'EXECUTE')
         or has_function_privilege('anon', p.oid, 'EXECUTE'))`,
    );
    expect(executable).toEqual([]);
    const { rows: mutable } = await db.query<{ fn: string }>(
      `select p.oid::regprocedure::text as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private', 'billing') and p.proconfig is null`,
    );
    expect(mutable).toEqual([]);
  });
});
