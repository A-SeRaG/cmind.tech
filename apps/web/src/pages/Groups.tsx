import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { useAccountStore } from '@/store/accountStore';
import { useLanguageStore } from '@/store/languageStore';
import { useSchoolStore, visibleClassIds } from '@/store/schoolStore';
import { useGradeLabel, sortByGrade } from '@/lib/schoolLabels';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Layers, Search } from 'lucide-react';

/** "Classes": the classes a user is responsible for, with their students and who teaches what. */
export function Groups() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const gradeLabel = useGradeLabel();
  const user = useAuthStore(s => s.user);
  const accounts = useAccountStore(s => s.accounts);
  const { schools, classes, subjects, teaching } = useSchoolStore();
  const [query, setQuery] = useState('');

  const visible = visibleClassIds(user);
  const q = query.trim().toLowerCase();
  const list = sortByGrade(classes.filter(c => visible === 'all' || visible.has(c.id)))
    .filter(c => !q || `${gradeLabel(c.grade)} ${c.section}`.toLowerCase().includes(q));
  const name = (id: string) => accounts.find(a => a.id === id)?.name;
  const manageLink = user?.role === 'admin' ? '/schools' : user?.role === 'school_admin' ? `/schools/${user.schoolId}` : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('navigation.groups')}</h1>
          <p className="text-muted-foreground mt-1">{user?.role === 'teacher' ? t('school.myClassesText') : t('school.classesOverview')}</p>
        </div>
        {manageLink && <Button asChild variant="outline"><Link to={manageLink}>{t('school.manageClasses')}</Link></Button>}
      </div>
      {classes.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input className="ps-10" placeholder={t('common.search')} aria-label={t('common.search')} value={query} onChange={e => setQuery(e.target.value)} />
        </div>
      )}
      {list.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">
          <Layers className="w-8 h-8 mx-auto mb-3 text-primary" />{user?.role === 'teacher' ? t('school.noClassesTeacher') : t('school.noClasses')}
        </CardContent></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map(c => {
            const students = accounts.filter(a => a.role === 'student' && a.groupId === c.id).sort((a, b) => a.name.localeCompare(b.name));
            const rows = teaching.filter(x => x.classId === c.id);
            const school = schools.find(s => s.id === c.schoolId);
            return (
              <Card key={c.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle>{gradeLabel(c.grade)} {c.section}</CardTitle>
                      <CardDescription>
                        {user?.role === 'admin' && school ? `${school.name} · ` : ''}
                        {t('school.homeroom')}: {name(c.homeroomTeacherId) ?? '-'}{c.room ? ` · ${t('school.room')} ${c.room}` : ''}
                      </CardDescription>
                    </div>
                    <Badge variant="secondary">{students.length}{c.capacity ? ` / ${c.capacity}` : ''}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {rows.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {rows.map(r => {
                        const s = subjects.find(x => x.id === r.subjectId);
                        if (!s) return null;
                        const mine = r.teacherId === user?.id;
                        return (
                          <li key={r.id} className={`rounded-md border px-2.5 py-1 text-xs ${mine ? 'border-primary' : ''}`}>
                            <span className="inline-block w-2 h-2 rounded-full me-1.5" style={{ background: s.color }} aria-hidden="true" />
                            {(language === 'ar' && s.nameAr) || s.name}
                            <span className="text-muted-foreground"> · {name(r.teacherId) ?? t('school.needsTeacher')}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {students.length === 0 ? <p className="text-sm text-muted-foreground">{t('school.noStudentsInClass')}</p> : (
                    <ul className="grid sm:grid-cols-2 gap-2">
                      {students.map(s => (
                        <li key={s.id} className="flex items-center gap-2 text-sm min-w-0">
                          <Avatar className="w-7 h-7"><AvatarImage src={s.avatar} alt="" /><AvatarFallback>{s.name.slice(0, 2)}</AvatarFallback></Avatar>
                          <span className="truncate">{s.name}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
