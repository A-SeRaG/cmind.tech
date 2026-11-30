import type { Transaction } from '../store/financeStore';

export const signed = (t: Pick<Transaction, 'type' | 'amount'>) => (t.type === 'deposit' ? t.amount : -t.amount);
export const capital = (list: Pick<Transaction, 'type' | 'amount'>[]) => list.reduce((n, t) => n + signed(t), 0);
export const monthKey = (iso: string) => iso.slice(0, 7); // "2026-11"

/** Month-by-month money in, money out and capital at the end of each month, for the last `months` months. */
export function monthlySeries(list: Transaction[], months = 12, now = new Date()) {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  let running = capital(list.filter(t => monthKey(t.date) < keys[0])); // opening balance before the window
  return keys.map(key => {
    const inMonth = list.filter(t => monthKey(t.date) === key);
    const moneyIn = inMonth.filter(t => t.type === 'deposit').reduce((n, t) => n + t.amount, 0);
    const moneyOut = inMonth.filter(t => t.type === 'withdraw').reduce((n, t) => n + t.amount, 0);
    running += moneyIn - moneyOut;
    return { key, moneyIn, moneyOut, closing: running };
  });
}

/** Money in and out for one month. */
export function monthTotals(list: Transaction[], key: string) {
  const inMonth = list.filter(t => monthKey(t.date) === key);
  const moneyIn = inMonth.filter(t => t.type === 'deposit').reduce((n, t) => n + t.amount, 0);
  const moneyOut = inMonth.filter(t => t.type === 'withdraw').reduce((n, t) => n + t.amount, 0);
  return { moneyIn, moneyOut, net: moneyIn - moneyOut };
}
