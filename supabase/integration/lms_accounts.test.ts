// Real accounts: each person sees and changes only what concerns them. Real Postgres + test shim.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const ADMIN_URL = process.env.DATABASE_URL ?? 'postgres://postgres@127.0.0.1:5433/postgres';
const DB = `cmind_lmsacc_${process.pid}`;
const sql = (f: string) => readFileSync(join(here, '..', 'migrations', f), 'utf8');

let admin: pg.Client;
let db: pg.Client;
// Supabase users ↔ LMS accounts
const U = { hr: randomUUID(), mona: randomUUID(), ali: randomUUID(), sara: randomUUID(), omar: randomUUID() };
type Who = keyof typeof U | null;

async function as<T = Record<string, unknown>>(who: Who, q: string, params: unknown[] = []): Promise<T[]> {
  await db.query('begin');
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(who ? { sub: U[who], role: 'authenticated' } : { role: 'anon' })]);
    await db.query(`set local role ${who ? 'authenticated' : 'anon'}`);
    const res = await db.query(q, params);
    await db.query('commit');
    return res.rows as T[];
  } catch (e) { await db.query('rollback'); throw e; }
}
const ids = async (who: Who, kind: string) =>
  (await as<{ rid: string }>(who, `select rid from lms_records where kind = $1 and rid not in ('__shape__','__value__') order by rid`, [kind])).map(r => r.rid);
const put = (store: string, kind: string, rid: string, data: unknown) =>
  db.query(`insert into lms_records (id, store, kind, rid, data) values ($1,$2,$3,$4,$5)`, [`${store}|${kind}|${rid}`, store, kind, rid, JSON.stringify(data)]);
const write = (who: Who, store: string, kind: string, rid: string, data: unknown) =>
  as(who, `insert into lms_records (id, store, kind, rid, data) values ($1,$2,$3,$4,$5)
           on conflict (id) do update set data = excluded.data`, [`${store}|${kind}|${rid}`, store, kind, rid, JSON.stringify(data)]);
const denied = (p: Promise<unknown>) => assert.rejects(p, (e: { code?: string }) => { assert.equal(e.code, '42501'); return true; });

before(async () => {
  admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${DB}`);
  await admin.query(`create database ${DB}`);
  const url = new URL(ADMIN_URL); url.pathname = `/${DB}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  await db.query(readFileSync(join(here, '00_supabase_shim.sql'), 'utf8'));
  for (const [k, id] of Object.entries(U)) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, k === 'hr' ? 'hr@cmind.tech' : `${k}@x.eg`]);
  await db.query(sql('20261210000010_ledger.sql'));
  await db.query(sql('20261213000011_lms_records.sql'));
  const A = 'cmind-accounts-v1', S = 'cmind-schools-v1';
  await put(A, 'accounts', 'admin-hr', { id: 'admin-hr', role: 'admin', name: 'HR', email: 'hr@cmind.tech' });
  await put(A, 'accounts', 't-mona', { id: 't-mona', role: 'teacher', schoolId: 'nile', name: 'Mona', salt: 'x', passwordHash: 'secret', iterations: 1 });
  await put(A, 'accounts', 's-ali', { id: 's-ali', role: 'student', schoolId: 'nile', groupId: 'c6a', name: 'Ali', passwordHash: 'secret' });
  await put(A, 'accounts', 's-sara', { id: 's-sara', role: 'student', schoolId: 'nile', groupId: 'c6a', name: 'Sara' });
  await put(A, 'accounts', 's-omar', { id: 's-omar', role: 'student', schoolId: 'nile', groupId: 'c7b', name: 'Omar' });
  await put(A, 'accounts', 's-far', { id: 's-far', role: 'student', schoolId: 'delta', groupId: 'd1', name: 'Far' });
  await put(S, 'schools', 'nile', { id: 'nile', name: 'Nile' });
  await put(S, 'schools', 'delta', { id: 'delta', name: 'Delta' });
  await put(S, 'classes', 'c6a', { id: 'c6a', schoolId: 'nile' });
  await put(S, 'classes', 'c7b', { id: 'c7b', schoolId: 'nile' });
  await put(S, 'classes', 'd1', { id: 'd1', schoolId: 'delta' });
  await put(S, 'sessions', 'ses1', { id: 'ses1', schoolId: 'nile', classId: 'c6a', teacherId: 't-mona' });
  await put(S, 'sessions', 'ses2', { id: 'ses2', schoolId: 'delta', classId: 'd1', teacherId: '' });
  await put(S, 'classes', '__shape__', 'list');
  await put('cmind-pay-v2', 'pay', 't-mona', { perDay: 400 });
  await put('cmind-pay-v2', 'pay', 't-other', { perDay: 900 });
  await put('cmind-tasks-v1', 'tasks', 'k6', { id: 'k6', schoolId: 'nile', classId: 'c6a', teacherId: 't-mona' });
  await put('cmind-tasks-v1', 'tasks', 'k7', { id: 'k7', schoolId: 'nile', classId: 'c7b', teacherId: 't-mona' });
  await put('cmind-tasks-v1', 'done', 'k6', { 's-sara': '2026-12-01' });
  await put('cmind-gamification-v2', 'tracks', 'py', { id: 'py', name: 'Python' });
  await put('cmind-data-v1', 'messages', 'm1', { id: 'm1', groupId: 'c6a', senderId: 's-sara', message: 'hi' });
  await put('cmind-data-v1', 'messages', 'm2', { id: 'm2', groupId: 'd1', senderId: 's-far', message: 'yo' });
  await db.query(`insert into ledger_txns (id, type, amount, date, category, status, paid_date) values ('t1','in',100,'2026-12-01','grant','paid','2026-12-01')`);
  // Run the new file twice, then link the logins (the Edge Function does this in real life).
  await db.query(sql('20261230000012_lms_accounts.sql'));
  await db.query(sql('20261230000012_lms_accounts.sql'));
  await db.query(sql('20261230000013_drop_old_hashes.sql'));
  await db.query(`insert into lms_profiles (user_id, account_id) values ($1,'t-mona'), ($2,'s-ali'), ($3,'s-sara'), ($4,'s-omar')`, [U.mona, U.ali, U.sara, U.omar]);
});

after(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${DB}`);
  await admin?.end();
});

test('the built-in admin is linked, and old password hashes are gone from account rows', async () => {
  assert.deepEqual((await db.query(`select account_id from lms_profiles where user_id = $1`, [U.hr])).rows, [{ account_id: 'admin-hr' }]);
  const { rows } = await db.query(`select count(*)::int n from lms_records where kind = 'accounts' and (data ? 'passwordHash' or data ? 'salt')`);
  assert.equal(rows[0].n, 0);
});

test('whoami tells the app who signed in', async () => {
  const [mona] = await as<{ w: { account: { role: string; schoolId: string }; admin: boolean } }>('mona', 'select lms_whoami() w');
  assert.equal(mona.w.account.role, 'teacher');
  assert.equal(mona.w.account.schoolId, 'nile');
  assert.equal(mona.w.admin, false);
  const [hr] = await as<{ w: { admin: boolean; books: boolean } }>('hr', 'select lms_whoami() w');
  assert.equal(hr.w.admin, true);
});

test('admin sees everything; nobody else sees the books', async () => {
  assert.equal((await ids('hr', 'accounts')).length, 6);
  assert.equal((await as('mona', 'select * from ledger_txns')).length, 0);
  assert.equal((await as('ali', 'select * from ledger_txns')).length, 0);
});

test('a teacher sees her school only, and only her own pay', async () => {
  assert.deepEqual(await ids('mona', 'accounts'), ['s-ali', 's-omar', 's-sara', 't-mona']);
  assert.deepEqual(await ids('mona', 'schools'), ['nile']);
  assert.deepEqual(await ids('mona', 'sessions'), ['ses1']);
  assert.deepEqual(await ids('mona', 'pay'), ['t-mona']);
  assert.deepEqual(await ids('mona', 'tasks'), ['k6', 'k7']);
  assert.deepEqual(await ids('mona', 'messages'), ['m1']);
});

test('a student sees himself, his classmates and teachers, his class tasks; not other classes or schools', async () => {
  assert.deepEqual(await ids('ali', 'accounts'), ['s-ali', 's-sara', 't-mona']);
  assert.deepEqual(await ids('ali', 'tasks'), ['k6']);
  assert.deepEqual(await ids('ali', 'done'), ['k6']);
  assert.deepEqual(await ids('omar', 'done'), []);
  assert.deepEqual(await ids('ali', 'pay'), []);
  assert.deepEqual(await ids('ali', 'messages'), ['m1']);
  assert.deepEqual(await ids('ali', 'tracks'), ['py']);
  const markers = await as('ali', `select 1 from lms_records where rid = '__shape__'`);
  assert.equal(markers.length, 1);
});

test('nobody can make themselves admin, change accounts or pay, or touch another school', async () => {
  await denied(write('ali', 'cmind-accounts-v1', 'accounts', 's-ali', { id: 's-ali', role: 'admin', schoolId: 'nile' }));
  await denied(write('mona', 'cmind-pay-v2', 'pay', 't-mona', { perDay: 4000 }));
  await denied(write('ali', 'cmind-tasks-v1', 'tasks', 'k9', { id: 'k9', schoolId: 'nile', classId: 'c6a', teacherId: 's-ali' }));
  await denied(write('mona', 'cmind-tasks-v1', 'tasks', 'k8', { id: 'k8', schoolId: 'delta', classId: 'd1', teacherId: 't-mona' }));
  await denied(write('ali', 'cmind-data-v1', 'messages', 'm3', { id: 'm3', groupId: 'c6a', senderId: 's-sara', message: 'fake' }));
  await denied(write('ali', 'cmind-schools-v1', 'classes', '__shape__', 'value'));
  const del = await as('ali', `delete from lms_records where id = 'cmind-schools-v1|classes|c6a' returning id`);
  assert.equal(del.length, 0);
  await denied(as(null, 'select * from lms_records'));
});

test('teachers and students can do their own work', async () => {
  await write('mona', 'cmind-tasks-v1', 'tasks', 'k10', { id: 'k10', schoolId: 'nile', classId: 'c6a', teacherId: 't-mona' });
  await write('ali', 'cmind-tasks-v1', 'done', 'k6', { 's-sara': '2026-12-01', 's-ali': '2026-12-30' });
  await write('ali', 'cmind-data-v1', 'messages', 'm4', { id: 'm4', groupId: 'c6a', senderId: 's-ali', message: 'done!' });
  await write('ali', 'cmind-data-v1', 'submissions', 'sub1', { id: 'sub1', studentId: 's-ali', assignmentId: 'a1' });
  await write('ali', 'cmind-gamification-v2', 'events', 'e1', { id: 'e1', studentId: 's-ali', points: 5 });
  assert.deepEqual(await ids('sara', 'messages'), ['m1', 'm4']);
  assert.deepEqual(await ids('sara', 'tasks'), ['k10', 'k6']);
  assert.deepEqual(await ids('omar', 'submissions'), []);
  assert.deepEqual(await ids('mona', 'submissions'), ['sub1']);
});

test('lessons: drafts are admin-only, published lessons are for signed-in members, only admins write', async () => {
  await db.query(sql('20261230000015_lesson_content.sql'));
  await db.query(sql('20261230000015_lesson_content.sql'));
  const doc = JSON.stringify({ version: 1, slides: [] });
  const ins = `insert into lesson_content (id, lesson_id, stage, doc) values ($1, 'l1', $2, $3)`;
  await as('hr', ins, ['l1:draft', 'draft', doc]);
  await as('hr', ins, ['l1:published', 'published', doc]);
  assert.equal((await as('hr', 'select id from lesson_content')).length, 2);
  assert.deepEqual((await as<{ id: string }>('ali', 'select id from lesson_content')).map(r => r.id), ['l1:published']);
  assert.deepEqual((await as<{ id: string }>('mona', 'select id from lesson_content')).map(r => r.id), ['l1:published']);
  await denied(as('mona', ins, ['l2:draft', 'draft', doc]));
  assert.equal((await as('ali', `update lesson_content set doc = '{"slides":[]}' where id = 'l1:published' returning id`)).length, 0);
  await denied(as(null, 'select * from lesson_content'));
  await assert.rejects(as('hr', ins, ['l3:draft', 'draft', '{"slides": 1}']));
  // media: members read, only admins upload
  await as('hr', `insert into storage.objects (bucket_id, name) values ('lesson-media', 'lessons/l1/a.png')`);
  assert.equal((await as('ali', `select name from storage.objects`)).length, 1);
  await denied(as('ali', `insert into storage.objects (bucket_id, name) values ('lesson-media', 'lessons/l1/x.png')`));
});
