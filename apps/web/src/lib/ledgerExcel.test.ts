import test from 'node:test';
import assert from 'node:assert/strict';
import type { LedgerSettings, Txn } from '../store/ledgerStore';
import { buildBooksWorkbook } from './ledgerExcel';

const settings: LedgerSettings = {
  companyName: 'CMind', opening: 10000, catsIn: ['school_contract', 'capital_injection'], nonRevenue: ['capital_injection'],
  groups: { direct: ['trainer_wages'], operating: ['internet'], asset: ['laptops'] }, methods: ['cash'],
};
const txn = (p: Partial<Txn>): Txn => ({ id: Math.random().toString(36), type: 'out', amount: 100, date: '2026-12-01', category: 'internet', method: 'cash', status: 'paid', paidDate: '2026-12-01', note: '', createdBy: 'u1', createdAt: '2026-12-01T09:00:00Z', ...p });

test('the Excel file has every sheet, typed numbers and dates, and text never becomes a formula', async () => {
  const txns = [
    txn({ type: 'in', category: 'school_contract', amount: 20000, status: 'due', paidDate: undefined, title: 'Installment 1', paidBy: 'Al Nour', date: '2026-11-01' }),
    txn({ amount: 2500, title: '=HYPERLINK("http://evil")', paidBy: 'Serag', place: 'Bank Misr', reference: 'R-77' }),
  ];
  const buf = await buildBooksWorkbook({ settings, txns, contracts: [], visits: [], payouts: [], transfers: [] }, {
    t: k => k, cat: c => c, method: m => m, school: () => '', person: id => (id === 'u1' ? 'HR' : ''), rtl: true, today: '2026-12-10',
  });
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  assert.deepEqual(wb.worksheets.map(w => w.name), ['excel.summary', 'excel.transactions', 'excel.stillDue', 'excel.contracts', 'excel.attendance', 'excel.payouts', 'excel.funds']);

  const tx = wb.getWorksheet('excel.transactions')!;
  assert.equal(tx.rowCount, 3);
  assert.equal(tx.views[0].rightToLeft, true);
  const header = (tx.getRow(1).values as unknown[]).slice(1);
  const col = (name: string) => header.indexOf(`excel.${name}`) + 1;
  const evil = tx.getRow(3);
  assert.equal(evil.getCell(col('title')).value, '=HYPERLINK("http://evil")');     // stored as text
  assert.equal(evil.getCell(col('title')).type, ExcelJS.ValueType.String);
  assert.equal(evil.getCell(col('signed')).value, -2500);
  assert.equal(evil.getCell(col('paidBy')).value, 'Serag');
  assert.equal(evil.getCell(col('place')).value, 'Bank Misr');
  assert.ok(evil.getCell(col('date')).value instanceof Date);

  const due = wb.getWorksheet('excel.stillDue')!;
  assert.equal(due.rowCount, 2);
  assert.equal(due.getRow(2).getCell(9).value, 39);                                 // 1 Nov → 10 Dec

  const summary = wb.getWorksheet('excel.summary')!;
  const cash = summary.getRow(5);                                                    // name, date, blank, opening, cash…
  assert.equal(cash.getCell(1).value, 'excel.cash');
  assert.equal(cash.getCell(2).value, 10000 - 2500);
});
