import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, encryptBackup, readBackup } from './backup.ts';

const data = {
  'cmind-accounts-v1': JSON.stringify({ state: { accounts: [{ id: 'a' }, { id: 'b' }] }, version: 0 }),
  'cmind-ledger-v1': JSON.stringify({ state: { txns: [{ id: 't', note: 'مدرسة النيل' }], contracts: [], visits: [] } }),
  'cmind-auth-v2': JSON.stringify({ state: { user: { id: 'a' } } }),
  'other-app': 'x',
};

describe('backup', () => {
  it('keeps CMind data, drops the login session and other apps, and counts records', async () => {
    const b = await buildBackup(data, 'HR');
    assert.deepEqual(Object.keys(b.data).sort(), ['cmind-accounts-v1', 'cmind-ledger-v1']);
    assert.equal(b.summary.accounts, 2);
    assert.equal(b.summary.transactions, 1);
  });
  it('round-trips a plain file', async () => {
    const b = await buildBackup(data, 'HR');
    const r = await readBackup(JSON.stringify(b));
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.backup.data['cmind-ledger-v1'], data['cmind-ledger-v1']);
  });
  it('refuses a changed file', async () => {
    const b = await buildBackup(data, 'HR');
    b.data['cmind-accounts-v1'] = b.data['cmind-accounts-v1'].replace('"b"', '"z"');
    assert.deepEqual(await readBackup(JSON.stringify(b)), { ok: false, reason: 'damaged' });
  });
  it('encrypts, needs the password, rejects a wrong one, opens with the right one', async () => {
    const b = await buildBackup(data, 'HR');
    const e = JSON.stringify(await encryptBackup(b, 'Nile-2026-secret'));
    assert.ok(!e.includes('مدرسة') && !e.includes('accounts'));
    assert.deepEqual(await readBackup(e), { ok: false, reason: 'needs-password' });
    assert.deepEqual(await readBackup(e, 'wrong'), { ok: false, reason: 'wrong-password' });
    const r = await readBackup(e, 'Nile-2026-secret');
    assert.ok(r.ok);
  });
  it('rejects files that are not backups or are from a newer version', async () => {
    assert.deepEqual(await readBackup('nope'), { ok: false, reason: 'not-json' });
    assert.deepEqual(await readBackup('{"a":1}'), { ok: false, reason: 'not-backup' });
    assert.deepEqual(await readBackup('{"format":"cmind-lms-backup","version":99}'), { ok: false, reason: 'too-new' });
  });
});
