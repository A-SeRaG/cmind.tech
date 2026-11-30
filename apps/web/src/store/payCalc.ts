/** Teacher pay: a rate per working day. A working day is any date the teacher has at least one session. */
export interface Pay { perDay: number; currency: 'EGP' }
export const NO_PAY: Pay = { perDay: 0, currency: 'EGP' };

export function monthlyPay(pay: Pay | undefined, workDays: number) {
  const perDay = pay?.perDay ?? 0;
  return { perDay, workDays, total: perDay * workDays };
}
