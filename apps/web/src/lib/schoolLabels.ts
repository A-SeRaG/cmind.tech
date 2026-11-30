import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { Grade } from '@/store/schoolStore';

/** "Grade 5" / "الصف 5", "KG 1" / "روضة 1". */
export function useGradeLabel() {
  const { t } = useTranslation();
  return useCallback((g: Grade) => (g.startsWith('KG') ? t('school.kg', { n: g.slice(2) }) : t('school.grade', { n: g })), [t]);
}

export const sortByGrade = <T extends { grade: string; section: string }>(list: T[]) =>
  [...list].sort((a, b) => {
    const rank = (g: string) => (g.startsWith('KG') ? Number(g.slice(2)) - 10 : Number(g));
    return rank(a.grade) - rank(b.grade) || a.section.localeCompare(b.section);
  });
