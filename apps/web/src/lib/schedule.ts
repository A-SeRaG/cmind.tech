import type { Day, Session } from '@/store/schoolStore';

/** "08:30" → 510 minutes. */
export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};
export const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const minutesOf = (s: Pick<Session, 'start' | 'end'>) => Math.max(0, toMin(s.end) - toMin(s.start));
const overlaps = (a: Pick<Session, 'day' | 'start' | 'end'>, b: Pick<Session, 'day' | 'start' | 'end'>) =>
  a.day === b.day && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end);

export type Clash = { kind: 'teacher' | 'class' | 'room'; with: Session };

/**
 * What a session would collide with. Teacher clashes are checked across every school
 * (a CMind teacher can teach in several). Teacher and class clashes block saving; a room clash is a warning.
 */
export function findClashes(candidate: Omit<Session, 'id'> & { id?: string }, all: Session[]): Clash[] {
  const out: Clash[] = [];
  for (const s of all) {
    if (s.id === candidate.id || !overlaps(candidate, s)) continue;
    if (candidate.teacherId && s.teacherId === candidate.teacherId) out.push({ kind: 'teacher', with: s });
    else if (s.classId === candidate.classId) out.push({ kind: 'class', with: s });
    else if (candidate.room && s.schoolId === candidate.schoolId && s.room.trim().toLowerCase() === candidate.room.trim().toLowerCase()) out.push({ kind: 'room', with: s });
  }
  return out;
}

/** How many times each weekday occurs in a month (month is 0-based). */
export function weekdayCounts(year: number, month: number): Record<Day, number> {
  const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 } as Record<Day, number>;
  const days = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= days; d++) counts[new Date(year, month, d).getDay() as Day]++;
  return counts;
}

/** Sessions a teacher gives in a month, following the weekly timetable (no holidays or absences counted). */
export function sessionsInMonth(sessions: Session[], year: number, month: number) {
  const counts = weekdayCounts(year, month);
  return sessions.reduce((n, s) => n + counts[s.day], 0);
}

/** Dates in a month on which these sessions fall (a teacher's working days), counting each date once. */
export function workDaysInMonth(sessions: Pick<Session, 'day'>[], year: number, month: number) {
  const counts = weekdayCounts(year, month);
  return [...new Set(sessions.map(s => s.day))].reduce<number>((n, d) => n + counts[d], 0);
}

export const byTime = (a: Pick<Session, 'start'>, b: Pick<Session, 'start'>) => toMin(a.start) - toMin(b.start);
