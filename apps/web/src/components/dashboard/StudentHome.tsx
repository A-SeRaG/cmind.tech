import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { useSchoolStore, type Day } from '@/store/schoolStore';
import { byTime } from '@/lib/schedule';
import { useDayName, useSessionText } from '@/lib/scheduleLabels';
import { StudentTaskList } from '@/components/tasks/StudentTaskList';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Clock, ListTodo } from 'lucide-react';

/** Student home: today's classes and the tasks still to do. */
export function StudentHome() {
  const { t } = useTranslation();
  const dayName = useDayName();
  const text = useSessionText();
  const user = useAuthStore(s => s.user)!;
  const today = new Date().getDay() as Day;
  const todays = useSchoolStore(s => s.sessions).filter(s => s.classId === user.groupId && s.day === today).sort(byTime);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base flex items-center gap-2"><Clock className="w-4 h-4 text-primary" />{t('teacher.today', { day: dayName(today) })}</CardTitle>
          <Button variant="ghost" size="sm" asChild><Link to="/schedule">{t('sched.mine')}</Link></Button>
        </CardHeader>
        <CardContent>
          {todays.length === 0 ? <p className="text-sm text-muted-foreground">{t('student.noToday')}</p> : (
            <ol className="space-y-2">
              {todays.map(s => {
                const x = text(s);
                return (
                  <li key={s.id} className="rounded-lg border-s-4 bg-muted/40 px-3 py-2" style={{ borderInlineStartColor: x.color }}>
                    <div className="text-xs text-muted-foreground tabular-nums" dir="ltr">{s.start} – {s.end}</div>
                    <div className="text-sm font-medium">{x.subject}</div>
                    <div className="text-xs text-muted-foreground">{[x.teacher, s.room && `${t('school.room')} ${s.room}`].filter(Boolean).join(' · ')}</div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle className="text-base flex items-center gap-2"><ListTodo className="w-4 h-4 text-primary" />{t('tasks.toDo')}</CardTitle>
          <Button variant="ghost" size="sm" asChild><Link to="/tasks">{t('teacher.allTasks')}</Link></Button>
        </CardHeader>
        <CardContent><StudentTaskList limit={4} /></CardContent>
      </Card>
    </div>
  );
}
