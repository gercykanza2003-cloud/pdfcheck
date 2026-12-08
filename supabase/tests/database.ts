/**
 * Base PostgreSQL embarquée (PGlite) pour tester les migrations : doublure de Supabase, puis
 * migrations dans l'ordre. Chaque test travaille sur un clone de la base préparée.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { PGlite, type PGliteInterface, type Transaction } from '@electric-sql/pglite';

const SUPABASE_DIR = path.resolve(import.meta.dirname, '..');

export async function createMigratedDatabase(): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec(await readFile(path.join(import.meta.dirname, 'supabase-stub.sql'), 'utf8'));
  const migrationsDir = path.join(SUPABASE_DIR, 'migrations');
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  for (const file of files) await db.exec(await readFile(path.join(migrationsDir, file), 'utf8'));
  return db;
}

/** Rôle sous lequel une requête arrive, comme derrière l'API de Supabase. */
export type Actor =
  { role: 'anon' } | { role: 'service_role' } | { role: 'authenticated'; userId: string };

export const anon: Actor = { role: 'anon' };
export const service: Actor = { role: 'service_role' };
export const user = (userId: string): Actor => ({ role: 'authenticated', userId });

/** Exécute `run` dans une transaction, sous le rôle demandé (validée si `run` réussit). */
export function as<T>(
  db: PGliteInterface,
  actor: Actor,
  run: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    if (actor.role === 'authenticated') {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: actor.userId, role: 'authenticated' }),
      ]);
    }
    await tx.exec(`set local role ${actor.role}`);
    return run(tx);
  });
}

/** Lignes d'une requête exécutée sous un rôle donné. */
export async function rows<T>(
  db: PGliteInterface,
  actor: Actor,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return as(db, actor, async (tx) => (await tx.query<T>(sql, params)).rows);
}

export interface TestUser {
  id: string;
  workspaceId: string;
}

/** Inscription (comme le ferait Supabase Auth) : renvoie l'utilisateur et son espace personnel. */
export async function signUp(db: PGliteInterface, email: string): Promise<TestUser> {
  const id = crypto.randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  const { rows: workspaces } = await db.query<{ id: string }>(
    `select id from public.workspaces where created_by = $1 and kind = 'personal'`,
    [id],
  );
  const workspace = workspaces[0];
  if (!workspace) throw new Error('Espace personnel non créé');
  return { id, workspaceId: workspace.id };
}
