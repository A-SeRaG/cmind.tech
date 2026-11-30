import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** One money movement. Capital is never stored: it is always the sum of these. */
export interface Transaction {
  id: string;
  type: 'deposit' | 'withdraw';
  amount: number;                // EGP, always positive
  date: string;                  // "YYYY-MM-DD"
  category: string;
  note: string;
  createdBy: string;             // account id
  createdAt: string;
}

export const DEPOSIT_CATEGORIES = ['investment', 'client_payment', 'school_fees', 'grant', 'other_income'] as const;
export const WITHDRAW_CATEGORIES = ['salaries', 'rent', 'equipment', 'software', 'marketing', 'transport', 'taxes', 'other_expense'] as const;

interface FinanceState {
  transactions: Transaction[];
  addTransaction: (t: Omit<Transaction, 'id' | 'createdAt'>) => Transaction;
  removeTransaction: (id: string) => void;
}

const uid = () => `trx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export const useFinanceStore = create<FinanceState>()(
  persist(
    (set) => ({
      transactions: [],
      addTransaction: (data) => {
        const t: Transaction = { ...data, amount: Math.round(Math.abs(data.amount) * 100) / 100, id: uid(), createdAt: new Date().toISOString() };
        set(s => ({ transactions: [...s.transactions, t] }));
        return t;
      },
      removeTransaction: (id) => set(s => ({ transactions: s.transactions.filter(t => t.id !== id) })),
    }),
    { name: 'cmind-finance-v1' }
  )
);
