import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useSchoolStore } from '@/store/schoolStore';
import { useAccountStore } from '@/store/accountStore';
import { can } from '@/lib/permissions';
import { SchoolForm } from '@/components/schools/SchoolForm';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Building2, Plus, Search, MapPin, GraduationCap, User, School as SchoolIcon, Layers } from 'lucide-react';

export function Schools() {
  const { t } = useTranslation();
  const user = useAuthStore(s => s.user);
  const { schools, classes, addSchool } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  // A school admin has exactly one school: go straight to it.
  if (user?.role === 'school_admin') return <Navigate to={`/schools/${user.schoolId}`} replace />;

  const q = query.trim().toLowerCase();
  const list = schools.filter(s => !q || [s.name, s.nameAr, s.city].some(x => x.toLowerCase().includes(q)));
  const count = (schoolId: string, role: string) => accounts.filter(a => a.schoolId === schoolId && a.role === role).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('school.title')}</h1>
          <p className="text-muted-foreground mt-1">{t('school.subtitle')}</p>
        </div>
        {can(user, 'schools.create') && (
          <Button onClick={() => setAdding(true)}><Plus className="w-4 h-4 me-2" />{t('school.add')}</Button>
        )}
      </div>

      {schools.length > 0 && (
        <div className="relative max-w-md">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input className="ps-10" placeholder={t('common.search')} value={query} onChange={e => setQuery(e.target.value)} aria-label={t('common.search')} />
        </div>
      )}

      {schools.length === 0 ? (
        <Card>
          <CardContent className="py-14 flex flex-col items-center text-center gap-4">
            <div className="p-4 rounded-2xl bg-primary/10"><Building2 className="w-8 h-8 text-primary" /></div>
            <div>
              <h2 className="text-xl font-semibold">{t('school.emptyTitle')}</h2>
              <p className="text-muted-foreground mt-1 max-w-md">{t('school.emptyText')}</p>
            </div>
            <Button onClick={() => setAdding(true)}><Plus className="w-4 h-4 me-2" />{t('school.add')}</Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map(s => (
            <Link key={s.id} to={`/schools/${s.id}`} className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card className="h-full transition-colors group-hover:border-primary/60">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2.5 rounded-lg bg-primary/10 shrink-0"><SchoolIcon className="w-5 h-5 text-primary" /></div>
                      <div className="min-w-0">
                        <h2 className="font-semibold truncate">{s.name}</h2>
                        {s.nameAr && <p className="text-sm text-muted-foreground truncate" dir="rtl">{s.nameAr}</p>}
                      </div>
                    </div>
                    <Badge variant={s.active ? 'secondary' : 'outline'}>{s.active ? t('school.active') : t('school.inactive')}</Badge>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1"><MapPin className="w-4 h-4" />{s.city || '-'}</span>
                    <span>{t(`school.types.${s.type}`)}</span>
                    <span dir="ltr">{s.academicYear}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { Icon: Layers, n: classes.filter(c => c.schoolId === s.id).length, label: t('school.tabs.classes') },
                      { Icon: GraduationCap, n: count(s.id, 'teacher'), label: t('school.tabs.teachers') },
                      { Icon: User, n: count(s.id, 'student'), label: t('school.tabs.students') },
                    ].map(({ Icon, n, label }) => (
                      <div key={label} className="rounded-lg bg-muted/50 py-2">
                        <Icon className="w-4 h-4 mx-auto text-primary" aria-hidden="true" />
                        <div className="text-lg font-bold">{n}</div>
                        <div className="text-xs text-muted-foreground">{label}</div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
          {list.length === 0 && <p className="text-muted-foreground">{t('school.noMatch')}</p>}
        </div>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-2xl">
          {adding && (
            <SchoolForm school={null} onCancel={() => setAdding(false)} onSave={v => {
              addSchool(v); setAdding(false); toast.success(t('school.added', { name: v.name }));
            }} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
