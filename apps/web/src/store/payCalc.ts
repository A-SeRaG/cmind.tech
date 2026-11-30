export interface Pay { base: number; perSession: number; currency: 'EGP' }
export const NO_PAY: Pay = { base: 0, perSession: 0, currency: 'EGP' };

export function monthlyPay(pay: Pay | undefined, sessionCount: number) {
  const p = pay ?? NO_PAY;
  const sessionsPart = p.perSession * sessionCount;
  return { base: p.base, perSession: p.perSession, sessionCount, sessionsPart, total: p.base + sessionsPart };
}
