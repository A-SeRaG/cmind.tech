import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * CMind company ledger (finance), modelled on the CMind Finance app:
 *   txns       every income (in) or expense (out), paid or still due
 *   contracts  school contracts, split into installments (due income)
 *   visits     instructor attendance: a full or half day at a school
 *   payouts    instructor payments, split into one paid expense per school
 *   transfers  moves between the profit, asset-fund and retained-earnings balances (cash is unchanged)
 *   settings   company name, opening balance, categories, expense groups, payment methods
 */

export type TxType = 'in' | 'out';
export type TxStatus = 'paid' | 'due';
export type ExpenseGroup = 'direct' | 'operating' | 'asset';
export type Fund = 'profit' | 'asset' | 'retained';

export interface Txn {
  id: string;
  type: TxType;
  amount: number;                // EGP, positive
  date: string;                  // when it belongs (accrual): "YYYY-MM-DD"
  category: string;
  method: string;
  status: TxStatus;
  paidDate?: string;             // when cash moved; set when status is 'paid'
  contractId?: string;
  schoolId?: string;
  payoutId?: string;             // created by an instructor payout
  note: string;
  createdBy: string;
  createdAt: string;
}

export interface Contract {
  id: string;
  schoolId?: string;             // LMS school, when the school is on the platform
  school: string;                // display name (kept for schools not on the platform)
  number: string;
  value: number;
  service: string;
  start: string;
  end: string;
  contact: string;
  phone: string;
  notes: string;
  createdAt: string;
}

export interface Visit {
  id: string;
  teacherId: string;
  schoolId: string;
  date: string;
  days: 1 | 0.5;
  rate: number;                  // daily rate when logged, so later rate changes don't rewrite history
}

export interface Payout {
  id: string;
  teacherId: string;
  month: string;                 // "YYYY-MM"
  amount: number;
  perSchool: Record<string, number>;
  txnIds: string[];
  date: string;
  createdAt: string;
}

export interface FundTransfer {
  id: string;
  from: Fund;
  to: Fund;
  amount: number;
  date: string;
  note: string;
}

export interface LedgerSettings {
  companyName: string;
  opening: number;               // cash before the first transaction
  catsIn: string[];
  nonRevenue: string[];          // income that is not revenue (owner capital, loans): counts in cash, not in profit
  groups: Record<ExpenseGroup, string[]>;
  methods: string[];
}

export const DEFAULT_SETTINGS: LedgerSettings = {
  companyName: 'CMind',
  opening: 0,
  catsIn: ['school_contract', 'course_fees', 'workshop', 'grant', 'capital_injection', 'loan', 'other_income'],
  nonRevenue: ['capital_injection', 'loan'],
  groups: {
    direct: ['trainer_wages', 'transport', 'materials'],
    operating: ['internet', 'tools', 'marketing', 'accounting', 'coordination', 'rent', 'salaries', 'taxes', 'other_operating'],
    asset: ['laptops', 'devices', 'edu_equipment', 'future_tools'],
  },
  methods: ['cash', 'bank_transfer', 'instapay', 'vodafone_cash', 'cheque'],
};

const uid = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const now = () => new Date().toISOString();
const round2 = (n: number) => Math.round(n * 100) / 100;

interface LedgerState {
  settings: LedgerSettings;
  txns: Txn[];
  contracts: Contract[];
  visits: Visit[];
  payouts: Payout[];
  transfers: FundTransfer[];

  updateSettings: (patch: Partial<LedgerSettings>) => void;

  addTxn: (t: Omit<Txn, 'id' | 'createdAt'>) => Txn;
  updateTxn: (id: string, patch: Partial<Omit<Txn, 'id' | 'createdAt' | 'payoutId'>>) => void;
  /** Refuses (false) for entries created by a payout: remove the payout instead. */
  removeTxn: (id: string) => boolean;
  settle: (id: string, paidDate: string, method?: string) => void;

  addContract: (c: Omit<Contract, 'id' | 'createdAt'>) => Contract;
  updateContract: (id: string, patch: Partial<Omit<Contract, 'id' | 'createdAt'>>) => void;
  /** Deletes the contract and its unpaid installments; paid entries stay, unlinked. */
  removeContract: (id: string) => void;
  /** Split `total` into `count` monthly installments starting on `first`, as due income. */
  addInstallments: (contractId: string, total: number, count: number, first: string, createdBy: string) => number;

  addVisits: (v: Omit<Visit, 'id'>[]) => number;
  removeVisit: (id: string) => void;

  addPayout: (p: Omit<Payout, 'id' | 'txnIds' | 'createdAt'>, method: string, createdBy: string, contractFor: (schoolId: string) => string | undefined) => Payout;
  removePayout: (id: string) => void;

  addTransfer: (t: Omit<FundTransfer, 'id'>) => void;
  removeTransfer: (id: string) => void;
}

const addMonths = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const target = new Date(y, m - 1 + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
};

export const useLedgerStore = create<LedgerState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      txns: [],
      contracts: [],
      visits: [],
      payouts: [],
      transfers: [],

      updateSettings: (patch) => set(s => ({ settings: { ...s.settings, ...patch } })),

      addTxn: (data) => {
        const t: Txn = {
          ...data, amount: round2(Math.abs(data.amount)), id: uid('txn'), createdAt: now(),
          paidDate: data.status === 'paid' ? data.paidDate || data.date : undefined,
        };
        set(s => ({ txns: [...s.txns, t] }));
        return t;
      },
      updateTxn: (id, patch) => set(s => ({
        txns: s.txns.map(t => {
          if (t.id !== id) return t;
          const next = { ...t, ...patch };
          if (patch.amount !== undefined) next.amount = round2(Math.abs(patch.amount));
          if (next.status === 'due') next.paidDate = undefined;
          else if (!next.paidDate) next.paidDate = next.date;
          return next;
        }),
      })),
      removeTxn: (id) => {
        if (get().txns.find(t => t.id === id)?.payoutId) return false;
        set(s => ({ txns: s.txns.filter(t => t.id !== id) }));
        return true;
      },
      settle: (id, paidDate, method) => set(s => ({
        txns: s.txns.map(t => (t.id === id ? { ...t, status: 'paid', paidDate, method: method || t.method } : t)),
      })),

      addContract: (data) => {
        const c: Contract = { ...data, value: round2(Math.abs(data.value)), id: uid('con'), createdAt: now() };
        set(s => ({ contracts: [...s.contracts, c] }));
        return c;
      },
      updateContract: (id, patch) => set(s => ({ contracts: s.contracts.map(c => (c.id === id ? { ...c, ...patch } : c)) })),
      removeContract: (id) => set(s => ({
        contracts: s.contracts.filter(c => c.id !== id),
        txns: s.txns
          .filter(t => !(t.contractId === id && t.status === 'due'))
          .map(t => (t.contractId === id ? { ...t, contractId: undefined } : t)),
      })),
      addInstallments: (contractId, total, count, first, createdBy) => {
        const c = get().contracts.find(x => x.id === contractId);
        if (!c || count < 1 || total <= 0) return 0;
        const each = Math.floor((total / count) * 100) / 100;
        const items: Txn[] = Array.from({ length: count }, (_, i) => ({
          id: uid('txn'), type: 'in', status: 'due', category: 'school_contract', method: 'bank_transfer',
          amount: i === count - 1 ? round2(total - each * (count - 1)) : each,
          date: addMonths(first, i), contractId, schoolId: c.schoolId,
          note: `${c.school} · ${i + 1}/${count}`, createdBy, createdAt: now(),
        }));
        set(s => ({ txns: [...s.txns, ...items] }));
        return items.length;
      },

      addVisits: (list) => {
        const existing = new Set(get().visits.map(v => `${v.teacherId}|${v.schoolId}|${v.date}`));
        const fresh = list.filter(v => !existing.has(`${v.teacherId}|${v.schoolId}|${v.date}`)).map(v => ({ ...v, id: uid('vis') }));
        set(s => ({ visits: [...s.visits, ...fresh] }));
        return fresh.length;
      },
      removeVisit: (id) => set(s => ({ visits: s.visits.filter(v => v.id !== id) })),

      addPayout: (data, method, createdBy, contractFor) => {
        const id = uid('pay');
        const txns: Txn[] = Object.entries(data.perSchool).filter(([, amt]) => amt > 0).map(([schoolId, amt]) => ({
          id: uid('txn'), type: 'out', status: 'paid', category: 'trainer_wages', method, amount: round2(amt),
          date: data.date, paidDate: data.date, schoolId, contractId: contractFor(schoolId), payoutId: id,
          note: `${data.month}`, createdBy, createdAt: now(),
        }));
        const payout: Payout = { ...data, amount: round2(data.amount), id, txnIds: txns.map(t => t.id), createdAt: now() };
        set(s => ({ payouts: [...s.payouts, payout], txns: [...s.txns, ...txns] }));
        return payout;
      },
      removePayout: (id) => set(s => ({ payouts: s.payouts.filter(p => p.id !== id), txns: s.txns.filter(t => t.payoutId !== id) })),

      addTransfer: (t) => set(s => ({ transfers: [...s.transfers, { ...t, amount: round2(Math.abs(t.amount)), id: uid('fnd') }] })),
      removeTransfer: (id) => set(s => ({ transfers: s.transfers.filter(t => t.id !== id) })),
    }),
    {
      name: 'cmind-ledger-v1',
      version: 1,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<LedgerState>;
        return { ...current, ...p, settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}), groups: { ...DEFAULT_SETTINGS.groups, ...(p.settings?.groups ?? {}) } } };
      },
    }
  )
);

// ── One-time move of the earlier simple deposit/withdraw ledger (cmind-finance-v1) ──
const OLD_KEY = 'cmind-finance-v1';
const CATEGORY_MAP: Record<string, string> = {
  investment: 'capital_injection', client_payment: 'school_contract', school_fees: 'school_contract',
  grant: 'grant', other_income: 'other_income', salaries: 'salaries', rent: 'rent', equipment: 'edu_equipment',
  software: 'tools', marketing: 'marketing', transport: 'transport', taxes: 'taxes', other_expense: 'other_operating',
};
try {
  const raw = localStorage.getItem(OLD_KEY);
  if (raw) {
    const old = JSON.parse(raw)?.state?.transactions as { id: string; type: 'deposit' | 'withdraw'; amount: number; date: string; category: string; note: string; createdBy: string; createdAt: string }[] | undefined;
    if (old?.length) {
      const have = new Set(useLedgerStore.getState().txns.map(t => t.id));
      const moved: Txn[] = old.filter(o => !have.has(o.id)).map(o => ({
        id: o.id, type: o.type === 'deposit' ? 'in' : 'out', amount: o.amount, date: o.date, paidDate: o.date, status: 'paid',
        category: CATEGORY_MAP[o.category] ?? o.category, method: 'bank_transfer', note: o.note, createdBy: o.createdBy, createdAt: o.createdAt,
      }));
      useLedgerStore.setState(s => ({ txns: [...s.txns, ...moved] }));
    }
    localStorage.removeItem(OLD_KEY);
  }
} catch { /* nothing to move */ }
