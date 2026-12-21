import test from 'node:test';
import assert from 'node:assert/strict';
import { diffSlice, rowsToSlices, sliceToRows } from './stateRows';

const S = 'cmind-schools-v1';
const a = { id: 'a', name: 'Al Nour' }, b = { id: 'b', name: 'Mid-Cairo' };
const slice = { schools: [a, b], pay: { t1: { perDay: 400 } }, sessions: [] as unknown[], note: 'x' };

test('a store goes to rows and comes back the same, empty lists included', () => {
  const rows = sliceToRows(S, slice);
  assert.ok(rows.some(r => r.id === `${S}|schools|a`));
  assert.deepEqual(rowsToSlices(rows)[S], slice);
});

test('only changed records are sent; removed ones are deleted', () => {
  const b2 = { ...b, name: 'MCIS' };
  const d = diffSlice(S, slice, { ...slice, schools: [a, b2], pay: { t1: slice.pay.t1, t2: { perDay: 300 } } });
  assert.deepEqual(d.upserts.map(r => r.id), [`${S}|schools|b`, `${S}|pay|t2`]);
  assert.deepEqual(d.deletes, []);
  const e = diffSlice(S, slice, { ...slice, schools: [b], pay: {} });
  assert.ok(e.deletes.includes(`${S}|schools|a`) && e.deletes.includes(`${S}|pay|t1`));
  assert.deepEqual(e.upserts.map(r => [r.id, r.ord]), [[`${S}|schools|b`, 0]]);   // moved to first place
});

test('emptying a list and filling it again round-trips through the database', () => {
  const rows = new Map(sliceToRows(S, slice).map(r => [r.id, r]));
  const apply = (prev: typeof slice, next: typeof slice) => {
    const d = diffSlice(S, prev, next);
    d.deletes.forEach(id => rows.delete(id));
    d.upserts.forEach(r => rows.set(r.id, r));
  };
  const emptied = { ...slice, schools: [] };
  apply(slice, emptied);
  assert.deepEqual(rowsToSlices([...rows.values()])[S].schools, []);
  const refilled = { ...emptied, schools: [b] };
  apply(emptied, refilled);
  assert.deepEqual(rowsToSlices([...rows.values()])[S], refilled);
});

test('fields the database has never seen are left alone', () => {
  assert.deepEqual(rowsToSlices([{ id: `${S}|schools|a`, store: S, kind: 'schools', rid: 'a', ord: 0, data: a }]), { [S]: {} });
});

test('a stray whole-value row next to a list is ignored, not shown as a broken item', () => {
  const rows = sliceToRows(S, { classes: [a, b] });
  rows.push({ id: `${S}|classes|__value__`, store: S, kind: 'classes', rid: '__value__', ord: 0, data: [] });
  assert.deepEqual(rowsToSlices(rows)[S].classes, [a, b]);
});
