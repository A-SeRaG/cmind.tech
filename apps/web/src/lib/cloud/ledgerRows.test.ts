import test from 'node:test';
import assert from 'node:assert/strict';
import type { Txn } from '../../store/ledgerStore';
import { diffById, payoutFromRow, payoutToRow, settingsFromRow, txnFromRow, txnToRow, visitFromRow, visitToRow } from './ledgerRows';

const base: Txn = {
  id: 'txn-1', type: 'out', amount: 2500, date: '2026-12-01', category: 'internet', method: 'instapay', status: 'paid', paidDate: '2026-12-03',
  title: 'Internet - December', description: 'Office fibre line', paidBy: 'Serag', paidTo: 'WE', place: 'WE branch, Nasr City', reference: 'R-77',
  note: '', createdBy: 'admin-hr', createdAt: '2026-12-01T09:00:00.000Z', settledBy: 'admin-hr', settledAt: '2026-12-03T10:00:00.000Z',
};

test('an entry survives the trip to the database and back', () => {
  const row = txnToRow(base);
  assert.equal(row.paid_by, 'Serag');
  assert.equal(row.place, 'WE branch, Nasr City');
  // Postgres returns numerics as numbers and dates as "YYYY-MM-DD".
  assert.deepEqual(txnFromRow({ ...row, amount: 2500 }), { ...base, contractId: undefined, schoolId: undefined, schoolName: undefined, payoutId: undefined, parentId: undefined });
});

test('a due entry is stored without a payment date, so the database check holds', () => {
  const row = txnToRow({ ...base, status: 'due', paidDate: '2026-12-03' });
  assert.equal(row.paid_date, null);
});

test('older entries without the new fields are stored with empty text, not null', () => {
  const { title, description, paidBy, paidTo, place, reference, ...old } = base;
  void title; void description; void paidBy; void paidTo; void place; void reference;
  const row = txnToRow(old as Txn);
  for (const k of ['title', 'description', 'paid_by', 'paid_to', 'place', 'reference']) assert.equal(row[k], '');
});

test('attendance and instructor payments round-trip, including half days and per-school splits', () => {
  const v = { id: 'vis-1', teacherId: 't1', teacherName: 'Mona', schoolId: 's1', date: '2026-11-03', days: 0.5 as const, rate: 400 };
  assert.deepEqual(visitFromRow({ ...visitToRow(v), days: '0.5', rate: '400.00' }), v);
  const p = { id: 'pay-1', teacherId: 't1', teacherName: 'Mona', month: '2026-11', amount: 3000, perSchool: { s1: 1800, s2: 1200 }, txnIds: ['a', 'b'], date: '2026-11-30', createdAt: 'x' };
  assert.deepEqual(payoutFromRow(payoutToRow(p)), p);
});

test('settings from the database keep defaults for anything missing', () => {
  const defaults = { companyName: 'CMind', opening: 0, catsIn: ['a'], nonRevenue: [], groups: { direct: ['d'], operating: ['o'], asset: ['x'] }, methods: ['cash'] };
  const s = settingsFromRow({ id: 'main', data: { opening: 10000, groups: { direct: ['trainer_wages'] } } }, defaults)!;
  assert.equal(s.opening, 10000);
  assert.deepEqual(s.groups, { direct: ['trainer_wages'], operating: ['o'], asset: ['x'] });
  assert.equal(settingsFromRow(undefined, defaults), undefined);
});

test('only changed, added and removed items are sent', () => {
  const a = { id: 'a' }, b = { id: 'b' }, c = { id: 'c' };
  const b2 = { id: 'b' };
  const d = diffById([a, b, c], [a, b2, { id: 'e' }]);
  assert.deepEqual(d.upserts.map(x => x.id), ['b', 'e']);
  assert.deepEqual(d.deletes, ['c']);
  const same = [a];
  assert.deepEqual(diffById(same, same), { upserts: [], deletes: [] });
});
