import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useSchoolStore, schoolBell, schoolDays, type Day, type Session } from '@/store/schoolStore';
import { useAccountStore } from '@/store/accountStore';
import { useLanguageStore } from '@/store/languageStore';
import { useGradeLabel, sortByGrade } from '@/lib/schoolLabels';
import { minutesOf } from '@/lib/schedule';
import { WeekGrid } from './WeekGrid';
import { PlacementBoard } from './PlacementBoard';
import { SessionForm, ScheduleSettingsForm, type SessionDraft } from './SessionForm';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Settings2, CheckCircle2, AlertTriangle } from 'lucide-react';

type View = 'class' | 'teacher' | 'all';

export function ScheduleTab({ schoolId, canEdit }: { schoolId: string; canEdit: boolean }) {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const gradeLabel = useGradeLabel();
  const { schools, classes, subjects, teaching, sessions, addSession, updateSession, removeSession, updateSchool } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  const school = schools.find(s => s.id === schoolId);
  const cls = sortByGrade(classes.filter(c => c.schoolId === schoolId));
  const teachers = accounts.filter(a => a.schoolId === schoolId && a.role === 'teacher');
  const days = schoolDays(school);

  const [view, setView] = useState<View>('class');
  const [classId, setClassId] = useState(cls[0]?.id ?? '');
  const [teacherId, setTeacherId] = useState(teachers[0]?.id ?? '');
  const [editing, setEditing] = useState<{ session: Session | null; day?: Day } | null>(null);
  const [settings, setSettings] = useState(false);
  const [layout, setLayout] = useState<'board' | 'list'>('board');

  if (!cls.length) return <Card><CardContent className="py-10 text-center text-muted-foreground">{t('sched.needClasses')}</CardContent></Card>;

  const mine = sessions.filter(s => s.schoolId === schoolId);
  const shown = view === 'class' ? mine.filter(s => s.classId === classId)
    : view === 'teacher' ? sessions.filter(s => s.teacherId === teacherId) // all schools: a teacher's whole week
    : mine;
  const hours = Math.round(shown.reduce((n, s) => n + minutesOf(s), 0) / 6) / 10;

  // Plan vs timetable: every planned subject should have as many sessions as planned periods.
  const gaps = teaching.filter(p => p.schoolId === schoolId).map(p => {
    const scheduled = mine.filter(s => s.classId === p.classId && s.subjectId === p.subjectId).length;
    return { p, scheduled };
  }).filter(x => x.scheduled !== x.p.periodsPerWeek);
  const shownGaps = view === 'class' ? gaps.filter(g => g.p.classId === classId) : view === 'teacher' ? gaps.filter(g => g.p.teacherId === teacherId) : gaps;
  const label = (id: string) => { const c = classes.find(x => x.id === id); return c ? `${gradeLabel(c.grade)} ${c.section}` : '-'; };
  const subName = (id: string) => { const s = subjects.find(x => x.id === id); return s ? (language === 'ar' && s.nameAr) || s.name : '-'; };

  const save = (v: SessionDraft) => {
    if (editing?.session) { updateSession(editing.session.id, v); toast.success(t('sched.saved')); }
    else { addSession(v); toast.success(t('sched.added')); }
    setEditing(null);
  };

  return (
    <Card>
      <CardHeader className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>{t('sched.title')}</CardTitle>
          <CardDescription>{canEdit ? t('sched.textEdit') : t('sched.textView')}</CardDescription>
        </div>
        {canEdit && <Button variant="outline" onClick={() => setSettings(true)}><Settings2 className="w-4 h-4 me-2" />{t('sched.settings')}</Button>}
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="sv-view">{t('sched.view')}</Label>
            <NativeSelect id="sv-view" className="sm:w-48" value={view} onChange={e => setView(e.target.value as View)}>
              <option value="class">{t('sched.byClass')}</option>
              <option value="teacher">{t('sched.byTeacher')}</option>
              <option value="all">{t('sched.wholeSchool')}</option>
            </NativeSelect>
          </div>
          {view === 'class' && (
            <div className="space-y-1.5">
              <Label htmlFor="sv-class">{t('school.class')}</Label>
              <NativeSelect id="sv-class" className="sm:w-48" value={classId} onChange={e => setClassId(e.target.value)}>
                {cls.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} {c.section}</option>)}
              </NativeSelect>
            </div>
          )}
          {view === 'teacher' && (
            <div className="space-y-1.5">
              <Label htmlFor="sv-teacher">{t('roles.teacher')}</Label>
              <NativeSelect id="sv-teacher" className="sm:w-56" value={teacherId} onChange={e => setTeacherId(e.target.value)}>
                {!teachers.length && <option value="">{t('school.no_teacher')}</option>}
                {teachers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
              </NativeSelect>
            </div>
          )}
          {view === 'class' && (
            <div role="group" aria-label={t('board.layout')} className="inline-flex rounded-lg border p-0.5 h-10 self-end">
              {(['board', 'list'] as const).map(k => (
                <button key={k} type="button" aria-pressed={layout === k} onClick={() => setLayout(k)}
                  className={`px-3 rounded-md text-sm transition-colors duration-150 ${layout === k ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
                  {t(`board.${k}`)}
                </button>
              ))}
            </div>
          )}
          <p className="text-sm text-muted-foreground sm:ms-auto" role="status">
            {t('sched.summary', { count: shown.length, hours })}
          </p>
        </div>

        {view === 'class' && layout === 'board' ? (
          <PlacementBoard schoolId={schoolId} classId={classId} canEdit={canEdit}
            onEdit={s => setEditing({ session: s })} />
        ) : (
        <WeekGrid
          sessions={shown}
          days={[...new Set([...days, ...shown.map(s => s.day)])].sort() as Day[]}
          today={new Date().getDay() as Day}
          show={{ class: view !== 'class', teacher: view !== 'teacher', school: view === 'teacher' }}
          onAdd={canEdit ? d => setEditing({ session: null, day: d }) : undefined}
          onEdit={canEdit ? s => (s.schoolId === schoolId ? setEditing({ session: s }) : toast.info(t('sched.otherSchool'))) : undefined}
        />
        )}

        {teaching.some(p => p.schoolId === schoolId) && (
          <div className="rounded-lg border p-4">
            <h3 className="font-medium flex items-center gap-2">
              {shownGaps.length ? <AlertTriangle className="w-4 h-4 text-amber-500" /> : <CheckCircle2 className="w-4 h-4 text-primary" />}
              {t('sched.planCheck')}
            </h3>
            {shownGaps.length === 0 ? <p className="text-sm text-muted-foreground mt-1">{t('sched.planOk')}</p> : (
              <ul className="mt-2 space-y-1 text-sm">
                {shownGaps.map(({ p, scheduled }) => (
                  <li key={p.id}>
                    {label(p.classId)} · {subName(p.subjectId)}: {t('sched.planGap', { scheduled, planned: p.periodsPerWeek })}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>

      <Dialog open={!!editing} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          {editing && (
            <SessionForm schoolId={schoolId} value={editing.session}
              defaults={{
                day: editing.day,
                classId: view === 'class' ? classId : undefined,
                teacherId: view === 'teacher' ? teacherId : undefined,
                room: view === 'class' ? classes.find(c => c.id === classId)?.room : undefined,
              }}
              onCancel={() => setEditing(null)}
              onSave={save}
              onDelete={editing.session ? () => { removeSession(editing.session!.id); setEditing(null); toast.success(t('sched.deleted')); } : undefined}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={settings} onOpenChange={setSettings}>
        <DialogContent className="max-w-xl">
          {settings && school && (
            <ScheduleSettingsForm workDays={schoolDays(school)} bell={schoolBell(school)} onCancel={() => setSettings(false)}
              onSave={v => {
                updateSchool(school.id, v);
                const off = mine.filter(s => !v.workDays.includes(s.day)).length;
                setSettings(false);
                toast.success(off ? t('sched.settingsSavedOff', { count: off }) : t('accounts.saved'));
              }} />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
