import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { useSchoolStore, schoolDays, type Day } from '@/store/schoolStore';
import { minutesOf } from '@/lib/schedule';
import { useDayName } from '@/lib/scheduleLabels';
import { useLanguageStore } from '@/store/languageStore';
import { WeekGrid } from '@/components/schedule/WeekGrid';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarDays } from 'lucide-react';

/** Teacher: their own week across every school. Student: their class's week. */
export function MySchedule() {
  const { t } = useTranslation();
  const dayName = useDayName();
  const { language } = useLanguageStore();
  const user = useAuthStore(s => s.user)!;
  const { schools, sessions } = useSchoolStore();
  const isTeacher = user.role === 'teacher';
  const mine = sessions.filter(s => (isTeacher ? s.teacherId === user.id : s.classId === user.groupId));
  const days = [...new Set([...(isTeacher ? [] : schoolDays(schools.find(s => s.id === user.schoolId))), ...mine.map(s => s.day)])].sort() as Day[];
  const workDays = [...new Set(mine.map(s => s.day))].sort() as Day[];
  const hours = Math.round(mine.reduce((n, s) => n + minutesOf(s), 0) / 6) / 10;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold flex items-center gap-2"><CalendarDays className="w-7 h-7 text-primary" />{t('sched.mine')}</h1>
        <p className="text-muted-foreground mt-1">{isTeacher ? t('sched.mineTeacher') : t('sched.mineStudent')}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t('sched.week')}</CardTitle>
          <CardDescription>
            {mine.length ? t('sched.summary', { count: mine.length, hours }) : t('sched.empty')}
            {isTeacher && workDays.length > 0 && <> · {t('sched.workDaysList', { days: workDays.map(d => dayName(d)).join(language === 'ar' ? '، ' : ', ') })}</>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {days.length ? (
            <WeekGrid sessions={mine} days={days} today={new Date().getDay() as Day} show={{ class: isTeacher, teacher: !isTeacher, school: isTeacher && new Set(mine.map(s => s.schoolId)).size > 1 }} />
          ) : <p className="text-muted-foreground py-6 text-center">{t('sched.empty')}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
