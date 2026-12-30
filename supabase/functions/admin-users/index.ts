// admin-users: creates and changes LMS logins (Supabase Auth users). Admins only.
//
// POST { action: 'upsert', items: [{ accountId, email, password? }] } create the login, or set a new
//                                                                    password / email if it exists
//                                                                    (password may be left out then)
//      { action: 'delete', accountId }                               remove the login
//      { action: 'list' }                                            account ids that have a login
// The caller's own token decides whether they are an admin (lms_is_admin in the database).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MAX_BATCH = 100;
const ok = (s: unknown, max = 200): s is string => typeof s === 'string' && s.length > 0 && s.length <= max;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authHeader = req.headers.get('Authorization') ?? '';

  const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: isAdmin, error: whoErr } = await caller.rpc('lms_is_admin');
  if (whoErr || isAdmin !== true) return json(403, { error: 'admins only' });

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  let body: { action?: string; items?: unknown; accountId?: unknown };
  try { body = await req.json(); } catch { return json(400, { error: 'bad json' }); }

  const userIdOf = async (accountId: string): Promise<string | null> => {
    const { data } = await db.from('lms_profiles').select('user_id').eq('account_id', accountId).maybeSingle();
    return data?.user_id ?? null;
  };
  const userIdByEmail = async (email: string): Promise<string | null> => {
    for (let page = 1; page < 50; page++) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const hit = data.users.find(u => u.email?.toLowerCase() === email);
      if (hit) return hit.id;
      if (data.users.length < 1000) return null;
    }
    return null;
  };

  if (body.action === 'list') {
    const { data, error } = await db.from('lms_profiles').select('account_id');
    if (error) return json(500, { error: error.message });
    return json(200, { accounts: data.map(r => r.account_id) });
  }

  if (body.action === 'delete') {
    if (!ok(body.accountId)) return json(400, { error: 'accountId' });
    if (body.accountId === 'admin-hr') return json(400, { error: 'the built-in admin cannot be removed' });
    const id = await userIdOf(body.accountId);
    if (id) {
      const { error } = await db.auth.admin.deleteUser(id);
      if (error) return json(500, { error: error.message });
    }
    return json(200, { deleted: !!id });
  }

  if (body.action === 'upsert') {
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length || items.length > MAX_BATCH) return json(400, { error: `1 to ${MAX_BATCH} items` });
    const results: { accountId: string; ok: boolean; created?: boolean; error?: string }[] = [];
    for (const raw of items as Record<string, unknown>[]) {
      const accountId = raw?.accountId, email = typeof raw?.email === 'string' ? raw.email.trim().toLowerCase() : '', password = raw?.password;
      const hasPassword = password !== undefined && password !== null && password !== '';
      if (!ok(accountId) || !EMAIL.test(email) || (hasPassword && (!ok(password, 128) || (password as string).length < 8))) {
        results.push({ accountId: String(accountId ?? ''), ok: false, error: 'invalid' });
        continue;
      }
      try {
        let id = await userIdOf(accountId);
        let created = false;
        if (!id) {
          if (!hasPassword) { results.push({ accountId, ok: false, error: 'password needed for a new login' }); continue; }
          const res = await db.auth.admin.createUser({ email, password: password as string, email_confirm: true, user_metadata: { account_id: accountId } });
          if (res.error) {
            // Already a Supabase user with that email. Take it over only if it isn't another LMS
            // account's login (e.g. a user made by hand in the dashboard); never steal a login.
            if (!/already|exists|registered/i.test(res.error.message)) throw res.error;
            id = await userIdByEmail(email);
            if (!id) throw res.error;
            const { data: linked } = await db.from('lms_profiles').select('account_id').eq('user_id', id).maybeSingle();
            if (linked && linked.account_id !== accountId) { results.push({ accountId, ok: false, error: 'email already used by another account' }); continue; }
          } else { id = res.data.user!.id; created = true; }
          const link = await db.from('lms_profiles').upsert({ user_id: id, account_id: accountId });
          if (link.error) throw link.error;
        }
        if (!created) {
          const upd = await db.auth.admin.updateUserById(id, hasPassword ? { email, password: password as string, email_confirm: true } : { email, email_confirm: true });
          if (upd.error) throw upd.error;
        }
        results.push({ accountId, ok: true, created });
      } catch (e) {
        results.push({ accountId, ok: false, error: e instanceof Error ? e.message : String(e) });
      }
    }
    return json(200, { results });
  }

  return json(400, { error: 'unknown action' });
});
