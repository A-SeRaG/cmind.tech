import type { Contract, FundTransfer, LedgerSettings, Payout, Txn, Visit } from '../../store/ledgerStore';

/**
 * The books in the app (camelCase objects) ↔ rows in the ledger_* tables (snake_case columns).
 * Pure functions, so the mapping is unit-tested on its own.
 */

export type Row = Record<string, unknown>;
export type Collection = 'txns' | 'contracts' | 'visits' | 'payouts' | 'transfers';
export type Table = 'ledger_txns' | 'ledger_contracts' | 'ledger_visits' | 'ledger_payouts' | 'ledger_transfers' | 'ledger_settings' | 'lms_records';

export const TABLE_OF: Record<Collection, Table> = {
  txns: 'ledger_txns', contracts: 'ledger_contracts', visits: 'ledger_visits', payouts: 'ledger_payouts', transfers: 'ledger_transfers',
};
export const COLLECTIONS = Object.keys(TABLE_OF) as Collection[];
/** Write order: things others point at first. Deletes go in reverse. */
export const TABLE_ORDER: Table[] = ['lms_records', 'ledger_settings', 'ledger_contracts', 'ledger_payouts', 'ledger_txns', 'ledger_visits', 'ledger_transfers'];

const s = (v: unknown) => (v == null ? '' : String(v));
const opt = (v: unknown) => (v == null || v === '' ? undefined : String(v));
const n = (v: unknown) => Number(v ?? 0);
const date = (v: unknown) => (v == null || v === '' ? null : String(v).slice(0, 10));

export function txnToRow(t: Txn): Row {
  return {
    id: t.id, type: t.type, amount: t.amount, date: t.date, title: t.title ?? '', description: t.description ?? '',
    category: t.category, method: t.method ?? '', status: t.status, paid_date: t.status === 'paid' ? date(t.paidDate ?? t.date) : null,
    paid_by: t.paidBy ?? '', paid_to: t.paidTo ?? '', place: t.place ?? '', reference: t.reference ?? '',
    contract_id: t.contractId ?? null, school_id: t.schoolId ?? null, school_name: t.schoolName ?? '',
    payout_id: t.payoutId ?? null, parent_id: t.parentId ?? null, note: t.note ?? '',
    created_by: t.createdBy ?? '', created_at: t.createdAt, settled_by: t.settledBy ?? null, settled_at: t.settledAt ?? null,
  };
}
export function txnFromRow(r: Row): Txn {
  return {
    id: s(r.id), type: r.type === 'out' ? 'out' : 'in', amount: n(r.amount), date: s(date(r.date)), category: s(r.category),
    method: s(r.method), status: r.status === 'paid' ? 'paid' : 'due', paidDate: opt(date(r.paid_date)),
    title: opt(r.title), description: opt(r.description), paidBy: opt(r.paid_by), paidTo: opt(r.paid_to), place: opt(r.place),
    reference: opt(r.reference), contractId: opt(r.contract_id), schoolId: opt(r.school_id), schoolName: opt(r.school_name),
    payoutId: opt(r.payout_id), parentId: opt(r.parent_id), note: s(r.note), createdBy: s(r.created_by),
    createdAt: s(r.created_at), settledBy: opt(r.settled_by), settledAt: opt(r.settled_at),
  };
}

export function contractToRow(c: Contract): Row {
  return {
    id: c.id, school_id: c.schoolId || null, school: c.school, number: c.number ?? '', value: c.value, service: c.service ?? '',
    start_date: date(c.start), end_date: date(c.end), contact: c.contact ?? '', phone: c.phone ?? '', notes: c.notes ?? '', created_at: c.createdAt,
  };
}
export function contractFromRow(r: Row): Contract {
  return {
    id: s(r.id), schoolId: opt(r.school_id), school: s(r.school), number: s(r.number), value: n(r.value), service: s(r.service),
    start: s(date(r.start_date)), end: s(date(r.end_date)), contact: s(r.contact), phone: s(r.phone), notes: s(r.notes), createdAt: s(r.created_at),
  };
}

export function visitToRow(v: Visit): Row {
  return { id: v.id, teacher_id: v.teacherId, teacher_name: v.teacherName ?? '', school_id: v.schoolId, date: v.date, days: v.days, rate: v.rate };
}
export function visitFromRow(r: Row): Visit {
  return { id: s(r.id), teacherId: s(r.teacher_id), teacherName: opt(r.teacher_name), schoolId: s(r.school_id), date: s(date(r.date)), days: n(r.days) === 0.5 ? 0.5 : 1, rate: n(r.rate) };
}

export function payoutToRow(p: Payout): Row {
  return {
    id: p.id, teacher_id: p.teacherId, teacher_name: p.teacherName ?? '', month: p.month, amount: p.amount,
    per_school: p.perSchool, txn_ids: p.txnIds, date: p.date, created_at: p.createdAt,
  };
}
export function payoutFromRow(r: Row): Payout {
  const per = (r.per_school ?? {}) as Record<string, unknown>;
  return {
    id: s(r.id), teacherId: s(r.teacher_id), teacherName: opt(r.teacher_name), month: s(r.month), amount: n(r.amount),
    perSchool: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, Number(v)])),
    txnIds: Array.isArray(r.txn_ids) ? r.txn_ids.map(String) : [], date: s(date(r.date)), createdAt: s(r.created_at),
  };
}

export function transferToRow(t: FundTransfer): Row {
  return { id: t.id, from_fund: t.from, to_fund: t.to, amount: t.amount, date: t.date, note: t.note ?? '' };
}
export function transferFromRow(r: Row): FundTransfer {
  return { id: s(r.id), from: r.from_fund as FundTransfer['from'], to: r.to_fund as FundTransfer['to'], amount: n(r.amount), date: s(date(r.date)), note: s(r.note) };
}

export function settingsToRow(x: LedgerSettings): Row {
  return { id: 'main', data: x };
}
export function settingsFromRow(r: Row | undefined, defaults: LedgerSettings): LedgerSettings | undefined {
  if (!r?.data || typeof r.data !== 'object') return undefined;
  const d = r.data as Partial<LedgerSettings>;
  return { ...defaults, ...d, groups: { ...defaults.groups, ...(d.groups ?? {}) } };
}

type AnyItem = Txn | Contract | Visit | Payout | FundTransfer;
export const TO_ROW: Record<Collection, (x: AnyItem) => Row> = {
  txns: x => txnToRow(x as Txn), contracts: x => contractToRow(x as Contract), visits: x => visitToRow(x as Visit),
  payouts: x => payoutToRow(x as Payout), transfers: x => transferToRow(x as FundTransfer),
};
export const FROM_ROW: Record<Collection, (r: Row) => AnyItem> = {
  txns: txnFromRow, contracts: contractFromRow, visits: visitFromRow, payouts: payoutFromRow, transfers: transferFromRow,
};

/** What changed between two versions of a list (by object identity, as the store replaces changed items). */
export function diffById<T extends { id: string }>(prev: T[], next: T[]): { upserts: T[]; deletes: string[] } {
  if (prev === next) return { upserts: [], deletes: [] };
  const before = new Map(prev.map(x => [x.id, x]));
  const upserts = next.filter(x => before.get(x.id) !== x);
  const nextIds = new Set(next.map(x => x.id));
  const deletes = prev.filter(x => !nextIds.has(x.id)).map(x => x.id);
  return { upserts, deletes };
}
