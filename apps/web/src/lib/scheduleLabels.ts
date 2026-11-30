import { useCallback } from 'react';
import { useLanguageStore } from '@/store/languageStore';
import { useSchoolStore, type Day, type Session } from '@/store/schoolStore';
import { useAccountStore } from '@/store/accountStore';
import { useGradeLabel } from '@/lib/schoolLabels';

// 29 Nov 2026 is a Sunday, so base + day gives that weekday.
const dayDate = (d: Day) => new Date(2026, 10, 29 + d);

export function useDayName() {
  const { language } = useLanguageStore();
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  return useCallback((d: Day, style: 'long' | 'short' = 'long') =>
    new Intl.DateTimeFormat(locale, { weekday: style }).format(dayDate(d)), [locale]);
}

export function useMoney() {
  const { language } = useLanguageStore();
  return useCallback((n: number, currency = 'EGP') =>
    new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-EG', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n), [language]);
}

/** Names shown on a session card. */
export function useSessionText() {
  const { language } = useLanguageStore();
  const gradeLabel = useGradeLabel();
  const { classes, subjects, schools } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  return useCallback((s: Session) => {
    const c = classes.find(x => x.id === s.classId);
    const sub = subjects.find(x => x.id === s.subjectId);
    return {
      className: c ? `${gradeLabel(c.grade)} ${c.section}` : '-',
      subject: sub ? (language === 'ar' && sub.nameAr) || sub.name : '-',
      color: sub?.color ?? '#94a3b8',
      teacher: accounts.find(a => a.id === s.teacherId)?.name ?? '',
      school: schools.find(x => x.id === s.schoolId)?.name ?? '',
    };
  }, [classes, subjects, schools, accounts, language, gradeLabel]);
}
