/**
 * Whole-LMS backup file.
 *
 * Plain file:      { format, version, app, createdAt, createdBy, summary, data: { storageKey: rawJson }, checksum }
 * Encrypted file:  { format, version, encrypted: true, kdf, cipher, payload }  (payload = the plain file, AES-256-GCM)
 *
 * The checksum is SHA-256 over the data, so a damaged or hand-edited file is refused on restore.
 * Passwords inside are already salted hashes; encryption protects salaries, contacts and finance figures.
 */

export const BACKUP_FORMAT = 'cmind-lms-backup';
export const BACKUP_VERSION = 1;
export const KEY_PREFIX = 'cmind-';
/** Never backed up or restored: the login session and backup bookkeeping. */
// Not saved in backups: the login session, and the database outbox / sync markers (a restore re-sends everything).
export const SKIP_KEYS = ['cmind-auth-v2', 'cmind-last-backup', 'cmind-ledger-outbox', 'cmind-ledger-synced-with', 'cmind-sync-v2-with', 'cmind-ledger-replace', 'cmind-ledger-refused'];
const KDF_ITERATIONS = 310_000;

export interface BackupSummary {
  accounts: number; schools: number; classes: number; sessions: number; transactions: number;
  contracts: number; attendance: number; tasks: number; assignments: number;
}
export interface PlainBackup {
  format: typeof BACKUP_FORMAT;
  version: number;
  app: string;
  createdAt: string;
  createdBy: string;
  summary: BackupSummary;
  data: Record<string, string>;
  checksum: string;
}
export interface EncryptedBackup {
  format: typeof BACKUP_FORMAT;
  version: number;
  encrypted: true;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iterations: number; salt: string };
  cipher: { name: 'AES-GCM'; iv: string };
  payload: string;
}

const enc = new TextEncoder();
const dec = new TextDecoder();
const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = (b64: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');

/** Stable JSON (sorted keys) so the checksum doesn't depend on key order. */
const canonical = (data: Record<string, string>) => JSON.stringify(Object.keys(data).sort().map(k => [k, data[k]]));
export const checksumOf = async (data: Record<string, string>) => hex(await crypto.subtle.digest('SHA-256', enc.encode(canonical(data))));

const count = (data: Record<string, string>, key: string, path: string[]) => {
  try {
    let cur: unknown = JSON.parse(data[key] ?? 'null')?.state;
    for (const p of path) cur = (cur as Record<string, unknown>)?.[p];
    return Array.isArray(cur) ? cur.length : 0;
  } catch { return 0; }
};
export function summarize(data: Record<string, string>): BackupSummary {
  return {
    accounts: count(data, 'cmind-accounts-v1', ['accounts']),
    schools: count(data, 'cmind-schools-v1', ['schools']),
    classes: count(data, 'cmind-schools-v1', ['classes']),
    sessions: count(data, 'cmind-schools-v1', ['sessions']),
    transactions: count(data, 'cmind-ledger-v1', ['txns']),
    contracts: count(data, 'cmind-ledger-v1', ['contracts']),
    attendance: count(data, 'cmind-ledger-v1', ['visits']),
    tasks: count(data, 'cmind-tasks-v1', ['tasks']),
    assignments: count(data, 'cmind-data-v1', ['assignments']),
  };
}

export async function buildBackup(data: Record<string, string>, createdBy: string, now = new Date()): Promise<PlainBackup> {
  const clean = Object.fromEntries(Object.entries(data).filter(([k]) => k.startsWith(KEY_PREFIX) && !SKIP_KEYS.includes(k)));
  return {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, app: 'CMind LMS', createdAt: now.toISOString(), createdBy,
    summary: summarize(clean), data: clean, checksum: await checksumOf(clean),
  };
}

async function keyFrom(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptBackup(plain: PlainBackup, password: string): Promise<EncryptedBackup> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFrom(password, salt, KDF_ITERATIONS);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(plain)));
  return {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, encrypted: true,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: KDF_ITERATIONS, salt: toB64(salt) },
    cipher: { name: 'AES-GCM', iv: toB64(iv) },
    payload: toB64(ct),
  };
}

export type ReadResult =
  | { ok: true; backup: PlainBackup }
  | { ok: false; reason: 'not-json' | 'not-backup' | 'too-new' | 'needs-password' | 'wrong-password' | 'damaged' };

/** Read a backup file's text. Encrypted files need the password. */
export async function readBackup(text: string, password?: string): Promise<ReadResult> {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { ok: false, reason: 'not-json' }; }
  const f = parsed as Partial<PlainBackup & EncryptedBackup>;
  if (f?.format !== BACKUP_FORMAT) return { ok: false, reason: 'not-backup' };
  if ((f.version ?? 0) > BACKUP_VERSION) return { ok: false, reason: 'too-new' };
  let plain = f as PlainBackup;
  if (f.encrypted) {
    if (!password) return { ok: false, reason: 'needs-password' };
    try {
      const key = await keyFrom(password, fromB64(f.kdf!.salt), f.kdf!.iterations);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(f.cipher!.iv) }, key, fromB64(f.payload!));
      plain = JSON.parse(dec.decode(pt));
    } catch { return { ok: false, reason: 'wrong-password' }; }
  }
  if (!plain.data || typeof plain.data !== 'object' || Object.values(plain.data).some(v => typeof v !== 'string')) return { ok: false, reason: 'damaged' };
  if ((await checksumOf(plain.data)) !== plain.checksum) return { ok: false, reason: 'damaged' };
  return { ok: true, backup: plain };
}

export const backupFileName = (encrypted: boolean, now = new Date()) =>
  `cmind-lms-backup-${now.toISOString().slice(0, 16).replace(/[:T]/g, '-')}${encrypted ? '.locked' : ''}.json`;
