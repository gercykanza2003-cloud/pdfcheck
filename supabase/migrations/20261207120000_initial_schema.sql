-- =====================================================================================================
-- PDFCheck : comptes, abonnements et données Pro (schéma initial)
--
-- STATUT : PROPOSITION, NON APPLIQUÉE. Aucun projet Supabase n'est relié à PDFCheck.
-- Ce fichier est exécuté à chaque `pnpm test` sur PostgreSQL embarqué (PGlite), avec une doublure des
-- schémas `auth` et `storage` de Supabase (supabase/tests/). Il ne contient aucun abonnement ni
-- identifiant Stripe : les prix sont enregistrés à l'activation (docs/MONETISATION.md).
--
-- Principes :
--   - L'analyse reste locale. Aucune table ne reçoit le texte ni les métadonnées d'un PDF : une analyse
--     enregistrée est un résumé technique (statuts des contrôles, compteurs), contrôlé à l'insertion.
--   - L'espace de travail (workspace) porte l'abonnement et les données : une offre Équipe ajoutera des
--     membres sans migrer les données.
--   - RLS sur toutes les tables ; privilèges accordés colonne par colonne. Les droits payants sont
--     vérifiés en base (private.has_feature), pas seulement dans l'interface.
--   - Le schéma `billing` n'est pas exposé par l'API : seules les Edge Functions (service_role) y
--     accèdent. Un client ne peut ni lire ni modifier son abonnement directement.
--   - Le stockage des PDF est désactivé (fonction « library_files » absente de toutes les offres). Une
--     fois activé, chaque dépôt exige un consentement explicite pour ce fichier précis, vérifié en base.
--
-- Écrit pour PostgreSQL 15 ou plus (Supabase) ; n'utiliser aucune fonction propre à une version plus
-- récente (PGlite, utilisé pour les tests, est en version 18).
-- =====================================================================================================

create schema if not exists private;
create schema if not exists billing;

revoke all on schema private from public;
revoke all on schema billing from public;
-- Les politiques RLS appellent les fonctions de `private` avec les droits de l'utilisateur connecté.
grant usage on schema private to authenticated, service_role;
grant usage on schema billing to service_role;

-- -----------------------------------------------------------------------------------------------------
-- Offres et droits
-- -----------------------------------------------------------------------------------------------------

create table public.plans (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  -- Ordre de montée en gamme : si plusieurs abonnements sont actifs, le plus élevé s'applique.
  rank smallint not null unique check (rank >= 0),
  features text[] not null default '{}' check (
    features <@ array[
      'history', 'library', 'library_files', 'compare', 'batch', 'custom_reports', 'dashboard', 'team'
    ]::text[]
  ),
  -- Quotas (clé absente = pas de limite) : analyses_max, documents_max, report_templates_max,
  -- batch_files_max (appliqué par l'interface), members_max, stored_files_max.
  limits jsonb not null default '{}' check (jsonb_typeof(limits) = 'object'),
  created_at timestamptz not null default now()
);

comment on table public.plans is
  'Catalogue des offres : fonctions et quotas. Les prix sont dans Stripe (billing.prices), jamais ici.';

-- Catalogue de départ. « pro » décrit l'offre envisagée ; elle ne devient accessible qu'au travers d'un
-- abonnement Stripe réel (billing.subscriptions), absent de cette migration. Quotas à arbitrer.
insert into public.plans (id, name, rank, features, limits) values
  ('free', 'Gratuit', 0, '{}', '{"members_max": 1}'),
  (
    'pro',
    'Pro',
    10,
    '{history,library,compare,batch,custom_reports,dashboard}',
    '{
      "members_max": 1, "analyses_max": 20000, "documents_max": 2000, "report_templates_max": 10,
      "batch_files_max": 50
    }'
  );

-- -----------------------------------------------------------------------------------------------------
-- Utilisateurs et espaces de travail
-- -----------------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(btrim(display_name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'personal' check (kind in ('personal', 'team')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Offre en vigueur, recalculée depuis les abonnements par billing.sync_workspace_plan(). Jamais
  -- modifiable par un client (privilège de colonne non accordé).
  plan_id text not null default 'free' references public.plans (id),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index workspaces_one_personal_per_user on public.workspaces (created_by)
  where kind = 'personal';

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create index workspace_members_user_idx on public.workspace_members (user_id);

-- -----------------------------------------------------------------------------------------------------
-- Fonctions d'autorisation (SECURITY DEFINER : lisent les appartenances sans récursion RLS ; schéma non
-- exposé par l'API, donc appelables uniquement depuis les politiques et les déclencheurs)
-- -----------------------------------------------------------------------------------------------------

create function private.is_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id and m.user_id = (select auth.uid())
  );
$$;

-- Espaces de l'utilisateur connecté. Dans les politiques, `workspace_id in (select …)` est évalué une
-- seule fois par requête (initPlan), au lieu d'un appel par ligne : recommandation de Supabase.
create function private.member_workspace_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.workspace_id from public.workspace_members m where m.user_id = (select auth.uid());
$$;

create function private.has_role(p_workspace_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;

-- Droit payant de l'espace (offre en vigueur). Ne vérifie pas l'appartenance : toujours combiner avec
-- private.is_member().
create function private.has_feature(p_workspace_id uuid, p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspaces w
    join public.plans p on p.id = w.plan_id
    where w.id = p_workspace_id and p_feature = any (p.features)
  );
$$;

create function private.shares_workspace(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs on theirs.workspace_id = mine.workspace_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Inscription : profil, espace personnel (offre gratuite) et rôle de propriétaire.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
begin
  insert into public.profiles (id) values (new.id);
  insert into public.workspaces (kind, name, created_by)
    values ('personal', 'Mon espace', new.id)
    returning id into v_workspace_id;
  insert into public.workspace_members (workspace_id, user_id, role)
    values (v_workspace_id, new.id, 'owner');
  return new;
end;
$$;

-- Suppression du compte : l'espace personnel et toutes ses données disparaissent avec lui (cascade).
-- Les fichiers du stockage sont supprimés AVANT, par l'API Storage (Edge Function de suppression de
-- compte) : supprimer une ligne de storage.objects en SQL ne supprime pas le fichier.
create function private.handle_deleted_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.workspaces where created_by = old.id and kind = 'personal';
  return old;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create trigger on_auth_user_deleted
  before delete on auth.users
  for each row execute function private.handle_deleted_user();

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger workspaces_touch before update on public.workspaces
  for each row execute function private.touch_updated_at();

-- Quota d'une offre (clé de public.plans.limits passée en argument). L'espace est verrouillé pour que
-- deux insertions simultanées ne dépassent pas la limite.
create function private.enforce_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit bigint;
  v_count bigint;
begin
  -- Hors de ses espaces, la politique RLS refusera l'insertion : rien à compter ni à verrouiller.
  if not private.is_member(new.workspace_id) then
    return new;
  end if;
  perform 1 from public.workspaces where id = new.workspace_id for update;
  select (p.limits ->> tg_argv[0])::bigint
    into v_limit
    from public.workspaces w
    join public.plans p on p.id = w.plan_id
    where w.id = new.workspace_id;
  if v_limit is not null then
    execute format('select count(*) from %I.%I where workspace_id = $1', tg_table_schema, tg_table_name)
      into v_count
      using new.workspace_id;
    if v_count >= v_limit then
      raise exception 'quota_exceeded:%', tg_argv[0] using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------------------------------
-- Facturation (miroir de Stripe ; schéma non exposé, écrit uniquement par les Edge Functions)
-- -----------------------------------------------------------------------------------------------------

-- Prix Stripe reconnus, enregistrés à l'activation. Montant recopié pour l'affichage interne et l'audit :
-- la référence reste Stripe.
create table billing.prices (
  stripe_price_id text primary key check (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
  plan_id text not null references public.plans (id),
  currency text not null check (currency ~ '^[a-z]{3}$'),
  unit_amount integer not null check (unit_amount >= 0),
  recurring_interval text not null check (recurring_interval in ('month', 'year')),
  livemode boolean not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table billing.customers (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  stripe_customer_id text not null unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  livemode boolean not null,
  created_at timestamptz not null default now()
);

create table billing.subscriptions (
  stripe_subscription_id text primary key check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  stripe_customer_id text not null,
  stripe_price_id text not null references billing.prices (stripe_price_id),
  plan_id text not null references public.plans (id),
  status text not null check (
    status in (
      'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused'
    )
  ),
  quantity integer not null default 1 check (quantity >= 1),
  cancel_at_period_end boolean not null default false,
  cancel_at timestamptz,
  -- Depuis l'API Stripe 2025-03-31, la période est portée par l'élément d'abonnement
  -- (items.data[].current_period_end), plus par l'abonnement.
  current_period_end timestamptz,
  canceled_at timestamptz,
  ended_at timestamptz,
  livemode boolean not null,
  -- Instant de l'état Stripe enregistré : un état plus ancien, reçu en retard, est ignoré.
  state_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_workspace_idx on billing.subscriptions (workspace_id);

create trigger subscriptions_touch before update on billing.subscriptions
  for each row execute function private.touch_updated_at();

-- Journal des événements Stripe reçus (idempotence). Pas de contenu : l'état est relu dans l'API Stripe.
create table billing.webhook_events (
  stripe_event_id text primary key check (stripe_event_id ~ '^evt_[A-Za-z0-9]+$'),
  type text not null,
  livemode boolean not null,
  attempts integer not null default 1,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

-- Offre en vigueur d'un espace : la plus élevée parmi ses abonnements ouvrant des droits. « past_due »
-- en ouvre encore pendant les nouvelles tentatives de paiement de Stripe.
create function billing.sync_workspace_plan(p_workspace_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_plan_id text;
begin
  select s.plan_id
    into v_plan_id
    from billing.subscriptions s
    join public.plans p on p.id = s.plan_id
    where s.workspace_id = p_workspace_id
      and s.status in ('trialing', 'active', 'past_due')
    order by p.rank desc
    limit 1;
  update public.workspaces
    set plan_id = coalesce(v_plan_id, 'free')
    where id = p_workspace_id and plan_id is distinct from coalesce(v_plan_id, 'free');
  return coalesce(v_plan_id, 'free');
end;
$$;

-- Applique l'état d'un abonnement relu dans l'API Stripe (appelée par l'Edge Function du webhook).
-- Renvoie 'applied' ou 'ignored:<raison>' ; ne lève pas d'erreur pour un objet inconnu, afin que Stripe
-- ne renvoie pas indéfiniment un événement qui ne nous concerne pas.
create function billing.apply_subscription_state(
  p_subscription_id text,
  p_customer_id text,
  p_price_id text,
  p_status text,
  p_quantity integer,
  p_cancel_at_period_end boolean,
  p_cancel_at timestamptz,
  p_current_period_end timestamptz,
  p_canceled_at timestamptz,
  p_ended_at timestamptz,
  p_livemode boolean,
  p_state_at timestamptz
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_plan_id text;
  v_rows integer;
begin
  select c.workspace_id
    into v_workspace_id
    from billing.customers c
    where c.stripe_customer_id = p_customer_id and c.livemode = p_livemode;
  if v_workspace_id is null then
    return 'ignored:unknown_customer';
  end if;

  select pr.plan_id
    into v_plan_id
    from billing.prices pr
    where pr.stripe_price_id = p_price_id and pr.livemode = p_livemode;
  if v_plan_id is null then
    return 'ignored:unknown_price';
  end if;

  insert into billing.subscriptions as s (
    stripe_subscription_id, workspace_id, stripe_customer_id, stripe_price_id, plan_id, status, quantity,
    cancel_at_period_end, cancel_at, current_period_end, canceled_at, ended_at, livemode, state_at
  ) values (
    p_subscription_id, v_workspace_id, p_customer_id, p_price_id, v_plan_id, p_status, p_quantity,
    p_cancel_at_period_end, p_cancel_at, p_current_period_end, p_canceled_at, p_ended_at, p_livemode,
    p_state_at
  )
  on conflict (stripe_subscription_id) do update set
    stripe_price_id = excluded.stripe_price_id,
    plan_id = excluded.plan_id,
    status = excluded.status,
    quantity = excluded.quantity,
    cancel_at_period_end = excluded.cancel_at_period_end,
    cancel_at = excluded.cancel_at,
    current_period_end = excluded.current_period_end,
    canceled_at = excluded.canceled_at,
    ended_at = excluded.ended_at,
    state_at = excluded.state_at
  where s.state_at <= excluded.state_at and s.workspace_id = excluded.workspace_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 'ignored:stale';
  end if;

  perform billing.sync_workspace_plan(v_workspace_id);
  return 'applied';
end;
$$;

-- Idempotence du webhook : true si l'événement doit être traité (nouveau, ou en échec précédemment).
create function billing.claim_webhook_event(p_event_id text, p_type text, p_livemode boolean)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_processed_at timestamptz;
begin
  insert into billing.webhook_events as e (stripe_event_id, type, livemode)
    values (p_event_id, p_type, p_livemode)
    on conflict (stripe_event_id) do update set attempts = e.attempts + 1
    returning processed_at into v_processed_at;
  return v_processed_at is null;
end;
$$;

create function billing.complete_webhook_event(p_event_id text)
returns void
language sql
set search_path = ''
as $$
  update billing.webhook_events set processed_at = now() where stripe_event_id = p_event_id;
$$;

-- Résumé de facturation pour la page « Mon abonnement » : statut, résiliation programmée, échéance.
-- Aucune donnée de paiement (elles restent chez Stripe, consultables par le portail client).
create function public.get_workspace_billing(p_workspace_id uuid)
returns table (
  plan_id text,
  status text,
  cancel_at_period_end boolean,
  cancel_at timestamptz,
  current_period_end timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select w.plan_id, s.status, s.cancel_at_period_end, s.cancel_at, s.current_period_end
  from public.workspaces w
  left join lateral (
    select sub.status, sub.cancel_at_period_end, sub.cancel_at, sub.current_period_end
    from billing.subscriptions sub
    where sub.workspace_id = w.id and sub.status <> 'incomplete_expired'
    order by sub.status in ('trialing', 'active', 'past_due') desc, sub.state_at desc
    limit 1
  ) s on true
  where w.id = p_workspace_id and private.is_member(w.id);
$$;

-- -----------------------------------------------------------------------------------------------------
-- Consentements (dépôt d'un PDF sur le serveur)
-- -----------------------------------------------------------------------------------------------------

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('document_upload')),
  -- Empreinte du fichier concerné : un consentement vaut pour un fichier précis, jamais pour tous.
  subject_sha256 text not null check (subject_sha256 ~ '^[0-9a-f]{64}$'),
  -- Version du texte d'information affiché au moment du consentement.
  notice_version text not null check (notice_version ~ '^[a-z0-9._-]{1,40}$'),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (revoked_at is null or revoked_at >= granted_at)
);

create index consents_workspace_idx on public.consents (workspace_id);

-- -----------------------------------------------------------------------------------------------------
-- Bibliothèque, historique, lots, modèles de rapport
-- -----------------------------------------------------------------------------------------------------

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Libellé saisi ou validé par l'utilisateur (le nom du fichier n'est jamais repris d'office).
  label text not null check (char_length(btrim(label)) between 1 and 200),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, workspace_id)
);

create index documents_workspace_idx on public.documents (workspace_id, updated_at desc);

create trigger documents_touch before update on public.documents
  for each row execute function private.touch_updated_at();
create trigger documents_quota before insert on public.documents
  for each row execute function private.enforce_quota('documents_max');

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  -- Attribué par déclencheur (1, 2, 3…).
  version_number integer not null check (version_number >= 1),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  -- Nom du fichier : enregistré seulement si l'utilisateur le choisit explicitement.
  file_name text check (char_length(file_name) between 1 and 255),
  -- Présent seulement si le fichier lui-même est conservé (consentement pour ce fichier).
  storage_consent_id uuid references public.consents (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version_number),
  unique (document_id, sha256),
  unique (id, workspace_id),
  -- La version appartient au même espace que son document.
  foreign key (document_id, workspace_id) references public.documents (id, workspace_id) on delete cascade
);

create index document_versions_workspace_idx on public.document_versions (workspace_id, sha256);

create function private.prepare_document_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Hors de ses espaces, la politique RLS refusera l'insertion : ne rien lire de l'espace visé.
  if not private.is_member(new.workspace_id) then
    return new;
  end if;
  -- Même erreur que le document existe ailleurs ou non : rien n'est révélé d'un autre espace.
  perform 1 from public.documents
    where id = new.document_id and workspace_id = new.workspace_id
    for update;
  if not found then
    raise exception 'document not found in this workspace' using errcode = '23503';
  end if;
  select coalesce(max(v.version_number), 0) + 1
    into new.version_number
    from public.document_versions v
    where v.document_id = new.document_id;
  update public.documents set updated_at = now() where id = new.document_id;
  return new;
end;
$$;

create trigger document_versions_prepare before insert on public.document_versions
  for each row execute function private.prepare_document_version();

-- Le consentement rattaché à une version doit viser exactement ce fichier, dans cet espace, et être en
-- vigueur.
create function private.check_storage_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.storage_consent_id is not null and not exists (
    select 1
    from public.consents c
    where c.id = new.storage_consent_id
      and c.workspace_id = new.workspace_id
      and c.purpose = 'document_upload'
      and c.subject_sha256 = new.sha256
      and c.revoked_at is null
  ) then
    raise exception 'storage consent does not match this file' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger document_versions_consent before insert or update of storage_consent_id
  on public.document_versions
  for each row execute function private.check_storage_consent();

-- Retrait du consentement : la version perd aussitôt l'accès au fichier conservé. Le parcours normal
-- supprime d'abord le fichier (API Storage), puis retire le consentement ; tout fichier restant est
-- supprimé par le nettoyage périodique (private.orphaned_stored_files).
create function private.release_revoked_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.revoked_at is not null and old.revoked_at is null then
    update public.document_versions set storage_consent_id = null where storage_consent_id = new.id;
  end if;
  return new;
end;
$$;

create trigger consents_release after update of revoked_at on public.consents
  for each row execute function private.release_revoked_consent();

create table public.batches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  label text check (char_length(btrim(label)) between 1 and 120),
  file_count integer not null check (file_count between 1 and 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create index batches_workspace_idx on public.batches (workspace_id, created_at desc);

-- Une analyse enregistrée : résumé produit par src/lib/cloud/analysis-record.ts (liste blanche). Les
-- colonnes de synthèse sont dérivées du résumé par déclencheur : le client n'envoie que `record`.
create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  document_version_id uuid,
  batch_id uuid,
  record jsonb not null,
  record_version smallint not null,
  report_schema_version smallint not null,
  engine_version text not null check (engine_version ~ '^[0-9A-Za-z.+-]{1,32}$'),
  analyzed_at timestamptz not null,
  access text not null check (access in ('opened', 'password-required', 'unreadable')),
  sha256 text check (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  page_count integer check (page_count >= 0),
  score smallint check (score between 0 and 100),
  grade text check (grade in ('A', 'B', 'C', 'D', 'E')),
  problem_count smallint not null check (problem_count >= 0),
  warning_count smallint not null check (warning_count >= 0),
  unverified_count smallint not null check (unverified_count >= 0),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (document_version_id, workspace_id)
    references public.document_versions (id, workspace_id) on delete set null (document_version_id),
  foreign key (batch_id, workspace_id)
    references public.batches (id, workspace_id) on delete set null (batch_id)
);

create index analyses_workspace_idx on public.analyses (workspace_id, analyzed_at desc);
create index analyses_version_idx on public.analyses (document_version_id);
create index analyses_batch_idx on public.analyses (batch_id);

-- Garde-fou : aucune clé susceptible de porter du contenu du document, à quelque niveau que ce soit.
create function private.json_has_content_keys(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select exists (
    select 1
    from jsonb_path_query(p_value, '$.** ? (@.type() == "object").keyvalue().key') as k(key)
    where k.key #>> '{}' = any (array[
      'excerpt', 'text', 'textSample', 'message', 'details', 'recommendation', 'description',
      'title', 'author', 'subject', 'keywords', 'creator', 'producer', 'creators', 'languages',
      'xmp', 'name', 'fileName', 'filename', 'attachments', 'urls', 'web', 'email', 'phone',
      'unsafe', 'javascriptEvents', 'fonts', 'pages', 'findings', 'facts', 'openError'
    ])
  );
$$;

create function private.prepare_analysis()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  r jsonb := new.record;
begin
  if jsonb_typeof(r) is distinct from 'object' or r ->> 'recordVersion' is distinct from '1' then
    raise exception 'unsupported analysis record' using errcode = '22023';
  end if;
  if octet_length(r::text) > 65536 then
    raise exception 'analysis record too large' using errcode = '54000';
  end if;
  if jsonb_typeof(r -> 'checks') is distinct from 'array' or jsonb_array_length(r -> 'checks') > 200 then
    raise exception 'invalid analysis record checks' using errcode = '22023';
  end if;
  if private.json_has_content_keys(r) then
    raise exception 'analysis record contains a forbidden key' using errcode = '22023';
  end if;
  new.record_version := (r ->> 'recordVersion')::smallint;
  new.report_schema_version := (r ->> 'reportSchemaVersion')::smallint;
  new.engine_version := r ->> 'engineVersion';
  new.analyzed_at := (r ->> 'analyzedAt')::timestamptz;
  new.access := r ->> 'access';
  new.sha256 := r #>> '{document,sha256}';
  new.size_bytes := (r #>> '{document,sizeBytes}')::bigint;
  new.page_count := (r #>> '{document,pageCount}')::integer;
  new.score := (r #>> '{summary,score}')::smallint;
  new.grade := r #>> '{summary,grade}';
  new.problem_count := (r #>> '{summary,checks,problem}')::smallint;
  new.warning_count := (r #>> '{summary,checks,warning}')::smallint;
  new.unverified_count := (r #>> '{summary,checks,unverified}')::smallint;
  return new;
end;
$$;

create trigger analyses_prepare before insert on public.analyses
  for each row execute function private.prepare_analysis();
create trigger analyses_quota before insert on public.analyses
  for each row execute function private.enforce_quota('analyses_max');

-- Tableau de bord : fréquence des problèmes et avertissements par contrôle. Exécutée avec les droits de
-- l'appelant (RLS appliquée) : un utilisateur n'agrège que les analyses de ses espaces.
create function public.issue_frequency(p_workspace_id uuid, p_since timestamptz default null)
returns table (check_id text, problems bigint, warnings bigint, occurrences bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c ->> 'id',
    count(*) filter (where c ->> 'status' = 'problem'),
    count(*) filter (where c ->> 'status' = 'warning'),
    count(*)
  from public.analyses a
  cross join lateral jsonb_array_elements(a.record -> 'checks') as c
  where a.workspace_id = p_workspace_id and (p_since is null or a.analyzed_at >= p_since)
  group by c ->> 'id'
  having count(*) filter (where c ->> 'status' in ('problem', 'warning')) > 0
  order by 2 desc, 3 desc, 1;
$$;

create table public.report_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  -- Présentation du rapport (nom et couleur de la marque, logo en data URL, sections affichées…),
  -- validée par l'interface ; taille bornée.
  settings jsonb not null default '{}' check (
    jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 307200
  ),
  is_default boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index report_templates_one_default on public.report_templates (workspace_id)
  where is_default;

create trigger report_templates_touch before update on public.report_templates
  for each row execute function private.touch_updated_at();
create trigger report_templates_quota before insert on public.report_templates
  for each row execute function private.enforce_quota('report_templates_max');

-- -----------------------------------------------------------------------------------------------------
-- Privilèges : Supabase accorde par défaut tous les droits sur `public` aux rôles de l'API. On repart de
-- zéro, puis on accorde le strict nécessaire (colonne par colonne pour les insertions et mises à jour).
-- -----------------------------------------------------------------------------------------------------

revoke all on table
  public.plans, public.profiles, public.workspaces, public.workspace_members, public.consents,
  public.documents, public.document_versions, public.batches, public.analyses, public.report_templates
  from anon, authenticated;

grant select on public.plans to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name) on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select on public.consents to authenticated;
grant insert (workspace_id, purpose, subject_sha256, notice_version) on public.consents to authenticated;
grant update (revoked_at) on public.consents to authenticated;
grant select, delete on public.documents to authenticated;
grant insert (workspace_id, label) on public.documents to authenticated;
grant update (label, archived_at) on public.documents to authenticated;
grant select, delete on public.document_versions to authenticated;
grant insert (document_id, workspace_id, sha256, size_bytes, file_name, storage_consent_id)
  on public.document_versions to authenticated;
grant update (file_name, storage_consent_id) on public.document_versions to authenticated;
grant select, delete on public.batches to authenticated;
grant insert (workspace_id, label, file_count) on public.batches to authenticated;
grant update (label) on public.batches to authenticated;
grant select, delete on public.analyses to authenticated;
grant insert (workspace_id, document_version_id, batch_id, record) on public.analyses to authenticated;
grant update (document_version_id) on public.analyses to authenticated;
grant select, delete on public.report_templates to authenticated;
grant insert (workspace_id, name, settings, is_default) on public.report_templates to authenticated;
grant update (name, settings, is_default) on public.report_templates to authenticated;

revoke all on all tables in schema billing from public, anon, authenticated;
grant all on all tables in schema billing to service_role;

-- Les fonctions sont exécutables par PUBLIC par défaut en PostgreSQL : on restreint explicitement.
revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated, service_role;
revoke execute on all functions in schema billing from public;
grant execute on all functions in schema billing to service_role;
revoke execute on function public.get_workspace_billing(uuid) from public, anon;
grant execute on function public.get_workspace_billing(uuid) to authenticated, service_role;
revoke execute on function public.issue_frequency(uuid, timestamptz) from public, anon;
grant execute on function public.issue_frequency(uuid, timestamptz) to authenticated, service_role;

-- -----------------------------------------------------------------------------------------------------
-- Sécurité au niveau des lignes. Lire, renommer et supprimer ses données reste possible sans abonnement ;
-- créer des données exige la fonction correspondante de l'offre en vigueur.
-- -----------------------------------------------------------------------------------------------------

alter table public.plans enable row level security;
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.consents enable row level security;
alter table public.documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.batches enable row level security;
alter table public.analyses enable row level security;
alter table public.report_templates enable row level security;
-- Défense en profondeur : sans politique, aucun rôle de l'API (hors service_role) n'y accède, même si le
-- schéma venait à être exposé par erreur.
alter table billing.prices enable row level security;
alter table billing.customers enable row level security;
alter table billing.subscriptions enable row level security;
alter table billing.webhook_events enable row level security;

create policy plans_read on public.plans for select to authenticated using (true);

create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_workspace(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy workspaces_read on public.workspaces for select to authenticated
  using (id in (select private.member_workspace_ids()));
create policy workspaces_update on public.workspaces for update to authenticated
  using (private.has_role(id, array['owner', 'admin']))
  with check (private.has_role(id, array['owner', 'admin']));

-- Ajout de membres (offre Équipe) : par une Edge Function d'invitation, pas directement par un client.
create policy workspace_members_read on public.workspace_members for select to authenticated
  using (workspace_id in (select private.member_workspace_ids()));

create policy consents_read on public.consents for select to authenticated
  using (user_id = (select auth.uid()) and workspace_id in (select private.member_workspace_ids()));
create policy consents_create on public.consents for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.is_member(workspace_id)
    and private.has_feature(workspace_id, 'library_files')
  );
create policy consents_revoke on public.consents for update to authenticated
  using (user_id = (select auth.uid()) and revoked_at is null)
  with check (user_id = (select auth.uid()) and revoked_at is not null);

create policy documents_read on public.documents for select to authenticated
  using (workspace_id in (select private.member_workspace_ids()));
create policy documents_create on public.documents for insert to authenticated
  with check (private.is_member(workspace_id) and private.has_feature(workspace_id, 'library'));
create policy documents_update on public.documents for update to authenticated
  using (workspace_id in (select private.member_workspace_ids()))
  with check (private.is_member(workspace_id));
create policy documents_delete on public.documents for delete to authenticated
  using (workspace_id in (select private.member_workspace_ids()));

create policy document_versions_read on public.document_versions for select to authenticated
  using (workspace_id in (select private.member_workspace_ids()));
create policy document_versions_create on public.document_versions for insert to authenticated
  with check (private.is_member(workspace_id) and private.has_feature(workspace_id, 'library'));
create policy document_versions_update on public.document_versions for update to authenticated
  using (workspace_id in (select private.member_workspace_ids()))
  with check (private.is_member(workspace_id));
create policy document_versions_delete on public.document_versions for delete to authenticated
  using (workspace_id in (select private.member_workspace_ids()));

create policy batches_read on public.batches for select to authenticated
  using (workspace_id in (select private.member_workspace_ids()));
create policy batches_create on public.batches for insert to authenticated
  with check (
    private.is_member(workspace_id)
    and private.has_feature(workspace_id, 'batch')
    and private.has_feature(workspace_id, 'history')
  );
create policy batches_update on public.batches for update to authenticated
  using (workspace_id in (select private.member_workspace_ids()))
  with check (private.is_member(workspace_id));
create policy batches_delete on public.batches for delete to authenticated
  using (workspace_id in (select private.member_workspace_ids()));

create policy analyses_read on public.analyses for select to authenticated
  using (workspace_id in (select private.member_workspace_ids()));
create policy analyses_create on public.analyses for insert to authenticated
  with check (private.is_member(workspace_id) and private.has_feature(workspace_id, 'history'));
create policy analyses_update on public.analyses for update to authenticated
  using (workspace_id in (select private.member_workspace_ids()))
  with check (private.is_member(workspace_id) and private.has_feature(workspace_id, 'library'));
create policy analyses_delete on public.analyses for delete to authenticated
  using (workspace_id in (select private.member_workspace_ids()));

create policy report_templates_read on public.report_templates for select to authenticated
  using (workspace_id in (select private.member_workspace_ids()));
create policy report_templates_create on public.report_templates for insert to authenticated
  with check (private.is_member(workspace_id) and private.has_feature(workspace_id, 'custom_reports'));
create policy report_templates_update on public.report_templates for update to authenticated
  using (workspace_id in (select private.member_workspace_ids()))
  with check (private.is_member(workspace_id) and private.has_feature(workspace_id, 'custom_reports'));
create policy report_templates_delete on public.report_templates for delete to authenticated
  using (workspace_id in (select private.member_workspace_ids()));

-- -----------------------------------------------------------------------------------------------------
-- Stockage des PDF (désactivé : aucune offre ne contient « library_files »)
-- Chemin imposé : <workspace_id>/<document_id>/<version_id>.pdf. Fichiers immuables (pas de politique
-- de mise à jour) ; 20 Mo et type application/pdf imposés par le compartiment.
-- -----------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('documents', 'documents', false, 20971520, array['application/pdf'])
  on conflict (id) do nothing;

-- Version visée par un chemin de fichier, si le chemin est bien formé ; null sinon.
create function private.stored_file_version(p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
  v_uuid constant text := '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  v_version_id uuid;
begin
  if coalesce(array_length(v_parts, 1), 0) <> 3
    or v_parts[1] !~ ('^' || v_uuid || '$')
    or v_parts[2] !~ ('^' || v_uuid || '$')
    or v_parts[3] !~ ('^' || v_uuid || '\.pdf$')
  then
    return null;
  end if;
  select v.id
    into v_version_id
    from public.document_versions v
    where v.id = left(v_parts[3], 36)::uuid
      and v.document_id = v_parts[2]::uuid
      and v.workspace_id = v_parts[1]::uuid;
  return v_version_id;
end;
$$;

-- Dépôt autorisé seulement : pour un membre, si l'offre inclut le stockage, si la personne qui dépose a
-- consenti pour ce fichier précis (consentement en vigueur) et dans la limite de fichiers de l'offre.
create function private.can_store_file(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_version_id uuid := private.stored_file_version(p_name);
  v_workspace_id uuid;
  v_max bigint;
  v_count bigint;
begin
  if v_version_id is null then
    return false;
  end if;
  v_workspace_id := split_part(p_name, '/', 1)::uuid;
  if not private.is_member(v_workspace_id) or not private.has_feature(v_workspace_id, 'library_files') then
    return false;
  end if;
  if not exists (
    select 1
    from public.document_versions v
    join public.consents c on c.id = v.storage_consent_id
    where v.id = v_version_id and c.revoked_at is null and c.user_id = (select auth.uid())
  ) then
    return false;
  end if;
  select (p.limits ->> 'stored_files_max')::bigint
    into v_max
    from public.workspaces w
    join public.plans p on p.id = w.plan_id
    where w.id = v_workspace_id;
  select count(*)
    into v_count
    from storage.objects o
    where o.bucket_id = 'documents' and o.name like v_workspace_id::text || '/%';
  return v_count < coalesce(v_max, 0);
end;
$$;

-- Lecture : membre de l'espace, et consentement toujours en vigueur.
create function private.can_read_stored_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.document_versions v
    join public.consents c on c.id = v.storage_consent_id
    where v.id = private.stored_file_version(p_name)
      and c.revoked_at is null
      and private.is_member(v.workspace_id)
  );
$$;

-- Suppression : tout membre de l'espace, y compris sans abonnement ni consentement en vigueur.
create function private.can_delete_stored_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- CASE : l'ordre d'évaluation d'un AND n'est pas garanti, la conversion ne doit suivre que la validation.
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.is_member(split_part(p_name, '/', 1)::uuid)
    else false
  end;
$$;

revoke execute on function private.stored_file_version(text), private.can_store_file(text),
  private.can_read_stored_file(text), private.can_delete_stored_file(text) from public;
grant execute on function private.stored_file_version(text), private.can_store_file(text),
  private.can_read_stored_file(text), private.can_delete_stored_file(text) to authenticated, service_role;

-- Fichiers à supprimer par le nettoyage périodique (Edge Function, rôle service_role, via l'API Storage) :
-- version supprimée, chemin invalide, consentement absent ou retiré.
create function private.orphaned_stored_files()
returns setof text
language sql
stable
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'documents'
    and not exists (
      select 1
      from public.document_versions v
      join public.consents c on c.id = v.storage_consent_id
      where v.id = private.stored_file_version(o.name) and c.revoked_at is null
    );
$$;

revoke execute on function private.orphaned_stored_files() from public, authenticated;
grant execute on function private.orphaned_stored_files() to service_role;

create policy documents_bucket_read on storage.objects for select to authenticated
  using (bucket_id = 'documents' and private.can_read_stored_file(name));
create policy documents_bucket_create on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and private.can_store_file(name));
create policy documents_bucket_delete on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and private.can_delete_stored_file(name));
