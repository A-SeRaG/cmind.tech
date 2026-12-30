import { loadCloudConfig } from './config';
import { getClient, useCloudStore } from './ledgerSync';

/**
 * LMS logins live in Supabase Auth and are made by the admin-users Edge Function (admins only).
 * 'cloud'   the admin is signed in to the database: logins are created there
 * 'local'   no database configured (development): the old in-browser passwords are used
 * 'blocked' a database exists but this browser isn't connected to it: don't create accounts nobody can use
 */
export type LoginMode = 'cloud' | 'local' | 'blocked';
export class LoginError extends Error {}

export async function loginMode(): Promise<LoginMode> {
  if (!(await loadCloudConfig())) return 'local';
  const s = useCloudStore.getState();
  return s.phase === 'ready' && s.admin ? 'cloud' : 'blocked';
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const c = await getClient();
  if (!c) throw new LoginError('no database');
  const { data, error } = await c.functions.invoke('admin-users', { body });
  if (error) {
    let detail = error.message;
    try { detail = (await (error as { context?: Response }).context?.json())?.error ?? detail; } catch { /* keep message */ }
    throw new LoginError(detail);
  }
  return data as T;
}

export interface LoginItem { accountId: string; email: string; password?: string }
export interface LoginResult { accountId: string; ok: boolean; created?: boolean; error?: string }

/** Create logins or set new passwords / emails, 100 at a time. onProgress gets how many are done. */
export async function upsertLogins(items: LoginItem[], onProgress?: (done: number) => void): Promise<LoginResult[]> {
  const out: LoginResult[] = [];
  for (let i = 0; i < items.length; i += 100) {
    const { results } = await call<{ results: LoginResult[] }>({ action: 'upsert', items: items.slice(i, i + 100) });
    out.push(...results);
    onProgress?.(out.length);
  }
  return out;
}

export async function deleteLogin(accountId: string): Promise<void> {
  await call({ action: 'delete', accountId });
}

/** Account ids that have a database login. */
export async function listLogins(): Promise<Set<string>> {
  const { accounts } = await call<{ accounts: string[] }>({ action: 'list' });
  return new Set(accounts);
}
