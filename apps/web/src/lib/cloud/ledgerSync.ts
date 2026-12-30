import { create } from 'zustand';
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SETTINGS, useLedgerStore } from '@/store/ledgerStore';
import { useAccountStore } from '@/store/accountStore';
import { useSchoolStore } from '@/store/schoolStore';
import { usePayStore } from '@/store/payStore';
import { useTaskStore } from '@/store/taskStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { useDataStore } from '@/store/dataStore';
import { MARK_RID, diffSlice, rowId, rowsToSlices, sliceToRows, type Slice } from './stateRows';
import { loadCloudConfig } from './config';
import {
  COLLECTIONS, FROM_ROW, TABLE_OF, TABLE_ORDER, TO_ROW, diffById, settingsFromRow, settingsToRow,
  type Collection, type Row, type Table,
} from './ledgerRows';

/**
 * Keeps the LMS in the Supabase database: the company books (ledger_* tables) and everything
 * else the app saves (accounts, schools, timetables, pay, tasks, points, curriculum, assignments,
 * news, messages, submissions → lms_records, one row per record).
 *
 * - Every change in the app goes into an outbox saved in this browser, then to the database.
 *   If the internet drops or the tab closes, nothing is lost: the outbox is sent on the next chance.
 * - The database is the source of truth: on sign-in, on focus, every 2 minutes and whenever another
 *   admin changes something (live updates), the app reloads the books from it.
 * - The first time a browser connects, whatever it already holds is uploaded (by id, so twice is harmless).
 * - After a backup is restored, the restored books replace the database copy.
 */

export type Phase = 'loading' | 'off' | 'signed-out' | 'not-setup' | 'no-access' | 'ready';
export type ConnectResult = 'ok' | 'bad-login' | 'not-confirmed' | 'other' | 'no-access' | 'not-setup' | 'off' | 'network';
export interface Refused { key: string; table: Table; id: string; message: string }

interface CloudState {
  phase: Phase;
  email?: string;
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSync?: string;
  problem?: 'network' | 'server';
  refused: Refused[];
  /** Who is signed in to the database: their LMS account row, admin, and access to the books. */
  account?: Record<string, unknown> | null;
  admin?: boolean;
  books?: boolean;
}

export const OUTBOX_KEY = 'cmind-ledger-outbox';
export const SYNCED_KEY = 'cmind-sync-v2-with';   // v2: the whole LMS, not only the books
export const REPLACE_KEY = 'cmind-ledger-replace';
const REFUSED_KEY = 'cmind-ledger-refused';
const ALL_TABLES: Table[] = ['lms_records', 'ledger_settings', ...COLLECTIONS.map(c => TABLE_OF[c])];

// The other saved parts of the LMS. Not saved: login session, language, theme (per device).
interface Persisted {
  getState: () => unknown;
  setState: (s: Slice) => void;
  subscribe: (fn: (next: unknown, prev: unknown) => void) => () => void;
  persist: { getOptions: () => { name?: string; partialize?: (s: never) => unknown }; hasHydrated: () => boolean; onFinishHydration: (fn: () => void) => () => void };
}
const STORES = [useAccountStore, useSchoolStore, usePayStore, useTaskStore, useGamificationStore, useDataStore] as unknown as Persisted[];
const nameOf = (st: Persisted) => st.persist.getOptions().name!;
const sliceOf = (st: Persisted, state: unknown): Slice => {
  const part = st.persist.getOptions().partialize;
  const raw = (part ? part(state as never) : state) as Slice;
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v !== 'function'));
};
const PAGE = 1000;

const readJson = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return fallback; }
};

interface Op { table: Table; id: string; row: Row | null; seq: number }
const outbox = new Map<string, Op>(readJson<Op[]>(OUTBOX_KEY, []).map(o => [`${o.table}:${o.id}`, o]));
let seq = Math.max(0, ...[...outbox.values()].map(o => o.seq));

export const useCloudStore = create<CloudState>(() => ({
  phase: 'loading',
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  syncing: false,
  pending: outbox.size,
  refused: readJson<Refused[]>(REFUSED_KEY, []),
}));
const patch = (p: Partial<CloudState>) => useCloudStore.setState(p);
const isAdmin = () => !!useCloudStore.getState().admin;
/** Admins with the books sync everything; everyone else only the LMS rows they may see. */
const syncTables = (): Table[] => (useCloudStore.getState().books ? ALL_TABLES : ['lms_records']);

// ── Outbox ──────────────────────────────────────────────────────────────────
let localVersion = 0;
function saveOutbox() {
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify([...outbox.values()])); } catch { /* storage full: still in memory */ }
  patch({ pending: outbox.size });
}
function enqueue(table: Table, id: string, row: Row | null) {
  outbox.set(`${table}:${id}`, { table, id, row, seq: ++seq });
  localVersion++;
  saveOutbox();
  scheduleFlush(250);
}
/** Every row this browser holds, per table. Settings only when asked (see below). */
function localRows(withSettings: boolean): [Table, Row][] {
  const s = useLedgerStore.getState();
  const out: [Table, Row][] = [];
  if (withSettings) out.push(['ledger_settings', settingsToRow(s.settings)]);
  for (const c of COLLECTIONS) for (const x of s[c]) out.push([TABLE_OF[c], TO_ROW[c](x)]);
  for (const st of STORES) for (const r of sliceToRows(nameOf(st), sliceOf(st, st.getState()))) out.push(['lms_records', r]);
  return out;
}
function enqueueAll(withSettings: boolean) {
  for (const [table, row] of localRows(withSettings)) enqueue(table, String(row.id), row);
}

// Every change in the books → outbox. Changes that came from the database are skipped.
let applyingRemote = false;
const watch = () => useLedgerStore.subscribe((next, prev) => {
  if (applyingRemote) return;
  for (const c of COLLECTIONS) {
    const { upserts, deletes } = diffById<{ id: string }>(prev[c], next[c]);
    for (const x of upserts) enqueue(TABLE_OF[c], x.id, TO_ROW[c](x as never));
    for (const id of deletes) enqueue(TABLE_OF[c], id, null);
  }
  if (prev.settings !== next.settings) enqueue('ledger_settings', 'main', settingsToRow(next.settings));
});
if (useLedgerStore.persist.hasHydrated()) watch();
else useLedgerStore.persist.onFinishHydration(() => watch());

// Every change anywhere else in the LMS → outbox.
for (const st of STORES) {
  const go = () => st.subscribe((next, prev) => {
    if (applyingRemote) return;
    const name = nameOf(st);
    const { upserts, deletes } = diffSlice(name, sliceOf(st, prev), sliceOf(st, next), { itemsOnly: !isAdmin() });
    for (const r of upserts) enqueue('lms_records', String(r.id), r);
    for (const id of deletes) enqueue('lms_records', id, null);
  });
  if (st.persist.hasHydrated()) go(); else st.persist.onFinishHydration(go);
}

// ── Client ──────────────────────────────────────────────────────────────────
let client: SupabaseClient | null = null;
let projectUrl = '';
export async function getClient(): Promise<SupabaseClient | null> {
  if (client) return client;
  const cfg = await loadCloudConfig();
  if (!cfg) return null;
  const { createClient } = await import('@supabase/supabase-js');
  client ??= createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  projectUrl = cfg.url;
  return client;
}

interface DbError { message?: string; code?: string; status?: number }
const isNetwork = (e: DbError) => !e.code && /fetch|network|load failed|timed? ?out|abort/i.test(e.message ?? '');
const isAuthLost = (e: DbError) => e.code === 'PGRST301' || e.code === 'PGRST303' || e.status === 401 || /jwt/i.test(e.message ?? '');
const isDenied = (e: DbError) => e.code === '42501' || e.status === 403;
const isBadData = (e: DbError) => /^(22|23)/.test(e.code ?? '');

// ── Start / stop ────────────────────────────────────────────────────────────
let started = false;
let channel: RealtimeChannel | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let lastPull = 0;

export async function initCloud() {
  if (started) return;
  started = true;
  window.addEventListener('online', () => { patch({ online: true }); void flush().then(() => pull()); });
  window.addEventListener('offline', () => patch({ online: false }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastPull > 30_000) void pull();
  });
  const c = await getClient();
  if (!c) { patch({ phase: 'off' }); return; }
  c.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') { stopLive(); patch({ phase: 'signed-out' }); }
  });
  const { data } = await c.auth.getSession();
  if (!data.session) { patch({ phase: 'signed-out' }); return; }
  patch({ email: data.session.user.email });
  const access = await checkAccess();
  if (access === 'ok' || access === 'network') await begin(access === 'network');
  else patch({ phase: access });
}

async function checkAccess(): Promise<'ok' | 'no-access' | 'not-setup' | 'network'> {
  const who = await client!.rpc('lms_whoami');
  if (!who.error) {
    const w = who.data as { account: Record<string, unknown> | null; admin: boolean; books: boolean };
    const account = w.account && w.account.role ? w.account : null;
    patch({ account, admin: !!w.admin, books: !!w.books });
    return account || w.admin ? 'ok' : 'no-access';
  }
  if (isNetwork(who.error)) return 'network';
  // A database without the accounts update yet: books access only, as before.
  const { data, error } = await client!.rpc('ledger_access');
  if (!error) { patch({ account: null, admin: data === true, books: data === true }); return data === true ? 'ok' : 'no-access'; }
  if (isNetwork(error)) return 'network';
  if (error.code === 'PGRST202' || error.code === '42883' || error.code === 'PGRST205') return 'not-setup';
  return 'no-access';
}

async function begin(offline = false) {
  patch({ phase: 'ready', problem: offline ? 'network' : undefined });
  if (!isAdmin()) {
    // Teachers and students: this browser's copy is never uploaded, the database's view replaces it.
    for (const [key, op] of outbox) if (op.table !== 'lms_records') outbox.delete(key);
    saveOutbox();
  } else if (localStorage.getItem(REPLACE_KEY)) {
    await replaceDatabase();
  } else if (localStorage.getItem(SYNCED_KEY) !== projectUrl) {
    // First time on this database: upload only what the database doesn't have yet,
    // so an old copy in this browser never overwrites newer work done elsewhere.
    if (await seedMissing()) localStorage.setItem(SYNCED_KEY, projectUrl);
  }
  await flush();
  await pull();
  startLive();
}

function startLive() {
  if (!client || channel) return;
  channel = client.channel('cmind-ledger');
  for (const table of syncTables()) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => schedulePull(800));
  }
  channel.subscribe();
  timer = setInterval(() => { if (document.visibilityState === 'visible') void pull(); }, 120_000);
}
function stopLive() {
  if (channel && client) void client.removeChannel(channel);
  channel = null;
  if (timer) clearInterval(timer);
  timer = null;
}

/** Sign in to the database. Called by the Connect dialog and, quietly, when an admin logs in to the LMS. */
export async function connect(email: string, password: string): Promise<{ result: ConnectResult; detail?: string }> {
  const c = await getClient();
  if (!c) { patch({ phase: 'off' }); return { result: 'off' }; }
  const { error } = await c.auth.signInWithPassword({ email: email.trim(), password });
  if (error) {
    const code = (error as { code?: string }).code ?? '';
    console.warn('[cmind] database sign-in failed:', error.status, code, error.message);
    if (isNetwork(error) || error.status === 0) return { result: 'network', detail: error.message };
    if (code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) return { result: 'bad-login' };
    if (code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) return { result: 'not-confirmed' };
    return { result: 'other', detail: [error.status, code, error.message].filter(Boolean).join(' · ') };
  }
  patch({ email: email.trim().toLowerCase() });
  const access = await checkAccess();
  if (access === 'ok') { await begin(); return { result: 'ok' }; }
  if (access === 'network') { await begin(true); return { result: 'network' }; }
  await c.auth.signOut();
  patch({ phase: access });
  return { result: access };
}

/** Sign out of the database only (the LMS session stays). */
export async function disconnect() {
  stopLive();
  if (client) await client.auth.signOut();
  patch({ phase: client ? 'signed-out' : 'off', email: undefined });
}

/**
 * LMS logout: sign out of the database too, and if everything is saved there,
 * remove the books from this browser so the next person on this computer can't see them.
 */
export async function onLogout() {
  const { phase } = useCloudStore.getState();
  if (phase === 'ready' && outbox.size === 0) clearLocal();
  if (client && phase !== 'off') await disconnect();
  patch({ account: null, admin: false, books: false });
}

/** Remove everything the last person saw from this browser (it all lives in the database). */
function clearLocal() {
  applyingRemote = true;
  try {
    useLedgerStore.setState({ settings: DEFAULT_SETTINGS, txns: [], contracts: [], visits: [], payouts: [], transfers: [] });
    for (const st of STORES as unknown as { setState: (s: unknown, replace?: boolean) => void; getInitialState: () => unknown }[]) {
      st.setState(st.getInitialState(), true);
    }
  } finally { applyingRemote = false; }
}

/**
 * LMS login for everyone: sign in to the database, then load what this person may see.
 * Returns their LMS account (role, school, class…) when it worked.
 */
export async function signInLMS(email: string, password: string): Promise<{ result: ConnectResult; account?: Record<string, unknown> | null; admin?: boolean }> {
  const prev = useCloudStore.getState().account?.id;
  const r = await connect(email, password);
  const s = useCloudStore.getState();
  if (r.result === 'ok' && prev && prev !== s.account?.id) clearLocal();   // someone else used this browser
  return { result: r.result, account: s.account, admin: s.admin };
}

// ── Sending ─────────────────────────────────────────────────────────────────
let flushing: Promise<void> | null = null;
let again = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 0;

function scheduleFlush(ms: number) {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => { flushTimer = null; void flush(); }, ms);
}
function scheduleRetry() {
  retryDelay = Math.min(60_000, retryDelay ? retryDelay * 2 : 2_000);
  scheduleFlush(retryDelay);
}

/** Send everything in the outbox. Safe to call any time. */
export function flush(): Promise<void> {
  if (flushing) { again = true; return flushing; }
  flushing = sendOutbox().finally(() => {
    flushing = null;
    if (again) { again = false; void flush(); }
  });
  return flushing;
}

function markDone(ops: Op[]) {
  for (const o of ops) {
    const key = `${o.table}:${o.id}`;
    if (outbox.get(key) === o) outbox.delete(key);   // unless it changed again meanwhile
  }
  saveOutbox();
}

function refuse(op: Op, message: string) {
  const key = `${op.table}:${op.id}`;
  if (outbox.get(key) === op) outbox.delete(key);
  const refused = [...useCloudStore.getState().refused.filter(r => r.key !== key), { key, table: op.table, id: op.id, message }];
  try { localStorage.setItem(REFUSED_KEY, JSON.stringify(refused)); } catch { /* ignore */ }
  patch({ refused });
  saveOutbox();
}

export function clearRefused() {
  localStorage.removeItem(REFUSED_KEY);
  patch({ refused: [] });
}

/** Returns false when sending should stop for now. */
async function onError(error: DbError, ops: Op[], retryOne: (op: Op) => Promise<DbError | null>): Promise<boolean> {
  if (isNetwork(error)) { patch({ problem: 'network' }); scheduleRetry(); return false; }
  if (isAuthLost(error)) { stopLive(); patch({ phase: 'signed-out' }); return false; }
  if (isDenied(error) && !isAdmin()) {
    // Teachers and students may change only some rows: drop the ones the database refuses, keep the rest.
    for (const op of ops) {
      const e = ops.length === 1 ? error : await retryOne(op);
      if (!e || isDenied(e)) { if (e) console.warn('[cmind] not allowed, not saved:', op.table, op.id); markDone([op]); }
      else return onError(e, [op], retryOne);
    }
    return true;
  }
  if (isDenied(error)) { stopLive(); patch({ phase: 'no-access' }); return false; }
  if (isBadData(error)) {
    // One bad row fails the whole batch: send them one by one and set aside only the bad ones.
    for (const op of ops) {
      const e = ops.length === 1 ? error : await retryOne(op);
      if (!e) markDone([op]);
      else if (isBadData(e)) refuse(op, e.message ?? '');
      else return onError(e, [op], retryOne);
    }
    return true;
  }
  patch({ problem: 'server' });
  scheduleRetry();
  return false;
}

async function sendOutbox() {
  if (!client || useCloudStore.getState().phase !== 'ready' || outbox.size === 0) return;
  patch({ syncing: true });
  try {
    const ops = [...outbox.values()].sort((a, b) => a.seq - b.seq);
    for (const table of TABLE_ORDER) {
      const ups = ops.filter(o => o.table === table && o.row);
      for (let i = 0; i < ups.length; i += 500) {
        const chunk = ups.slice(i, i + 500);
        const { error } = await client.from(table).upsert(chunk.map(o => o.row!));
        if (!error) { markDone(chunk); continue; }
        const go = await onError(error, chunk, async op => (await client!.from(table).upsert(op.row!)).error);
        if (!go) return;
      }
    }
    for (const table of [...TABLE_ORDER].reverse()) {
      const dels = ops.filter(o => o.table === table && !o.row);
      for (let i = 0; i < dels.length; i += 200) {
        const chunk = dels.slice(i, i + 200);
        const { error } = await client.from(table).delete().in('id', chunk.map(o => o.id));
        if (!error) { markDone(chunk); continue; }
        const go = await onError(error, chunk, async op => (await client!.from(table).delete().eq('id', op.id)).error);
        if (!go) return;
      }
    }
    retryDelay = 0;
    patch({ problem: undefined, lastSync: new Date().toISOString() });
  } finally {
    patch({ syncing: false });
  }
}

// ── Loading ─────────────────────────────────────────────────────────────────
let pullTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePull(ms: number) {
  if (pullTimer) clearTimeout(pullTimer);
  pullTimer = setTimeout(() => { pullTimer = null; void pull(); }, ms);
}

async function fetchAll(table: Table, columns = '*'): Promise<Row[]> {
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client!.from(table).select(columns).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...(data as unknown as Row[]));
    if (data.length < PAGE) return rows;
  }
}

/** Reload the books from the database. Local changes not yet sent are sent first and never overwritten. */
export async function pull(): Promise<void> {
  if (!client || useCloudStore.getState().phase !== 'ready') return;
  if (outbox.size) {
    await flush();
    if (outbox.size) return;
  }
  const version = localVersion;
  patch({ syncing: true });
  let tables: Row[][];
  try {
    tables = await Promise.all(syncTables().map(t => fetchAll(t)));
  } catch (e) {
    const err = e as DbError;
    if (isAuthLost(err)) { stopLive(); patch({ phase: 'signed-out' }); }
    else patch({ problem: isNetwork(err) ? 'network' : 'server' });
    return;
  } finally {
    patch({ syncing: false });
  }
  if (version !== localVersion || outbox.size) { schedulePull(500); return; }   // edited meanwhile: try again after it is sent
  const books = syncTables().length > 1;
  const [recordRows, settingsRows = [], ...lists] = tables;
  const slices = rowsToSlices(recordRows);
  const next: Partial<Record<Collection, unknown[]>> & { settings?: ReturnType<typeof settingsFromRow> } = {};
  if (books) COLLECTIONS.forEach((c, i) => { next[c] = lists[i].map(FROM_ROW[c]); });
  const settings = books ? settingsFromRow(settingsRows[0], DEFAULT_SETTINGS) : undefined;
  if (settings) next.settings = settings;
  applyingRemote = true;
  try {
    if (books) useLedgerStore.setState(next as never);
    for (const st of STORES) {
      const remote = slices[nameOf(st)];
      if (remote && Object.keys(remote).length) st.setState(remote);
    }
  } finally { applyingRemote = false; }
  if (books && !settings) enqueue('ledger_settings', 'main', settingsToRow(useLedgerStore.getState().settings));
  lastPull = Date.now();
  patch({ problem: undefined, lastSync: new Date().toISOString() });
}

async function seedMissing(): Promise<boolean> {
  try {
    const remote = new Set<string>();
    for (const table of ALL_TABLES) {
      if (table === 'ledger_settings') continue;
      for (const r of await fetchAll(table, 'id')) remote.add(`${table}:${String(r.id)}`);
    }
    for (const [table, row] of localRows(false)) {
      if (remote.has(`${table}:${String(row.id)}`)) continue;
      // For the rest of the LMS, a field the database already holds belongs to the database:
      // upload only fields it has never seen. Otherwise an empty or old list in a new browser
      // would add stray rows or bring back records deleted on another computer.
      if (table === 'lms_records' && remote.has(`lms_records:${rowId(String(row.store), String(row.kind), MARK_RID)}`)) continue;
      enqueue(table, String(row.id), row);
    }
    return true;
  } catch {
    return false;
  }
}

/** Make the database hold exactly what this browser holds (used after restoring a backup). */
async function replaceDatabase() {
  enqueueAll(true);
  await flush();
  if (outbox.size) return;                 // try again next time; the flag stays
  const keep = new Set(localRows(true).map(([t, r]) => `${t}:${String(r.id)}`));
  try {
    for (const table of ALL_TABLES) {
      if (table === 'ledger_settings') continue;
      for (const r of await fetchAll(table, 'id')) if (!keep.has(`${table}:${String(r.id)}`)) enqueue(table, String(r.id), null);
    }
  } catch { return; }
  await flush();
  if (!outbox.size) {
    localStorage.removeItem(REPLACE_KEY);
    localStorage.setItem(SYNCED_KEY, projectUrl);
  }
}

// ── Change history (audit log) ──────────────────────────────────────────────
export interface HistoryEntry { at: string; action: 'insert' | 'update' | 'delete'; actor_email: string | null; old_row: Row | null; new_row: Row | null }
export async function fetchHistory(table: Table, rowId: string): Promise<HistoryEntry[] | null> {
  if (!client || useCloudStore.getState().phase !== 'ready') return null;
  const { data, error } = await client.from('ledger_audit').select('at, action, actor_email, old_row, new_row')
    .eq('tbl', table).eq('row_id', rowId).order('id', { ascending: false }).limit(30);
  return error ? null : (data as HistoryEntry[]);
}
