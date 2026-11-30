import { useTranslation } from 'react-i18next';
import { useLanguageStore } from '@/store/languageStore';

export const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function useDueText() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  return (due: string) => {
    const days = Math.round((new Date(due + 'T00:00:00').getTime() - new Date(todayIso() + 'T00:00:00').getTime()) / 86400000);
    const date = new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' }).format(new Date(due + 'T00:00:00'));
    if (days < 0) return { text: t('tasks.overdue', { date }), tone: 'late' as const };
    if (days === 0) return { text: t('tasks.dueToday'), tone: 'soon' as const };
    if (days === 1) return { text: t('tasks.dueTomorrow'), tone: 'soon' as const };
    return { text: t('tasks.dueOn', { date }), tone: 'ok' as const };
  };
}

