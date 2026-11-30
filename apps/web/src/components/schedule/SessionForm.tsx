import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSchoolStore, schoolBell, schoolDays, type Day, type Session } from '@/store/schoolStore';
import { useAccountStore } from '@/store/accountStore';
import { useLanguageStore } from '@/store/languageStore';
import { findClashes, isTime, toMin } from '@/lib/schedule';
import { useDayName, useSessionText } from '@/lib/scheduleLabels';
import { useGradeLabel, sortByGrade } from '@/lib/schoolLabels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertTriangle } from 'lucide-react';

export type SessionDraft = Omit<Session, 'id'>;

/** Add or edit one session. Teacher and class double-bookings block saving; a shared room only warns. */
export function SessionForm({ schoolId, value, defaults, onSave, onDelete, onCancel }: {
  schoolId: string;
  value: Session | null;
  defaults: Partial<SessionDraft>;
  onSave: (v: SessionDraft) => void;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const dayName = useDayName();
  const gradeLabel = useGradeLabel();
  const text = useSessionText();
  const { schools, classes, subjects, teaching, sessions } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  const school = schools.find(s => s.id === schoolId);
  const days = schoolDays(school);
  const bell = schoolBell(school);
  const cls = sortByGrade(classes.filter(c => c.schoolId === schoolId));
  const subs = subjects.filter(s => s.schoolId === schoolId);
  const teachers = accounts.filter(a => a.schoolId === schoolId && a.role === 'teacher');

  const first = value ?? {
    schoolId, day: defaults.day ?? days[0], start: defaults.start ?? bell[0].start, end: defaults.end ?? bell[0].end,
    classId: defaults.classId ?? cls[0]?.id ?? '', subjectId: defaults.subjectId ?? '', teacherId: defaults.teacherId ?? '', room: defaults.room ?? '',
  };
  const [v, setV] = useState<SessionDraft>({ ...first, schoolId });
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof SessionDraft>(k: K, val: SessionDraft[K]) => setV(p => ({ ...p, [k]: val }));

  // Subjects planned for the chosen class come first; picking one fills in the planned teacher.
  const planned = teaching.filter(x => x.classId === v.classId);
  const plannedIds = new Set(planned.map(x => x.subjectId));
  const pickSubject = (subjectId: string) => {
    const plan = planned.find(x => x.subjectId === subjectId);
    setV(p => ({ ...p, subjectId, teacherId: !value && plan?.teacherId ? plan.teacherId : p.teacherId }));
  };
  const pickClass = (classId: string) => {
    const c = classes.find(x => x.id === classId);
    setV(p => ({ ...p, classId, room: p.room || c?.room || '' }));
  };

  const timeError = !isTime(v.start) || !isTime(v.end) ? t('sched.errTime') : toMin(v.end) <= toMin(v.start) ? t('sched.errOrder') : '';
  const clashes = useMemo(() => (timeError ? [] : findClashes({ ...v, id: value?.id }, sessions)), [v, sessions, value, timeError]);
  const blocking = clashes.filter(c => c.kind !== 'room');
  const missing = !v.classId ? t('sched.errClass') : !v.subjectId ? t('sched.errSubject') : '';
  const canSave = !timeError && !missing && blocking.length === 0;
  const subName = (id: string) => { const s = subs.find(x => x.id === id); return s ? (language === 'ar' && s.nameAr) || s.name : ''; };

  return (
    <form noValidate onSubmit={e => { e.preventDefault(); setTouched(true); if (canSave) onSave(v); }}>
      <DialogHeader>
        <DialogTitle>{value ? t('sched.editSession') : t('sched.addSession')}</DialogTitle>
        <DialogDescription>{t('sched.formText')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ss-day">{t('sched.day')}</Label>
          <NativeSelect id="ss-day" value={v.day} onChange={e => set('day', Number(e.target.value) as Day)}>
            {days.map(d => <option key={d} value={d}>{dayName(d)}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-period">{t('sched.period')}</Label>
          <NativeSelect id="ss-period" value={bell.findIndex(b => b.start === v.start && b.end === v.end)}
            onChange={e => { const b = bell[Number(e.target.value)]; if (b) setV(p => ({ ...p, start: b.start, end: b.end })); }}>
            <option value={-1}>{t('sched.customTime')}</option>
            {bell.map((b, i) => <option key={i} value={i}>{t('sched.periodN', { n: i + 1 })} ({b.start} – {b.end})</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-start">{t('sched.start')}</Label>
          <Input id="ss-start" type="time" dir="ltr" value={v.start} onChange={e => set('start', e.target.value)}
            aria-invalid={touched && !!timeError} aria-describedby={timeError ? 'ss-time-err' : undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-end">{t('sched.end')}</Label>
          <Input id="ss-end" type="time" dir="ltr" value={v.end} onChange={e => set('end', e.target.value)}
            aria-invalid={touched && !!timeError} aria-describedby={timeError ? 'ss-time-err' : undefined} />
        </div>
        {timeError && <p id="ss-time-err" role="alert" className="sm:col-span-2 -mt-2 text-sm text-red-600">{timeError}</p>}
        <div className="space-y-1.5">
          <Label htmlFor="ss-class">{t('school.class')}</Label>
          <NativeSelect id="ss-class" value={v.classId} onChange={e => pickClass(e.target.value)}>
            <option value="">{t('sched.choose')}</option>
            {cls.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} {c.section}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-subject">{t('school.subject')}</Label>
          <NativeSelect id="ss-subject" value={v.subjectId} onChange={e => pickSubject(e.target.value)}>
            <option value="">{t('sched.choose')}</option>
            {plannedIds.size > 0 && (
              <optgroup label={t('sched.inPlan')}>
                {subs.filter(s => plannedIds.has(s.id)).map(s => <option key={s.id} value={s.id}>{subName(s.id)}</option>)}
              </optgroup>
            )}
            <optgroup label={plannedIds.size ? t('sched.otherSubjects') : t('school.tabs.subjects')}>
              {subs.filter(s => !plannedIds.has(s.id)).map(s => <option key={s.id} value={s.id}>{subName(s.id)}</option>)}
            </optgroup>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-teacher">{t('roles.teacher')}</Label>
          <NativeSelect id="ss-teacher" value={v.teacherId} onChange={e => set('teacherId', e.target.value)}>
            <option value="">{t('school.needsTeacher')}</option>
            {teachers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-room">{t('school.room')}</Label>
          <Input id="ss-room" value={v.room} onChange={e => set('room', e.target.value)} autoComplete="off" />
        </div>
        {(touched || clashes.length > 0) && (missing || clashes.length > 0) && (
          <div role="alert" className="sm:col-span-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm space-y-1">
            {missing && touched && <p className="text-red-600">{missing}</p>}
            {clashes.map(c => {
              const x = text(c.with);
              const msg = t(`sched.clash.${c.kind}`, { day: dayName(c.with.day), time: `${c.with.start}–${c.with.end}`, subject: x.subject, cls: x.className, school: x.school });
              return (
                <p key={c.with.id + c.kind} className={`flex gap-2 ${c.kind === 'room' ? 'text-amber-700 dark:text-amber-300' : 'text-red-600'}`}>
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />{msg}
                </p>
              );
            })}
          </div>
        )}
      </div>
      <DialogFooter className="gap-2 sm:gap-2">
        {onDelete && <Button type="button" variant="outline" className="text-red-600 sm:me-auto" onClick={onDelete}>{t('sched.delete')}</Button>}
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={touched && !canSave}>{t('common.save')}</Button>
      </DialogFooter>
    </form>
  );
}

/** Work days and default period times for a school. */
export function ScheduleSettingsForm({ workDays, bell, onSave, onCancel }: {
  workDays: Day[]; bell: { start: string; end: string }[];
  onSave: (v: { workDays: Day[]; bell: { start: string; end: string }[] }) => void; onCancel: () => void;
}) {
  const { t } = useTranslation();
  const dayName = useDayName();
  const [days, setDays] = useState<Day[]>(workDays);
  const [rows, setRows] = useState(bell.map(b => ({ ...b })));
  const errs = rows.map(r => (!isTime(r.start) || !isTime(r.end) || toMin(r.end) <= toMin(r.start)));
  const ok = days.length > 0 && rows.length > 0 && !errs.some(Boolean);

  return (
    <form noValidate onSubmit={e => { e.preventDefault(); if (ok) onSave({ workDays: [...days].sort() as Day[], bell: [...rows].sort((a, b) => toMin(a.start) - toMin(b.start)) }); }}>
      <DialogHeader>
        <DialogTitle>{t('sched.settings')}</DialogTitle>
        <DialogDescription>{t('sched.settingsText')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-5 py-4">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t('sched.workDays')}</legend>
          <div className="flex flex-wrap gap-2">
            {([0, 1, 2, 3, 4, 5, 6] as Day[]).map(d => {
              const on = days.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on} onClick={() => setDays(on ? days.filter(x => x !== d) : [...days, d])}
                  className={`h-9 rounded-md border px-3 text-sm ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-accent'}`}>
                  {dayName(d)}
                </button>
              );
            })}
          </div>
          {days.length === 0 && <p role="alert" className="text-sm text-red-600">{t('sched.errDays')}</p>}
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t('sched.bell')}</legend>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {rows.map((r, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-20 text-sm text-muted-foreground">{t('sched.periodN', { n: i + 1 })}</span>
                <Input type="time" dir="ltr" className="w-32" aria-label={`${t('sched.periodN', { n: i + 1 })} ${t('sched.start')}`} value={r.start}
                  aria-invalid={errs[i]} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <span aria-hidden="true">–</span>
                <Input type="time" dir="ltr" className="w-32" aria-label={`${t('sched.periodN', { n: i + 1 })} ${t('sched.end')}`} value={r.end}
                  aria-invalid={errs[i]} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <Button type="button" variant="ghost" size="sm" className="text-red-600" onClick={() => setRows(rows.filter((_, j) => j !== i))}
                  aria-label={`${t('sched.delete')} ${t('sched.periodN', { n: i + 1 })}`}>✕</Button>
              </div>
            ))}
          </div>
          {errs.some(Boolean) && <p role="alert" className="text-sm text-red-600">{t('sched.errOrder')}</p>}
          <Button type="button" variant="outline" size="sm" onClick={() => {
            const last = rows[rows.length - 1];
            const s = last ? toMin(last.end) + 5 : 8 * 60;
            const f = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
            setRows([...rows, { start: f(s), end: f(s + 45) }]);
          }}>{t('sched.addPeriod')}</Button>
        </fieldset>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={!ok}>{t('common.save')}</Button>
      </DialogFooter>
    </form>
  );
}
