import type { Contract, ExpenseGroup, FundTransfer, LedgerSettings, Payout, Txn, Visit } from '../store/ledgerStore';

/**
 * Accounting rules (agreed with the owner, from the CMind Finance app):
 * - Profit and loss uses every entry on its date (paid or due). Cash flow uses paid entries on their payment date.
 * - Income in a non-revenue category (owner capital, loans) moves cash but is not revenue.
 * - Expenses are direct costs, operating expenses or asset purchases. Asset purchases lower net profit and the asset fund.
 * - Fund transfers only split profit internally. They never change cash or the P&L. No partner distributions.
 */

const sum = (list: { amount: number }[]) => Math.round(list.reduce((n, x) => n + x.amount, 0) * 100) / 100;
export const monthOf = (iso: string) => iso.slice(0, 7);
export const yearOf = (iso: string) => iso.slice(0, 4);

export function groupOf(settings: LedgerSettings, category: string): ExpenseGroup {
  if (settings.groups.direct.includes(category)) return 'direct';
  if (settings.groups.asset.includes(category)) return 'asset';
  return 'operating'; // anything unlisted is an operating expense
}
export const isRevenue = (settings: LedgerSettings, t: Pick<Txn, 'type' | 'category'>) =>
  t.type === 'in' && !settings.nonRevenue.includes(t.category);

/** Cash in hand: opening + paid income − paid expenses (optionally up to and including a date). */
export function cashBalance(settings: LedgerSettings, txns: Txn[], upTo?: string) {
  const paid = txns.filter(t => t.status === 'paid' && (!upTo || (t.paidDate ?? t.date) <= upTo));
  return Math.round((settings.opening + sum(paid.filter(t => t.type === 'in')) - sum(paid.filter(t => t.type === 'out'))) * 100) / 100;
}
export const receivables = (txns: Txn[]) => sum(txns.filter(t => t.type === 'in' && t.status === 'due'));
export const payables = (txns: Txn[]) => sum(txns.filter(t => t.type === 'out' && t.status === 'due'));

const margin = (part: number, revenue: number) => (revenue ? Math.round((part / revenue) * 1000) / 10 : null);

/** The income statement for entries whose date matches `match` (a month "2026-11", a year "2026", or '' for all time). */
export function statement(settings: LedgerSettings, txns: Txn[], match = '') {
  const inPeriod = txns.filter(t => t.date.startsWith(match));
  const out = inPeriod.filter(t => t.type === 'out');
  const revenue = sum(inPeriod.filter(t => isRevenue(settings, t)));
  const direct = sum(out.filter(t => groupOf(settings, t.category) === 'direct'));
  const operating = sum(out.filter(t => groupOf(settings, t.category) === 'operating'));
  const asset = sum(out.filter(t => groupOf(settings, t.category) === 'asset'));
  const gross = revenue - direct;
  const operatingProfit = gross - operating;
  const net = operatingProfit - asset;
  return {
    revenue, direct, operating, asset, expenses: direct + operating + asset,
    gross, operatingProfit, net,
    grossMargin: margin(gross, revenue), operatingMargin: margin(operatingProfit, revenue), netMargin: margin(net, revenue),
  };
}

/** Months of a year, "YYYY-01" … "YYYY-12". */
export const monthsOf = (year: string) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);

/** Paid cash by payment month, with opening and closing balances. */
export function cashFlow(settings: LedgerSettings, txns: Txn[], year: string) {
  const months = monthsOf(year);
  let running = cashBalance(settings, txns, `${Number(year) - 1}-12-31`);
  return months.map(m => {
    const paid = txns.filter(t => t.status === 'paid' && monthOf(t.paidDate ?? t.date) === m);
    const moneyIn = sum(paid.filter(t => t.type === 'in'));
    const moneyOut = sum(paid.filter(t => t.type === 'out'));
    const opening = running;
    running = Math.round((running + moneyIn - moneyOut) * 100) / 100;
    return { month: m, opening, moneyIn, moneyOut, closing: running };
  });
}

/** Where a contract stands. */
export function contractStatus(c: Contract, txns: Txn[]) {
  const linked = txns.filter(t => t.contractId === c.id);
  const income = linked.filter(t => t.type === 'in');
  const collected = sum(income.filter(t => t.status === 'paid'));
  const scheduled = sum(income);
  const costs = sum(linked.filter(t => t.type === 'out'));
  return {
    collected,
    dueInstallments: sum(income.filter(t => t.status === 'due')),
    unscheduled: Math.max(0, Math.round((c.value - scheduled) * 100) / 100), // value not yet split into installments
    stillOwed: Math.max(0, Math.round((c.value - collected) * 100) / 100),
    costs,
    expectedProfit: Math.round((c.value - costs) * 100) / 100,
    overdue: income.filter(t => t.status === 'due' && t.date < new Date().toISOString().slice(0, 10)).length,
  };
}

/** What an instructor earned, was paid and is still owed in a month, and the split per school. */
export function instructorMonth(teacherId: string, month: string, visits: Visit[], payouts: Payout[]) {
  const mine = visits.filter(v => v.teacherId === teacherId && monthOf(v.date) === month);
  const perSchool: Record<string, number> = {};
  for (const v of mine) perSchool[v.schoolId] = Math.round(((perSchool[v.schoolId] ?? 0) + v.days * v.rate) * 100) / 100;
  const owed = Math.round(Object.values(perSchool).reduce((n, x) => n + x, 0) * 100) / 100;
  const paid = sum(payouts.filter(p => p.teacherId === teacherId && p.month === month));
  const days = mine.reduce((n, v) => n + v.days, 0);
  return { days, owed, paid, left: Math.round((owed - paid) * 100) / 100, perSchool };
}

/** Split a payment across schools in proportion to what each school's work earned. */
export function splitPayout(amount: number, perSchool: Record<string, number>) {
  const entries = Object.entries(perSchool).filter(([, v]) => v > 0);
  const total = entries.reduce((n, [, v]) => n + v, 0);
  if (!entries.length || total <= 0) return {};
  const out: Record<string, number> = {};
  let given = 0;
  entries.forEach(([k, v], i) => {
    const part = i === entries.length - 1 ? Math.round((amount - given) * 100) / 100 : Math.round((amount * v / total) * 100) / 100;
    out[k] = part; given += part;
  });
  return out;
}

/** The three profit balances. */
export function fundBalances(settings: LedgerSettings, txns: Txn[], transfers: FundTransfer[]) {
  const all = statement(settings, txns);
  const moved = (f: string) => sum(transfers.filter(t => t.to === f)) - sum(transfers.filter(t => t.from === f));
  return {
    profit: Math.round((all.operatingProfit + moved('profit')) * 100) / 100,
    asset: Math.round((moved('asset') - all.asset) * 100) / 100,
    retained: Math.round(moved('retained') * 100) / 100,
  };
}
