/**
 * Turns a store's saved data into database rows (lms_records) and back, one row per record:
 *  - a list of objects with an `id`   → one row per item (kept in order with `ord`)
 *  - a plain object (a map / settings) → one row per key
 *  - anything else                     → one row for the whole value
 * Plus a marker row per field, so an emptied list is told apart from "never saved".
 * Pure functions, unit-tested on their own.
 */
import type { Row } from './ledgerRows';

export type Slice = Record<string, unknown>;
type Shape = 'list' | 'map' | 'value';

const MARK = '__shape__';
const VALUE = '__value__';
export const MARK_RID = MARK;
export const rowId = (store: string, kind: string, rid: string) => `${store}|${kind}|${rid}`;

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isIdList = (v: unknown): v is { id: string }[] =>
  Array.isArray(v) && v.length > 0 && v.every(x => isPlain(x) && typeof x.id === 'string' && x.id !== '');
const shapeOf = (v: unknown): Shape => (isIdList(v) ? 'list' : isPlain(v) ? 'map' : 'value');

const row = (store: string, kind: string, rid: string, data: unknown, ord = 0): Row =>
  ({ id: rowId(store, kind, rid), store, kind, rid, ord, data: data === undefined ? null : data });

/** Every row for one store's saved data. */
export function sliceToRows(store: string, slice: Slice): Row[] {
  const out: Row[] = [];
  for (const [kind, v] of Object.entries(slice)) {
    if (typeof v === 'function') continue;
    const shape = shapeOf(v);
    out.push(row(store, kind, MARK, shape));
    if (shape === 'list') (v as { id: string }[]).forEach((x, i) => out.push(row(store, kind, x.id, x, i)));
    else if (shape === 'map') for (const [k, x] of Object.entries(v as Record<string, unknown>)) out.push(row(store, kind, k, x));
    else out.push(row(store, kind, VALUE, v));
  }
  return out;
}

/** Rows that changed between two versions of a store's data (by object identity), and ids that went away. */
/**
 * itemsOnly: for teachers and students, whose copy holds only the rows they may see. Then only real
 * records are sent (never list markers, whole values or a new position in their partial list).
 */
export function diffSlice(store: string, prev: Slice, next: Slice, opts: { itemsOnly?: boolean } = {}): { upserts: Row[]; deletes: string[] } {
  const upserts: Row[] = [];
  const deletes: string[] = [];
  for (const kind of new Set([...Object.keys(prev), ...Object.keys(next)])) {
    const a = prev[kind], b = next[kind];
    if (a === b || typeof b === 'function') continue;
    const sa = a === undefined ? undefined : shapeOf(a);
    const sb = shapeOf(b);
    if (opts.itemsOnly) {
      const items = (v: unknown) => (isIdList(v) ? v : []) as { id: string }[];
      const maps = (v: unknown) => (isPlain(v) ? v : {}) as Record<string, unknown>;
      if (sa === 'list' || sb === 'list' || ((sa ?? 'list') === 'value' && sb === 'value')) {
        const before = new Map(items(a).map(x => [x.id, x]));
        items(b).forEach((x, i) => { if (before.get(x.id) !== x) upserts.push(row(store, kind, x.id, x, i)); before.delete(x.id); });
        for (const id of before.keys()) deletes.push(rowId(store, kind, id));
      } else if (sa === 'map' || sb === 'map') {
        const ma = maps(a), mb = maps(b);
        for (const [k, x] of Object.entries(mb)) if (ma[k] !== x) upserts.push(row(store, kind, k, x));
        for (const k of Object.keys(ma)) if (!(k in mb)) deletes.push(rowId(store, kind, k));
      }
      continue;
    }
    if (sa !== sb) {
      // Shape changed (e.g. a list became empty): rewrite this field completely.
      if (a !== undefined) for (const r of sliceToRows(store, { [kind]: a })) deletes.push(String(r.id));
      const fresh = sliceToRows(store, { [kind]: b });
      for (const r of fresh) { const i = deletes.indexOf(String(r.id)); if (i >= 0) deletes.splice(i, 1); }
      upserts.push(...fresh);
      continue;
    }
    if (sb === 'list') {
      const before = new Map((a as { id: string }[]).map((x, i) => [x.id, { x, i }]));
      (b as { id: string }[]).forEach((x, i) => {
        const old = before.get(x.id);
        if (!old || old.x !== x || old.i !== i) upserts.push(row(store, kind, x.id, x, i));
        before.delete(x.id);
      });
      for (const id of before.keys()) deletes.push(rowId(store, kind, id));
    } else if (sb === 'map') {
      const ma = a as Record<string, unknown>, mb = b as Record<string, unknown>;
      for (const [k, x] of Object.entries(mb)) if (ma[k] !== x) upserts.push(row(store, kind, k, x));
      for (const k of Object.keys(ma)) if (!(k in mb)) deletes.push(rowId(store, kind, k));
    } else {
      upserts.push(row(store, kind, VALUE, b));
    }
  }
  return { upserts, deletes };
}

/** Rebuild each store's data from its rows. Fields with no marker row are left out (keep what the app has). */
export function rowsToSlices(rows: Row[]): Record<string, Slice> {
  const byStore: Record<string, Record<string, Row[]>> = {};
  for (const r of rows) ((byStore[String(r.store)] ??= {})[String(r.kind)] ??= []).push(r);
  const out: Record<string, Slice> = {};
  for (const [store, kinds] of Object.entries(byStore)) {
    const slice: Slice = {};
    for (const [kind, list] of Object.entries(kinds)) {
      const shape = list.find(r => r.rid === MARK)?.data as Shape | undefined;
      if (!shape) continue;
      // Only rows that belong to this shape: a stray "whole value" row next to a list (or the other
      // way round) is ignored, so it can never show up as a broken extra item.
      const items = list.filter(r => r.rid !== MARK && r.rid !== VALUE);
      if (shape === 'list') {
        slice[kind] = items
          .filter(r => isPlain(r.data) && (r.data as { id?: unknown }).id === r.rid)
          .sort((p, q) => Number(p.ord) - Number(q.ord)).map(r => r.data);
      } else if (shape === 'map') slice[kind] = Object.fromEntries(items.map(r => [String(r.rid), r.data]));
      else slice[kind] = list.find(r => r.rid === VALUE)?.data ?? null;
    }
    out[store] = slice;
  }
  return out;
}
