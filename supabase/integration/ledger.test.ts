// Company books (ledger_*): only listed admins can read or write, every change is audited,
// and the file is safe to run twice. Runs on real Postgres with the test-only Supabase shim.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const ADMIN_URL = process.env.DATABASE_URL ?? 'postgres://postgres@127.0.0.1:5433/postgres';
const DB = `cmind_ledger_${process.pid}`;
const MIGRATION = readFileSync(join(here, '..', 'migrations', '20261210000010_ledger.sql'), 'utf8');

let admin: pg.Client;
let db: pg.Client;
const U = { hr: randomUUID(), teacher: randomUUID(), impostor: randomUUID() };
type Who = keyof typeof U | null;

async function as<T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.query('begin');
  try {
    const claims = who ? { sub: U[who], role: 'authenticated', email: who === 'impostor' ? 'hr@cmind.tech' : `${who}@cmind.tech` } : { role: 'anon' };
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await db.query(`set local role ${who ? 'authenticated' : 'anon'}`);
    const res = await db.query(sql, params);
    await db.query('commit');
    return res.rows as T[];
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}
async function rejects(who: Who, sql: string, params: unknown[], code: string) {
  await assert.rejects(as(who, sql, params), (e: { code?: string; message?: string }) => {
    assert.equal(e.code, code, `expected SQLSTATE ${code}, got ${e.code}: ${e.message}`);
    return true;
  });
}
const TXN = `insert into ledger_txns (id, type, amount, date, title, category, status, paid_date, paid_by)
             values ($1, 'out', 2500, '2026-12-01', 'Internet', 'internet', $2, $3, 'Serag')`;

before(async () => {
  admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${DB}`);
  await admin.query(`create database ${DB}`);
  const url = new URL(ADMIN_URL); url.pathname = `/${DB}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  await db.query(readFileSync(join(here, '00_supabase_shim.sql'), 'utf8'));
  // The admin account exists before the file runs, as the setup guide says.
  await db.query(`insert into auth.users (id, email) values ($1, 'hr@cmind.tech'), ($2, 'teacher@cmind.tech')`, [U.hr, U.teacher]);
  await db.query(MIGRATION);
  await db.query(MIGRATION); // running it again must be harmless
});

after(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${DB}`);
  await admin?.end();
});

test('the setup file gives the books to hr@cmind.tech only, by user id', async () => {
  const rows = await db.query('select user_id, email from ledger_admins');
  assert.deepEqual(rows.rows, [{ user_id: U.hr, email: 'hr@cmind.tech' }]);
  assert.deepEqual(await as('hr', 'select ledger_access() as ok'), [{ ok: true }]);
  assert.deepEqual(await as('teacher', 'select ledger_access() as ok'), [{ ok: false }]);
  // Same email in the token, different user id: no access.
  assert.deepEqual(await as('impostor', 'select ledger_access() as ok'), [{ ok: false }]);
});

test('admin can add, settle and delete an entry; each change is audited with who did it', async () => {
  await as('hr', TXN, ['t1', 'due', null]);
  await as('hr', `update ledger_txns set status='paid', paid_date='2026-12-05', paid_by='Omar', place='Bank Misr, Nasr City', reference='R-77' where id='t1'`);
  const [row] = await as<{ status: string; paid_date: Date; updated_by: string }>('hr', `select status, paid_date, updated_by from ledger_txns where id='t1'`);
  assert.equal(row.status, 'paid');
  assert.equal(row.updated_by, U.hr);
  await as('hr', `delete from ledger_txns where id='t1'`);
  const log = await as<{ action: string; actor: string; actor_email: string }>('hr', `select action, actor, actor_email from ledger_audit where row_id='t1' order by id`);
  assert.deepEqual(log.map(l => l.action), ['insert', 'update', 'delete']);
  assert.ok(log.every(l => l.actor === U.hr && l.actor_email === 'hr@cmind.tech'));
});

test('a paid entry must have a payment date; amounts must be positive', async () => {
  await rejects('hr', TXN, ['t2', 'paid', null], '23514');
  await rejects('hr', `insert into ledger_txns (id, type, amount, date, category, status) values ('t3','in',-5,'2026-12-01','grant','due')`, [], '23514');
});

test('anyone who is not a listed admin sees nothing and cannot write', async () => {
  await as('hr', TXN, ['t4', 'paid', '2026-12-02']);
  for (const who of ['teacher', 'impostor'] as const) {
    assert.equal((await as(who, 'select * from ledger_txns')).length, 0);
    assert.equal((await as(who, 'select * from ledger_audit')).length, 0);
    await rejects(who, TXN, [`x-${who}`, 'due', null], '42501');
    await as(who, `update ledger_txns set amount = 1 where id = 't4'`);
    await as(who, `delete from ledger_txns where id = 't4'`);
  }
  const [still] = await as<{ amount: string }>('hr', `select amount from ledger_txns where id='t4'`);
  assert.equal(Number(still.amount), 2500);
  await rejects(null, 'select * from ledger_txns', [], '42501');
});

test('nobody can edit or erase the audit log, not even an admin', async () => {
  await rejects('hr', `delete from ledger_audit`, [], '42501');
  await rejects('hr', `update ledger_audit set actor_email = 'x'`, [], '42501');
  await rejects('hr', `insert into ledger_audit (tbl, action) values ('x', 'insert')`, [], '42501');
});

test('the rest of the LMS (lms_records): admins only, audited, ids must match their parts', async () => {
  await db.query(readFileSync(join(here, '..', 'migrations', '20261213000011_lms_records.sql'), 'utf8'));
  const ins = `insert into lms_records (id, store, kind, rid, data) values ($1, 'cmind-schools-v1', 'schools', 's1', '{"id":"s1"}')`;
  await as('hr', ins, ['cmind-schools-v1|schools|s1']);
  assert.equal((await as('hr', 'select * from lms_records')).length, 1);
  assert.equal((await as('teacher', 'select * from lms_records')).length, 0);
  await rejects('teacher', ins, ['cmind-schools-v1|schools|s1'], '42501');
  await rejects(null, 'select * from lms_records', [], '42501');
  await rejects('hr', ins, ['wrong-id'], '23514');
  const log = await as<{ action: string }>('hr', `select action from ledger_audit where tbl = 'lms_records'`);
  assert.deepEqual(log.map(l => l.action), ['insert']);
});
