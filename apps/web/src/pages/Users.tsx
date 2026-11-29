import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useDataStore } from '@/store/dataStore';
import { useAccountStore, type Account } from '@/store/accountStore';
import { useAuthStore } from '@/store/authStore';
import { generatePassword, PASSWORD_MIN } from '@/lib/password';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Plus, Search, Mail, User, Trash2, Edit, Shield, GraduationCap, Users as UsersIcon, KeyRound, Copy, Send } from 'lucide-react';
import type { UserRole } from '@/types';

type ManagedRole = Exclude<UserRole, 'admin'>;
const NO_GROUP = 'none';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const initials = (name: string) => name.split(/\s+/).map(n => n[0]).join('').toUpperCase().slice(0, 2);

/** Details of an account just created or given a new password, shown once so the admin can pass them on. */
interface Issued { name: string; email: string; role: ManagedRole; password: string }

export function Users() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { groups } = useDataStore();
  const accounts = useAccountStore(s => s.accounts);
  const removeAccount = useAccountStore(s => s.removeAccount);
  const me = useAuthStore(s => s.user);

  const [query, setQuery] = useState('');
  const [filterRole, setFilterRole] = useState<UserRole | 'all'>('all');
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);

  const filtered = useMemo(() => accounts.filter(u => {
    const q = query.trim().toLowerCase();
    const matches = !q || u.name.toLowerCase().includes(q) || u.email.includes(q);
    return matches && (filterRole === 'all' || u.role === filterRole);
  }), [accounts, query, filterRole]);

  const count = (r: UserRole) => accounts.filter(u => u.role === r).length;

  const roleBadge = (role: UserRole) => {
    const icon = role === 'admin' ? <Shield className="w-4 h-4" /> : role === 'teacher' ? <GraduationCap className="w-4 h-4" /> : <User className="w-4 h-4" />;
    const variant = role === 'admin' ? 'destructive' : role === 'teacher' ? 'default' : 'secondary';
    return <Badge variant={variant} className="flex items-center gap-1 w-fit">{icon}{t(`roles.${role}`)}</Badge>;
  };

  const sendWelcome = (d: Issued) => {
    navigate('/admin/email', { state: { welcome: d } });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('accounts.title')}</h1>
          <p className="text-muted-foreground mt-1">{t('accounts.subtitle')}</p>
        </div>
        <Button onClick={() => setEditing('new')}>
          <Plus className="w-4 h-4 me-2" />
          {t('accounts.add')}
        </Button>
      </div>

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
            <SelectItem value="admin">{t('roles.admin')}</SelectItem>
          </SelectContent>
        </Select>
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
                <TableHead>{t('users.group')}</TableHead>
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
                  <TableCell>{roleBadge(u.role)}</TableCell>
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
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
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
              onDone={(d) => { setEditing(null); if (d) setIssued(d); }}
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
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => { if (deleting) { removeAccount(deleting.id); toast.success(t('accounts.removed', { name: deleting.name })); } setDeleting(null); }}
            >
              {t('accounts.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={issued !== null} onOpenChange={open => !open && setIssued(null)}>
        <DialogContent className="max-w-md">
          {issued && (
            <>
              <DialogHeader>
                <DialogTitle>{t('accounts.readyTitle')}</DialogTitle>
                <DialogDescription>{t('accounts.readyText')}</DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border bg-muted/40 p-4 space-y-2 text-sm" dir="ltr">
                <div><span className="text-muted-foreground">{t('common.email')}: </span><strong>{issued.email}</strong></div>
                <div><span className="text-muted-foreground">{t('common.password')}: </span><strong className="font-mono">{issued.password}</strong></div>
              </div>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button variant="outline" onClick={() => {
                  navigator.clipboard.writeText(`${issued.email}\n${issued.password}`).then(
                    () => toast.success(t('accounts.copied')), () => toast.error(t('accounts.copyBlocked')));
                }}>
                  <Copy className="w-4 h-4 me-2" />{t('accounts.copyLogin')}
                </Button>
                <Button onClick={() => { const d = issued; setIssued(null); sendWelcome(d); }}>
                  <Send className="w-4 h-4 me-2" />{t('accounts.writeEmail')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AccountForm({ account, onDone, onCancel }: {
  account: Account | null;
  onDone: (issued: Issued | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { groups } = useDataStore();
  const { addAccount, updateAccount, emailTaken } = useAccountStore();
  const isAdmin = account?.role === 'admin';

  const [name, setName] = useState(account?.name ?? '');
  const [email, setEmail] = useState(account?.email ?? '');
  const [role, setRole] = useState<ManagedRole>(account && account.role !== 'admin' ? account.role : 'student');
  const [groupId, setGroupId] = useState(account?.groupId ?? NO_GROUP);
  const [password, setPassword] = useState(account ? '' : generatePassword());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t('accounts.errName');
    if (!EMAIL_RE.test(email.trim())) errs.email = t('accounts.errEmail');
    else if (emailTaken(email, account?.id)) errs.email = t('accounts.errTaken');
    if (!account && password.length < PASSWORD_MIN) errs.password = t('accounts.errPassword', { n: PASSWORD_MIN });
    if (account && password && password.length < PASSWORD_MIN) errs.password = t('accounts.errPassword', { n: PASSWORD_MIN });
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`acc-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      const g = role === 'student' && groupId !== NO_GROUP ? groupId : undefined;
      if (account) {
        await updateAccount(account.id, { name, email, ...(isAdmin ? {} : { role, groupId: g ?? '' }), ...(password ? { password } : {}) });
        toast.success(t('accounts.saved'));
        onDone(password && !isAdmin ? { name, email: email.trim().toLowerCase(), role, password } : null);
      } else {
        await addAccount({ name, email, role, groupId: g, password });
        toast.success(t('accounts.created', { name: name.trim() }));
        onDone({ name: name.trim(), email: email.trim().toLowerCase(), role, password });
      }
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (k: string) => errors[k] && <p id={`acc-${k}-err`} role="alert" className="text-sm text-red-600">{errors[k]}</p>;

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{account ? t('accounts.editTitle') : t('accounts.add')}</DialogTitle>
        <DialogDescription>{account ? t('accounts.editText') : t('accounts.addText')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-2">
          <Label htmlFor="acc-name">{t('users.name')}</Label>
          <Input id="acc-name" value={name} onChange={e => setName(e.target.value)} autoComplete="off"
            aria-invalid={!!errors.name} aria-describedby={errors.name ? 'acc-name-err' : undefined} />
          {fieldError('name')}
        </div>
        <div className="space-y-2">
          <Label htmlFor="acc-email">{t('common.email')}</Label>
          <Input id="acc-email" type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off"
            aria-invalid={!!errors.email} aria-describedby={errors.email ? 'acc-email-err' : undefined} />
          {fieldError('email')}
        </div>
        {!isAdmin && (
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="acc-role">{t('users.role')}</Label>
              <Select value={role} onValueChange={v => setRole(v as ManagedRole)}>
                <SelectTrigger id="acc-role"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="student">{t('roles.student')}</SelectItem>
                  <SelectItem value="teacher">{t('roles.teacher')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {role === 'student' && (
              <div className="space-y-2">
                <Label htmlFor="acc-group">{t('users.group')}</Label>
                <Select value={groupId} onValueChange={setGroupId}>
                  <SelectTrigger id="acc-group"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_GROUP}>{t('accounts.noGroup')}</SelectItem>
                    {groups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="acc-password">{account ? t('accounts.newPassword') : t('accounts.tempPassword')}</Label>
          <div className="flex gap-2">
            <Input id="acc-password" dir="ltr" className="font-mono" value={password} onChange={e => setPassword(e.target.value)}
              autoComplete="new-password" placeholder={account ? t('accounts.keepPassword') : ''}
              aria-invalid={!!errors.password} aria-describedby={errors.password ? 'acc-password-err' : undefined} />
            <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())}>
              <KeyRound className="w-4 h-4 me-2" />{t('accounts.generate')}
            </Button>
          </div>
          {fieldError('password')}
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={saving}>{account ? t('common.save') : t('common.create')}</Button>
      </DialogFooter>
    </form>
  );
}
