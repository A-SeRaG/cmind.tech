import { HoldButton } from '@/components/ui/hold-button';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useDataStore } from '@/store/dataStore';
import { useAccountStore, type Account } from '@/store/accountStore';
import { useAuthStore } from '@/store/authStore';
import { useSchoolStore } from '@/store/schoolStore';
import { CMIND_HQ } from '@/lib/permissions';
import { AccountForm } from '@/components/accounts/AccountForm';
import { IssueLoginsDialog } from '@/components/accounts/IssueLogins';
import { listLogins } from '@/lib/cloud/accountsApi';
import { useCloudStore } from '@/lib/cloud/ledgerSync';
import { IssuedLoginDialog, type Issued } from '@/components/accounts/IssuedLogin';
import { NativeSelect } from '@/components/ui/native-select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Plus, Search, Mail, KeyRound, User, Trash2, Edit, Shield, GraduationCap, Users as UsersIcon, Building2 } from 'lucide-react';
import type { UserRole } from '@/types';


const initials = (name: string) => name.split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);


export function Users() {
  const { t } = useTranslation();
  const { groups } = useDataStore();
  const accounts = useAccountStore(s => s.accounts);
  const removeAccount = useAccountStore(s => s.removeAccount);
  const me = useAuthStore(s => s.user);

  const [query, setQuery] = useState('');
  const [filterRole, setFilterRole] = useState<UserRole | 'all'>('all');
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const [issued, setIssued] = useState<Issued[] | null>(null);
  const [filterSchool, setFilterSchool] = useState('all');
  const [issuing, setIssuing] = useState(false);
  // Which accounts already have a database login (admins connected to the database only).
  const cloudReady = useCloudStore(c => c.phase === 'ready' && !!c.admin);
  const [withLogin, setWithLogin] = useState<Set<string> | null>(null);
  const [loginsVersion, setLoginsVersion] = useState(0);
  useEffect(() => {
    if (!cloudReady) return;
    let live = true;
    listLogins().then(s => { if (live) setWithLogin(s); }).catch(() => {});
    return () => { live = false; };
  }, [cloudReady, loginsVersion, accounts.length]);
  const schools = useSchoolStore(s => s.schools);
  const schoolName = (id: string) => id === CMIND_HQ ? 'CMind' : schools.find(x => x.id === id)?.name ?? '-';

  const filtered = useMemo(() => accounts.filter(u => {
    const q = query.trim().toLowerCase();
    const matches = !q || u.name.toLowerCase().includes(q) || u.email.includes(q);
    return matches && (filterRole === 'all' || u.role === filterRole) && (filterSchool === 'all' || u.schoolId === filterSchool);
  }), [accounts, query, filterRole, filterSchool]);

  const count = (r: UserRole) => accounts.filter(u => u.role === r).length;

  const roleBadge = (role: UserRole) => {
    const icon = role === 'admin' ? <Shield className="w-4 h-4" /> : role === 'school_admin' ? <Building2 className="w-4 h-4" /> : role === 'teacher' ? <GraduationCap className="w-4 h-4" /> : <User className="w-4 h-4" />;
    const variant = role === 'admin' ? 'destructive' : role === 'school_admin' ? 'outline' : role === 'teacher' ? 'default' : 'secondary';
    return <Badge variant={variant} className="flex items-center gap-1 w-fit">{icon}{t(`roles.${role}`)}</Badge>;
  };


  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('accounts.title')}</h1>
          <p className="text-muted-foreground mt-1">{t('accounts.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {cloudReady && (
            <Button variant="outline" onClick={() => setIssuing(true)}>
              <KeyRound className="w-4 h-4 me-2" />
              {t('logins.title')}
            </Button>
          )}
          <Button onClick={() => setEditing('new')}>
            <Plus className="w-4 h-4 me-2" />
            {t('accounts.add')}
          </Button>
        </div>
      </div>
      <IssueLoginsDialog open={issuing} onClose={() => { setIssuing(false); setLoginsVersion(v => v + 1); }} accounts={accounts} withLogin={withLogin} />

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder={t('common.search')} value={query} onChange={e => setQuery(e.target.value)} className="ps-10" aria-label={t('common.search')} />
        </div>
        <Select value={filterRole} onValueChange={v => setFilterRole(v as UserRole | 'all')}>
          <SelectTrigger className="w-[180px]" aria-label={t('users.role')}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('accounts.allRoles')}</SelectItem>
            <SelectItem value="student">{t('roles.student')}</SelectItem>
            <SelectItem value="teacher">{t('roles.teacher')}</SelectItem>
            <SelectItem value="school_admin">{t('roles.school_admin')}</SelectItem>
            <SelectItem value="admin">{t('roles.admin')}</SelectItem>
          </SelectContent>
        </Select>
        <NativeSelect className="sm:w-[220px]" value={filterSchool} onChange={e => setFilterSchool(e.target.value)} aria-label={t('school.school')}>
          <option value="all">{t('school.allSchools')}</option>
          {schools.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </NativeSelect>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {[
          { label: t('stats.totalStudents'), value: count('student'), Icon: User },
          { label: t('stats.totalTeachers'), value: count('teacher'), Icon: GraduationCap },
          { label: t('stats.totalGroups'), value: groups.length, Icon: UsersIcon },
        ].map(({ label, value, Icon }) => (
          <Card key={label}>
            <CardContent className="p-6 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <h3 className="text-3xl font-bold mt-2">{value}</h3>
              </div>
              <div className="p-3 rounded-lg bg-primary/10"><Icon className="w-6 h-6 text-primary" /></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('accounts.title')}</CardTitle>
          <CardDescription>{t('accounts.found', { count: filtered.length })}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('users.name')}</TableHead>
                <TableHead>{t('users.email')}</TableHead>
                <TableHead>{t('users.role')}</TableHead>
                <TableHead>{t('school.school')}</TableHead>
                <TableHead>{t('school.class')}</TableHead>
                <TableHead className="text-end">{t('common.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(u => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={u.avatar} alt="" />
                        <AvatarFallback>{initials(u.name)}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium">{u.name}{u.id === me?.id && <span className="text-muted-foreground font-normal"> ({t('accounts.you')})</span>}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2"><Mail className="w-4 h-4 text-muted-foreground" /><span dir="ltr">{u.email}</span></div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {roleBadge(u.role)}
                      {withLogin && u.role !== 'admin' && !withLogin.has(u.id) && (
                        <Badge variant="outline" className="border-amber-500/60 text-amber-700 dark:text-amber-300">{t('logins.noLogin')}</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>{schoolName(u.schoolId)}</TableCell>
                  <TableCell>{u.groupId ? groups.find(g => g.id === u.groupId)?.name ?? '-' : '-'}</TableCell>
                  <TableCell className="text-end">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => setEditing(u)} aria-label={`${t('common.edit')} ${u.name}`}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      {u.role !== 'admin' && (
                        <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDeleting(u)} aria-label={`${t('common.delete')} ${u.name}`}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    {accounts.length <= 1 ? t('accounts.empty') : t('users.noUsers')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={editing !== null} onOpenChange={open => !open && setEditing(null)}>
        <DialogContent className="max-w-lg">
          {editing !== null && (
            <AccountForm
              account={editing === 'new' ? null : editing}
              roles={['school_admin', 'teacher', 'student']}
              onDone={(d) => { setEditing(null); if (d) setIssued([d]); }}
              onCancel={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting !== null} onOpenChange={open => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('accounts.removeTitle', { name: deleting?.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t('accounts.removeText')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <HoldButton onConfirm={() => { if (deleting) { removeAccount(deleting.id); toast.success(t('accounts.removed', { name: deleting.name })); } setDeleting(null); }}>{t('accounts.remove')}</HoldButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <IssuedLoginDialog issued={issued} onClose={() => setIssued(null)} />
    </div>
  );
}
