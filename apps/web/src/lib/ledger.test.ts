import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cashBalance, receivables, payables, statement, cashFlow, contractStatus, instructorMonth, splitPayout, fundBalances, groupOf } from './ledger.ts';
import type { Txn, LedgerSettings, Contract, Visit, Payout, FundTransfer } from '../store/ledgerStore.ts';

const settings: LedgerSettings = {
  companyName: 'CMind', opening: 10000,
  catsIn: ['school_contract', 'capital_injection'], nonRevenue: ['capital_injection'],
  groups: { direct: ['trainer_wages'], operating: ['rent'], asset: ['laptops'] }, methods: ['cash'],
};
let n = 0;
const tx = (o: Partial<Txn>): Txn => ({ id: `t${n++}`, type: 'in', amount: 0, date: '2026-11-01', category: 'school_contract', method: 'cash', status: 'paid', paidDate: o.status === 'due' ? undefined : (o.paidDate ?? o.date ?? '2026-11-01'), note: '', createdBy: 'a', createdAt: '', ...o });

const txns = [
  tx({ amount: 50000, date: '2026-11-05' }),                                   // revenue, paid
  tx({ amount: 20000, date: '2026-12-05', status: 'due', contractId: 'c1' }),  // revenue, due (Dec)
  tx({ amount: 100000, date: '2026-10-01', category: 'capital_injection' }),   // not revenue
  tx({ type: 'out', amount: 12000, date: '2026-11-20', category: 'trainer_wages', contractId: 'c1' }),
  tx({ type: 'out', amount: 3000, date: '2026-11-25', category: 'rent' }),
  tx({ type: 'out', amount: 15000, date: '2026-11-26', category: 'laptops' }),
  tx({ type: 'out', amount: 2000, date: '2026-11-30', category: 'rent', status: 'due' }),
  tx({ amount: 5000, date: '2026-11-10', paidDate: '2026-12-02', contractId: 'c1' }), // earned Nov, cash in Dec
];

describe('ledger', () => {
  it('groups unknown categories as operating', () => assert.equal(groupOf(settings, 'something'), 'operating'));
  it('cash = opening + paid in − paid out', () => {
    assert.equal(cashBalance(settings, txns), 10000 + 50000 + 100000 + 5000 - 12000 - 3000 - 15000);
    assert.equal(cashBalance(settings, txns, '2026-11-30'), 10000 + 50000 + 100000 - 12000 - 3000 - 15000);
  });
  it('money owed each way', () => { assert.equal(receivables(txns), 20000); assert.equal(payables(txns), 2000); });
  it('November income statement (accrual, capital excluded)', () => {
    const s = statement(settings, txns, '2026-11');
    assert.equal(s.revenue, 55000);
    assert.equal(s.direct, 12000); assert.equal(s.gross, 43000);
    assert.equal(s.operating, 5000); assert.equal(s.operatingProfit, 38000);
    assert.equal(s.asset, 15000); assert.equal(s.net, 23000);
    assert.equal(s.netMargin, 41.8);
  });
  it('cash flow uses payment dates and chains balances', () => {
    const f = cashFlow(settings, txns, '2026');
    const oct = f[9], nov = f[10], dec = f[11];
    assert.equal(f[0].opening, 10000);
    assert.equal(oct.moneyIn, 100000);
    assert.equal(nov.moneyIn, 50000); assert.equal(nov.moneyOut, 30000);
    assert.equal(dec.moneyIn, 5000); assert.equal(dec.opening, nov.closing);
    assert.equal(dec.closing, cashBalance(settings, txns));
  });
  it('contract status', () => {
    const c: Contract = { id: 'c1', school: 'Nile', number: '1', value: 30000, service: '', start: '', end: '', contact: '', phone: '', notes: '', createdAt: '' };
    const s = contractStatus(c, txns);
    assert.equal(s.collected, 5000); assert.equal(s.dueInstallments, 20000); assert.equal(s.unscheduled, 5000);
    assert.equal(s.stillOwed, 25000); assert.equal(s.costs, 12000); assert.equal(s.expectedProfit, 18000);
  });
  it('instructor month: full and half days, paid and left', () => {
    const v: Visit[] = [
      { id: '1', teacherId: 'm', schoolId: 'A', date: '2026-11-01', days: 1, rate: 400 },
      { id: '2', teacherId: 'm', schoolId: 'A', date: '2026-11-02', days: 0.5, rate: 400 },
      { id: '3', teacherId: 'm', schoolId: 'B', date: '2026-11-03', days: 1, rate: 500 },
      { id: '4', teacherId: 'm', schoolId: 'B', date: '2026-12-01', days: 1, rate: 500 },
    ];
    const p: Payout[] = [{ id: 'p', teacherId: 'm', month: '2026-11', amount: 600, perSchool: {}, txnIds: [], date: '', createdAt: '' }];
    const r = instructorMonth('m', '2026-11', v, p);
    assert.equal(r.days, 2.5); assert.equal(r.owed, 1100); assert.equal(r.paid, 600); assert.equal(r.left, 500);
    assert.deepEqual(r.perSchool, { A: 600, B: 500 });
  });
  it('splits a payout across schools and keeps every piastre', () => {
    const s = splitPayout(1000, { A: 600, B: 500, C: 0 });
    assert.equal(Object.keys(s).length, 2);
    assert.equal(s.A + s.B, 1000);
    assert.equal(s.A, 545.45);
  });
  it('funds: transfers split profit and never touch cash', () => {
    const t: FundTransfer[] = [
      { id: '1', from: 'profit', to: 'asset', amount: 20000, date: '', note: '' },
      { id: '2', from: 'profit', to: 'retained', amount: 10000, date: '', note: '' },
    ];
    const f = fundBalances(settings, txns, t);
    const s = statement(settings, txns);
    assert.equal(f.profit, s.operatingProfit - 30000);
    assert.equal(f.asset, 20000 - 15000);
    assert.equal(f.retained, 10000);
  });
});
