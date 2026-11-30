import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { capital, monthlySeries, monthTotals } from './finance.ts';
import type { Transaction } from '../store/financeStore.ts';

const tx = (type: Transaction['type'], amount: number, date: string): Transaction =>
  ({ id: date + amount, type, amount, date, category: 'x', note: '', createdBy: 'a', createdAt: date });

describe('finance', () => {
  const list = [tx('deposit', 100000, '2026-06-10'), tx('withdraw', 20000, '2026-10-01'), tx('deposit', 5000, '2026-11-02'), tx('withdraw', 12000, '2026-11-28')];
  it('capital is deposits minus withdrawals', () => assert.equal(capital(list), 73000));
  it('month totals', () => assert.deepEqual(monthTotals(list, '2026-11'), { moneyIn: 5000, moneyOut: 12000, net: -7000 }));
  it('series carries the opening balance from before the window', () => {
    const s = monthlySeries(list, 3, new Date(2026, 10, 30)); // Sep, Oct, Nov
    assert.deepEqual(s.map(x => x.key), ['2026-09', '2026-10', '2026-11']);
    assert.deepEqual(s.map(x => x.closing), [100000, 80000, 73000]);
  });
});
