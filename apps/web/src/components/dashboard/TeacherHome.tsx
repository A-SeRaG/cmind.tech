import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { useAccountStore } from '@/store/accountStore';
import { useSchoolStore, type Day } from '@/store/schoolStore';
import { usePayStore, monthlyPay } from '@/store/payStore';
import { useLedgerStore } from '@/store/ledgerStore';
import { instructorMonth } from '@/lib/ledger';
import { useTaskStore, taskStudents } from '@/store/taskStore';
import { useLanguageStore } from '@/store/languageStore';
import { byTime, minutesOf, workDaysInMonth, toMin } from '@/lib/schedule';
import { useDayName, useMoney, useSessionText } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { WeekGrid } from '@/components/schedule/WeekGrid';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Clock, CalendarDays, Wallet, ListTodo, ChevronLeft, ChevronRight, Plus } from 'lucide-react';

/** The teacher's home: today, work days, this month's pay, tasks, and the week. */
export function TeacherHome() {
  const { t } = useTranslation();
  const { language, isRTL } = useLanguageStore();
  const dayName = useDayName();
  const money = useMoney();
  const text = useSessionText();
  const user = useAuthStore(s => s.user)!;
  const sessions = useSchoolStore(s => s.sessions).filter(s => s.teacherId === user.id);
  const pay = usePayStore(s => s.pay[user.id]);
  const accounts = useAccountStore(s => s.accounts);
  const { tasks, done } = useTaskStore();

  const now = new Date();
  const todayDay = now.getDay() as Day;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todays = sessions.filter(s => s.day === todayDay).sort(byTime);
  const workDays = [...new Set(sessions.map(s => s.day))].sort() as Day[];
  const weekHours = Math.round(sessions.reduce((n, s) => n + minutesOf(s), 0) / 6) / 10;

  const [offset, setOffset] = useState(0); // months from now
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const salary = monthlyPay(pay, workDaysInMonth(sessions, month.getFullYear(), month.getMonth()));
  // Once attendance is logged for the month, show what was actually logged and paid instead of the estimate.
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  const { visits, payouts } = useLedgerStore();
  const logged = instructorMonth(user.id, monthKey, visits, payouts);
  const hasLog = logged.days > 0 || logged.paid > 0;
  const monthName = new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' }).format(month);

  const open = tasks.filter(x => x.teacherId === user.id && x.due >= todayIso()).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
  const Prev = isRTL ? ChevronRight : ChevronLeft;
  const Next = isRTL ? ChevronLeft : ChevronRight;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><Clock className="w-4 h-4 text-primary" />{t('teacher.today', { day: dayName(todayDay) })}</CardTitle>
          </CardHeader>
          <CardContent>
            {todays.length === 0 ? <p className="text-sm text-muted-foreground">{t('teacher.noToday')}</p> : (
              <ol className="space-y-2">
                {todays.map(s => {
                  const x = text(s);
                  const state = toMin(s.end) <= nowMin ? 'done' : toMin(s.start) <= nowMin ? 'now' : 'next';
                  return (
                    <li key={s.id} className={`rounded-lg border-s-4 bg-muted/40 px-3 py-2 ${state === 'done' ? 'opacity-60' : ''}`} style={{ borderInlineStartColor: x.color }}>
                      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span dir="ltr" className="tabular-nums">{s.start} – {s.end}</span>
                        {state === 'now' && <span className="text-primary font-semibold">{t('teacher.now')}</span>}
                      </div>
                      <div className="text-sm font-medium">{x.subject} · {x.className}</div>
                      {(s.room || x.school) && <div className="text-xs text-muted-foreground">{[x.school, s.room && `${t('school.room')} ${s.room}`].filter(Boolean).join(' · ')}</div>}
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2"><CalendarDays className="w-4 h-4 text-primary" />{t('teacher.workDays')}</CardTitle>
            <CardDescription>{t('sched.summary', { count: sessions.length, hours: weekHours })}</CardDescription>
          </CardHeader>
          <CardContent>
            {workDays.length === 0 ? <p className="text-sm text-muted-foreground">{t('sched.empty')}</p> : (
              <ul className="flex flex-wrap gap-2">
                {([0, 1, 2, 3, 4, 5, 6] as Day[]).map(d => {
                  const n = sessions.filter(s => s.day === d).length;
                  return (
                    <li key={d} className={`rounded-lg border px-3 py-2 text-center min-w-16 ${n ? 'border-primary bg-primary/10' : 'opacity-50'} ${d === todayDay ? 'ring-2 ring-primary' : ''}`}>
                      <div className="text-xs font-medium">{dayName(d, 'short')}</div>
                      <div className="text-sm font-bold">{n || '–'}</div>
                      <span className="sr-only">{n ? t('teacher.sessionsN', { count: n }) : t('teacher.dayOff')}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2"><Wallet className="w-4 h-4 text-primary" />{t('teacher.salary')}</CardTitle>
              <div className="flex items-center">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setOffset(offset - 1)} aria-label={t('teacher.prevMonth')}><Prev className="w-4 h-4" /></Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setOffset(offset + 1)} aria-label={t('teacher.nextMonth')}><Next className="w-4 h-4" /></Button>
              </div>
            </div>
            <CardDescription aria-live="polite">{monthName}</CardDescription>
          </CardHeader>
          <CardContent>
            {hasLog ? (
              <div className="space-y-3">
                <p className="text-3xl font-bold tabular-nums">{money(logged.owed)}</p>
                <dl className="text-sm space-y-1">
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t('teacher.loggedDays', { count: logged.days })}</dt><dd className="tabular-nums">{money(logged.owed)}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t('teacher.paidSoFar')}</dt><dd className="tabular-nums">{money(logged.paid)}</dd></div>
                  <div className="flex justify-between gap-3 font-medium"><dt>{t('teacher.stillDue')}</dt><dd className="tabular-nums">{money(Math.max(0, logged.left))}</dd></div>
                </dl>
                <p className="text-xs text-muted-foreground">{t('teacher.loggedNote')}</p>
              </div>
            ) : !pay ? <p className="text-sm text-muted-foreground">{t('teacher.payNotSet')}</p> : (
              <div className="space-y-3">
                <p className="text-3xl font-bold tabular-nums">{money(salary.total)}</p>
                <dl className="text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{t('teacher.daysTimesRate', { count: salary.workDays, rate: money(salary.perDay) })}</dt>
                    <dd className="tabular-nums">{money(salary.total)}</dd>
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">{t('teacher.payNote')}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2"><ListTodo className="w-5 h-5 text-primary" />{t('tasks.title')}</CardTitle>
            <CardDescription>{t('tasks.currentText')}</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild><Link to="/tasks">{t('teacher.allTasks')}</Link></Button>
            <Button asChild><Link to="/tasks?new=1"><Plus className="w-4 h-4 me-2" />{t('tasks.new')}</Link></Button>
          </div>
        </CardHeader>
        <CardContent>
          {open.length === 0 ? <p className="text-sm text-muted-foreground">{t('tasks.none')}</p> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {open.map(task => {
                const roster = accounts.filter(a => a.role === 'student' && a.groupId === task.classId).map(a => a.id);
                const who = taskStudents(task, roster);
                const n = who.filter(id => done[task.id]?.[id]).length;
                return (
                  <li key={task.id} className="rounded-lg border p-3 space-y-2">
                    <div className="font-medium">{task.title}</div>
                    <div className="flex items-center gap-3">
                      <Progress value={who.length ? (n / who.length) * 100 : 0} className="h-2 flex-1" aria-label={t('tasks.progress')} />
                      <span className="text-xs tabular-nums">{t('tasks.doneOf', { done: n, total: who.length })}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div><CardTitle>{t('sched.week')}</CardTitle><CardDescription>{t('sched.mineTeacher')}</CardDescription></div>
          <Button variant="outline" asChild><Link to="/schedule">{t('sched.mine')}</Link></Button>
        </CardHeader>
        <CardContent>
          {sessions.length ? <WeekGrid sessions={sessions} days={workDays} today={todayDay} show={{ class: true, school: new Set(sessions.map(s => s.schoolId)).size > 1 }} />
            : <p className="text-sm text-muted-foreground">{t('sched.empty')}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
