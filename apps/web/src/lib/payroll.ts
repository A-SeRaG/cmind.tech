import { useAccountStore } from '@/store/accountStore';
import { usePayStore, monthlyPay } from '@/store/payStore';
import { useSchoolStore } from '@/store/schoolStore';
import { workDaysInMonth } from '@/lib/schedule';

/** What every teacher with a daily rate earns in a month, from the timetable. */
export function usePayroll(year: number, month: number) {
  const accounts = useAccountStore(s => s.accounts);
  const pay = usePayStore(s => s.pay);
  const sessions = useSchoolStore(s => s.sessions);
  const rows = accounts
    .filter(a => a.role === 'teacher' && pay[a.id]?.perDay)
    .map(a => ({ teacher: a, ...monthlyPay(pay[a.id], workDaysInMonth(sessions.filter(s => s.teacherId === a.id), year, month)) }));
  return { rows, total: rows.reduce((n, r) => n + r.total, 0) };
}
