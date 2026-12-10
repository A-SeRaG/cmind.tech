import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguageStore } from '@/store/languageStore';
import { useSchoolStore } from '@/store/schoolStore';
import { useLedgerStore } from '@/store/ledgerStore';

/** Built-in categories and methods are translated; ones you add show exactly as typed. */
export function useLedgerText() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const schools = useSchoolStore(s => s.schools);
  const contracts = useLedgerStore(s => s.contracts);
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  return {
    cat: useCallback((c: string) => t(`ledger.cat.${c}`, { defaultValue: c }), [t]),
    method: useCallback((m: string) => t(`ledger.method.${m}`, { defaultValue: m }), [t]),
    school: useCallback((id?: string) => (id ? schools.find(s => s.id === id)?.name ?? contracts.find(c => c.schoolId === id)?.school ?? '-' : '-'), [schools, contracts]),
    month: useCallback((key: string, long = true) => new Intl.DateTimeFormat(locale, { month: long ? 'long' : 'short', year: long ? 'numeric' : undefined })
      .format(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1)), [locale]),
    stamp: useCallback((iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)), [locale]),
    date: useCallback((iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso + 'T00:00:00')), [locale]),
  };
}

export const thisMonth = () => new Date().toISOString().slice(0, 7);
