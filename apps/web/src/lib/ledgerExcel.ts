import type { Contract, FundTransfer, LedgerSettings, Payout, Txn, Visit } from '../store/ledgerStore';
import { cashBalance, contractStatus, groupOf, payables, receivables, statement } from './ledger';
import { ledgerYears } from './ledgerYears';

/**
 * The whole set of books as one Excel workbook (opens in Excel, Google Sheets and Numbers):
 * Summary · Transactions · Still due · Contracts · Attendance · Instructor payments · Fund transfers.
 * Values are written as typed cells (numbers as numbers, dates as dates), never as formulas,
 * so text someone typed can't run as a formula.
 */

export interface Books { settings: LedgerSettings; txns: Txn[]; contracts: Contract[]; visits: Visit[]; payouts: Payout[]; transfers: FundTransfer[] }
export interface ExcelText {
  t: (key: string, vars?: Record<string, unknown>) => string;
  cat: (c: string) => string;
  method: (m: string) => string;
  school: (id?: string) => string;
  person: (id?: string) => string;
  rtl: boolean;
  today: string;                         // "YYYY-MM-DD"
}

type Cell = string | number | Date | null;
const MONEY = '#,##0.00';
const asDate = (iso?: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`) : null);
const asStamp = (iso?: string | null) => (iso ? new Date(iso) : null);

export async function buildBooksWorkbook(b: Books, x: ExcelText): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CMind LMS';
  wb.created = new Date();
  const { t } = x;
  const tx = (k: string) => t(`excel.${k}`);

  const sheet = (name: string, cols: { key: string; width?: number; money?: boolean; date?: boolean; stamp?: boolean }[], rows: Cell[][]) => {
    const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1, rightToLeft: x.rtl }] });
    ws.columns = cols.map(c => ({ header: tx(c.key), key: c.key, width: c.width ?? 16 }));
    rows.forEach(r => ws.addRow(r));
    cols.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      if (c.money) col.numFmt = MONEY;
      if (c.date) col.numFmt = 'yyyy-mm-dd';
      if (c.stamp) col.numFmt = 'yyyy-mm-dd hh:mm';
    });
    const head = ws.getRow(1);
    head.font = { bold: true };
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4F5' } };
    if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
    return ws;
  };

  const byId = new Map(b.txns.map(v => [v.id, v]));
  const contractName = (id?: string) => {
    const c = id ? b.contracts.find(k => k.id === id) : undefined;
    return c ? `${c.school}${c.number ? ` · ${c.number}` : ''}` : '';
  };
  const school = (v: { schoolId?: string; schoolName?: string }) => v.schoolName || (v.schoolId ? x.school(v.schoolId) : '');
  const title = (v: Txn) => v.title || x.cat(v.category);
  const sorted = [...b.txns].sort((p, q) => p.date.localeCompare(q.date) || p.createdAt.localeCompare(q.createdAt));

  // Summary
  const summary = wb.addWorksheet(tx('summary'), { views: [{ rightToLeft: x.rtl }] });
  summary.columns = [{ width: 34 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 14 }];
  summary.addRow([b.settings.companyName]).font = { bold: true, size: 14 };
  summary.addRow([tx('exportedAt'), new Date()]).getCell(2).numFmt = 'yyyy-mm-dd hh:mm';
  summary.addRow([]);
  const kpis: [string, number][] = [
    [tx('openingBalance'), b.settings.opening],
    [tx('cash'), cashBalance(b.settings, b.txns)],
    [tx('owedToUs'), receivables(b.txns)],
    [tx('weOwe'), payables(b.txns)],
  ];
  kpis.forEach(([k, v]) => { const r = summary.addRow([k, v]); r.getCell(2).numFmt = MONEY; r.getCell(1).font = { bold: true }; });
  summary.addRow([]);
  const yh = summary.addRow([tx('year'), tx('revenue'), tx('direct'), tx('operating'), tx('asset'), tx('expenses'), tx('net'), tx('netMargin')]);
  yh.font = { bold: true };
  for (const y of ledgerYears(b.txns).filter(y => b.txns.some(v => v.date.startsWith(y)))) {
    const s = statement(b.settings, b.txns, y);
    const r = summary.addRow([y, s.revenue, s.direct, s.operating, s.asset, s.expenses, s.net, s.netMargin === null ? '' : s.netMargin / 100]);
    for (let i = 2; i <= 7; i++) r.getCell(i).numFmt = MONEY;
    r.getCell(8).numFmt = '0.0%';
  }

  // Transactions
  const txnCols = [
    { key: 'id', width: 22 }, { key: 'date', date: true, width: 12 }, { key: 'type', width: 10 }, { key: 'title', width: 28 },
    { key: 'description', width: 32 }, { key: 'category', width: 18 }, { key: 'group', width: 14 }, { key: 'amount', money: true },
    { key: 'signed', money: true }, { key: 'status', width: 12 }, { key: 'paidDate', date: true, width: 12 }, { key: 'method', width: 14 },
    { key: 'paidBy', width: 20 }, { key: 'paidTo', width: 20 }, { key: 'place', width: 20 }, { key: 'reference', width: 16 },
    { key: 'contract', width: 22 }, { key: 'school', width: 20 }, { key: 'partOf', width: 24 }, { key: 'note', width: 28 },
    { key: 'recordedBy', width: 18 }, { key: 'recordedAt', stamp: true, width: 17 }, { key: 'paymentBy', width: 18 }, { key: 'paymentAt', stamp: true, width: 17 },
  ];
  const txnRow = (v: Txn): Cell[] => [
    v.id, asDate(v.date), t(`ledger.${v.type}`), title(v), v.description ?? '', x.cat(v.category),
    v.type === 'out' ? t(`ledger.group.${groupOf(b.settings, v.category)}`) : '', v.amount, v.type === 'in' ? v.amount : -v.amount,
    v.status === 'paid' ? t('ledger.paid') : t('ledger.due'), asDate(v.status === 'paid' ? v.paidDate : null), x.method(v.method),
    v.paidBy ?? '', v.paidTo ?? '', v.place ?? '', v.reference ?? '', contractName(v.contractId), school(v),
    v.parentId ? (byId.get(v.parentId) ? title(byId.get(v.parentId)!) : v.parentId) : '', v.note ?? '',
    x.person(v.createdBy), asStamp(v.createdAt), v.settledBy ? x.person(v.settledBy) : '', asStamp(v.settledAt),
  ];
  sheet(tx('transactions'), txnCols, sorted.map(txnRow));

  // Still due (to collect and to pay)
  sheet(tx('stillDue'), [
    { key: 'date', date: true, width: 12 }, { key: 'type', width: 10 }, { key: 'title', width: 28 }, { key: 'amount', money: true },
    { key: 'paidBy', width: 20 }, { key: 'paidTo', width: 20 }, { key: 'contract', width: 22 }, { key: 'overdue', width: 12 }, { key: 'daysLate', width: 10 },
  ], sorted.filter(v => v.status === 'due').map(v => {
    const late = v.date < x.today ? Math.round((Date.parse(x.today) - Date.parse(v.date)) / 86_400_000) : 0;
    return [asDate(v.date), t(`ledger.${v.type}`), title(v), v.amount, v.paidBy ?? '', v.paidTo ?? '', contractName(v.contractId), late ? tx('yes') : '', late || ''];
  }));

  // Contracts
  sheet(tx('contracts'), [
    { key: 'school', width: 24 }, { key: 'number', width: 12 }, { key: 'value', money: true }, { key: 'collected', money: true },
    { key: 'stillOwed', money: true }, { key: 'costs', money: true }, { key: 'expectedProfit', money: true }, { key: 'service', width: 22 },
    { key: 'start', date: true, width: 12 }, { key: 'end', date: true, width: 12 }, { key: 'contact', width: 18 }, { key: 'phone', width: 16 }, { key: 'notes', width: 28 },
  ], b.contracts.map(c => {
    const s = contractStatus(c, b.txns);
    return [c.school, c.number, c.value, s.collected, s.stillOwed, s.costs, s.expectedProfit, c.service, asDate(c.start), asDate(c.end), c.contact, c.phone, c.notes];
  }));

  // Attendance
  sheet(tx('attendance'), [
    { key: 'date', date: true, width: 12 }, { key: 'instructor', width: 22 }, { key: 'school', width: 22 }, { key: 'days', width: 8 },
    { key: 'rate', money: true }, { key: 'amount', money: true },
  ], [...b.visits].sort((p, q) => p.date.localeCompare(q.date)).map(v => [
    asDate(v.date), v.teacherName || x.person(v.teacherId), x.school(v.schoolId), v.days, v.rate, v.days * v.rate,
  ]));

  // Instructor payments
  sheet(tx('payouts'), [
    { key: 'date', date: true, width: 12 }, { key: 'month', width: 10 }, { key: 'instructor', width: 22 }, { key: 'amount', money: true }, { key: 'perSchool', width: 40 },
  ], [...b.payouts].sort((p, q) => p.date.localeCompare(q.date)).map(p => [
    asDate(p.date), p.month, p.teacherName || x.person(p.teacherId), p.amount,
    Object.entries(p.perSchool).map(([k, v]) => `${x.school(k)}: ${v}`).join('; '),
  ]));

  // Fund transfers
  sheet(tx('funds'), [
    { key: 'date', date: true, width: 12 }, { key: 'from', width: 18 }, { key: 'to', width: 18 }, { key: 'amount', money: true }, { key: 'note', width: 30 },
  ], [...b.transfers].sort((p, q) => p.date.localeCompare(q.date)).map(f => [
    asDate(f.date), t(`ledger.fund.${f.from}`), t(`ledger.fund.${f.to}`), f.amount, f.note,
  ]));

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
