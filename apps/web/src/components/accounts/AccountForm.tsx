import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAccountStore, type Account } from '@/store/accountStore';
import { useSchoolStore } from '@/store/schoolStore';
import { useGradeLabel, sortByGrade } from '@/lib/schoolLabels';
import { generatePassword, PASSWORD_MIN } from '@/lib/password';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, KeyRound } from 'lucide-react';
import type { UserRole } from '@/types';
import type { Issued } from './IssuedLogin';

export type ManagedRole = Exclude<UserRole, 'admin'>;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Create or edit one account.
 * - roles: which roles this screen may hand out (a school admin can never create another admin).
 * - schoolId: when given, the account is locked to that school (school pages).
 */
export function AccountForm({ account, roles, schoolId, defaultRole, defaultClassId, onDone, onCancel }: {
  account: Account | null;
  roles: ManagedRole[];
  schoolId?: string;
  defaultRole?: ManagedRole;
  defaultClassId?: string;
  onDone: (issued: Issued | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const gradeLabel = useGradeLabel();
  const { addAccount, updateAccount, emailTaken } = useAccountStore();
  const { schools, classes } = useSchoolStore();
  const isAdmin = account?.role === 'admin';

  const [name, setName] = useState(account?.name ?? '');
  const [email, setEmail] = useState(account?.email ?? '');
  const [role, setRole] = useState<ManagedRole>(account && account.role !== 'admin' ? account.role : defaultRole ?? roles[0]);
  // With only one school there's nothing to choose: pick it.
  const [school, setSchool] = useState(schoolId ?? (account ? (account.role !== 'admin' ? account.schoolId ?? '' : '') : schools.length === 1 ? schools[0].id : ''));
  const [classId, setClassId] = useState(account?.groupId ?? defaultClassId ?? '');
  const [password, setPassword] = useState(account ? '' : generatePassword());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const schoolClasses = sortByGrade(classes.filter(c => c.schoolId === school));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t('accounts.errName');
    if (!EMAIL_RE.test(email.trim())) errs.email = t('accounts.errEmail');
    else if (emailTaken(email, account?.id)) errs.email = t('accounts.errTaken');
    if (!isAdmin && !school) errs.school = schools.length ? t(`accounts.errSchool_${role}`, { defaultValue: t('accounts.errSchool') }) : t('school.needSchoolFirst');
    if ((!account || password) && password.length < PASSWORD_MIN) errs.password = t('accounts.errPassword', { n: PASSWORD_MIN });
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = document.getElementById(`acc-${Object.keys(errs)[0]}`);
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      first?.focus();
      return;
    }

    setSaving(true);
    try {
      const groupId = role === 'student' ? classId : '';
      const cleanEmail = email.trim().toLowerCase();
      if (account) {
        await updateAccount(account.id, { name, email, ...(isAdmin ? {} : { role, schoolId: school, groupId }), ...(password ? { password } : {}) });
        toast.success(t('accounts.saved'));
        onDone(password && !isAdmin ? { name: name.trim(), email: cleanEmail, role, password } : null);
      } else {
        await addAccount({ name, email, role, schoolId: school, groupId, password });
        toast.success(t('accounts.created', { name: name.trim() }));
        onDone({ name: name.trim(), email: cleanEmail, role, password });
      }
    } catch (e) {
      console.error(e);
      const msg = e instanceof Error ? e.message : '';
      toast.error(msg === 'connect' ? t('logins.needDb') : `${t('accounts.saveFailed')}${msg ? ` (${msg})` : ''}`);
    } finally {
      setSaving(false);
    }
  };

  const err = (k: string) => errors[k] && <p id={`acc-${k}-err`} role="alert" className="text-sm text-red-600">{errors[k]}</p>;
  const aria = (k: string) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `acc-${k}-err` : undefined });

  return (
    <form onSubmit={submit} noValidate>
      <DialogHeader>
        <DialogTitle>{account ? t('accounts.editTitle') : t('accounts.add')}</DialogTitle>
        <DialogDescription>{account ? t('accounts.editText') : t('accounts.addText')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-2">
          <Label htmlFor="acc-name">{t('users.name')}</Label>
          <Input id="acc-name" value={name} onChange={e => setName(e.target.value)} autoComplete="off" {...aria('name')} />
          {err('name')}
        </div>
        <div className="space-y-2">
          <Label htmlFor="acc-email">{t('common.email')}</Label>
          <Input id="acc-email" type="email" dir="ltr" value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" {...aria('email')} />
          {err('email')}
        </div>
        {!isAdmin && (
          <div className="grid gap-4 sm:grid-cols-2">
            {roles.length > 1 && (
              <div className="space-y-2">
                <Label htmlFor="acc-role">{t('users.role')}</Label>
                <NativeSelect id="acc-role" value={role} onChange={e => setRole(e.target.value as ManagedRole)}>
                  {roles.map(r => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
                </NativeSelect>
              </div>
            )}
            {!schoolId && (
              <div className="space-y-2">
                <Label htmlFor="acc-school">{t('school.school')}</Label>
                <NativeSelect id="acc-school" value={school} onChange={e => { setSchool(e.target.value); setClassId(''); }} {...aria('school')}>
                  <option value="">{t('school.pickSchool')}</option>
                  {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </NativeSelect>
                {err('school')}
              </div>
            )}
            {role === 'student' && (
              <div className="space-y-2">
                <Label htmlFor="acc-class">{t('school.class')}</Label>
                <NativeSelect id="acc-class" value={classId} onChange={e => setClassId(e.target.value)} disabled={!school}>
                  <option value="">{t('accounts.noGroup')}</option>
                  {schoolClasses.map(c => <option key={c.id} value={c.id}>{gradeLabel(c.grade)} {c.section}</option>)}
                </NativeSelect>
              </div>
            )}
          </div>
        )}
        {!isAdmin && !schoolId && schools.length === 0 && (
          <p className="text-sm text-muted-foreground">{t('school.needSchoolFirst')}</p>
        )}
        <div className="space-y-2">
          <Label htmlFor="acc-password">{account ? t('accounts.newPassword') : t('accounts.tempPassword')}</Label>
          <div className="flex gap-2">
            <Input id="acc-password" dir="ltr" className="font-mono" value={password} onChange={e => setPassword(e.target.value)}
              autoComplete="new-password" placeholder={account ? t('accounts.keepPassword') : ''} {...aria('password')} />
            <Button type="button" variant="outline" onClick={() => setPassword(generatePassword())}>
              <KeyRound className="w-4 h-4 me-2" />{t('accounts.generate')}
            </Button>
          </div>
          {err('password')}
        </div>
      </div>
      {Object.keys(errors).length > 0 && (
        <p role="alert" className="mt-4 rounded-lg border border-red-500/40 bg-red-500/5 px-3 py-2 text-sm text-red-600">
          {t('accounts.fixErrors')} {Object.values(errors).join(' ')}
        </p>
      )}
      <DialogFooter className="mt-4">
        <Button type="button" variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={saving} aria-busy={saving}>
          {saving && <Loader2 className="w-4 h-4 me-2 animate-spin" aria-hidden />}
          {saving ? t('accounts.saving') : account ? t('common.save') : t('common.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}
