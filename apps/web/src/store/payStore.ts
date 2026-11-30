import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Teacher pay. Set by CMind admins only; a teacher sees their own.
 * Monthly pay = base + (sessions in the month × rate per session).
 */
import type { Pay } from './payCalc';
export type { Pay } from './payCalc';
export { NO_PAY } from './payCalc';

interface PayState {
  pay: Record<string, Pay>;      // by teacher account id
  setPay: (teacherId: string, pay: Pay) => void;
  removePay: (teacherId: string) => void;
}

export const usePayStore = create<PayState>()(
  persist(
    (set) => ({
      pay: {},
      setPay: (teacherId, pay) => set(s => ({ pay: { ...s.pay, [teacherId]: pay } })),
      removePay: (teacherId) => set(s => { const next = { ...s.pay }; delete next[teacherId]; return { pay: next }; }),
    }),
    { name: 'cmind-pay-v1' }
  )
);

export { monthlyPay } from './payCalc';
