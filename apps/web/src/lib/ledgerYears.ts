import type { Txn } from '../store/ledgerStore';
/** Years that have entries, plus this year, newest first. */
export const ledgerYears = (txns: Pick<Txn, 'date'>[]) =>
  [...new Set([String(new Date().getFullYear()), ...txns.map(t => t.date.slice(0, 4))])].sort().reverse();
