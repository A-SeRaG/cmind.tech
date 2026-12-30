import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { Account } from '@/store/accountStore';
import { useSchoolStore } from '@/store/schoolStore';
import { upsertLogins } from '@/lib/cloud/accountsApi';
import { generatePassword } from '@/lib/password';
import { downloadLoginsCsv, type Issued } from '@/lib/logins';
import { HoldButton } from '@/components/ui/hold-button';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Download, KeyRound, Loader2, Printer } from 'lucide-react';

type Scope = 'missing' | 'all';
interface Row extends Issued { school: string; className: string }

/**
 * Issue database logins with new passwords, for a school, a class, or everyone, and print them as
 * one sheet per class to hand out. Passwords are shown here once and never stored by the LMS.
 */
export function IssueLoginsDialog({ open, onClose, accounts, withLogin }: {
  open: boolean; onClose: () => void; accounts: Account[]; withLogin: Set<string> | null;
}) {
  return (
    <Dialog open={open} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">{open && <IssueForm accounts={accounts} withLogin={withLogin} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function IssueForm({ accounts, withLogin, onClose }: { accounts: Account[]; withLogin: Set<string> | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { schools, classes } = useSchoolStore();
  const [scope, setScope] = useState<Scope>('missing');
  const [school, setSchool] = useState('all');
  const [cls, setCls] = useState('all');
  const [role, setRole] = useState<'student' | 'teacher' | 'all'>('all');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<{ rows: Row[]; failed: number } | null>(null);

  const schoolName = (id: string) => schools.find(s => s.id === id)?.name ?? '-';
  const className = (id?: string) => {
    const c = classes.find(k => k.id === id);
    return c ? `${c.grade}${c.section}` : '-';
  };
  const picked = useMemo(() => accounts.filter(a =>
    a.role !== 'admin'
    && (role === 'all' || a.role === role)
    && (school === 'all' || a.schoolId === school)
    && (cls === 'all' || a.groupId === cls)
    && (scope === 'all' || !withLogin?.has(a.id))), [accounts, role, school, cls, scope, withLogin]);
  const resets = picked.filter(a => withLogin?.has(a.id)).length;

  const run = async () => {
    setBusy(true); setDone(0);
    const items = picked.map(a => ({ a, password: generatePassword() }));
    try {
      const res = await upsertLogins(items.map(({ a, password }) => ({ accountId: a.id, email: a.email, password })), setDone);
      const ok = new Set(res.filter(r => r.ok).map(r => r.accountId));
      const rows = items.filter(({ a }) => ok.has(a.id)).map(({ a, password }) => ({
        name: a.name, email: a.email, role: a.role as Issued['role'], password, school: schoolName(a.schoolId), className: className(a.groupId),
      }));
      rows.sort((x, y) => x.school.localeCompare(y.school) || x.className.localeCompare(y.className, undefined, { numeric: true }) || x.name.localeCompare(y.name));
      setResult({ rows, failed: items.length - rows.length });
      if (rows.length) toast.success(t('logins.issued', { count: rows.length }));
    } catch (e) {
      toast.error(`${t('logins.failed')} ${e instanceof Error ? e.message : ''}`);
    } finally { setBusy(false); }
  };

  if (result) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{t('logins.readyTitle', { count: result.rows.length })}</DialogTitle>
          <DialogDescription>{t('logins.readyText')}</DialogDescription>
        </DialogHeader>
        {result.failed > 0 && <p role="alert" className="text-sm text-red-600">{t('logins.someFailed', { count: result.failed })}</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => downloadLoginsCsv(result.rows, 'cmind-logins.csv')}><Download className="w-4 h-4 me-2" />CSV</Button>
          <Button onClick={() => printSheet()}><Printer className="w-4 h-4 me-2" />{t('logins.print')}</Button>
        </DialogFooter>
        <LoginSheet rows={result.rows} />
      </>
    );
  }

  const classOptions = classes.filter(c => school === 'all' || c.schoolId === school);
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><KeyRound className="w-5 h-5 text-primary" aria-hidden />{t('logins.title')}</DialogTitle>
        <DialogDescription>{t('logins.text')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="il-scope">{t('logins.who')}</Label>
          <NativeSelect id="il-scope" value={scope} onChange={e => setScope(e.target.value as Scope)}>
            <option value="missing">{t('logins.missing')}</option>
            <option value="all">{t('logins.everyone')}</option>
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="il-school">{t('school.school')}</Label>
          <NativeSelect id="il-school" value={school} onChange={e => { setSchool(e.target.value); setCls('all'); }}>
            <option value="all">{t('logins.allSchools')}</option>
            {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="il-class">{t('school.class')}</Label>
          <NativeSelect id="il-class" value={cls} onChange={e => setCls(e.target.value)}>
            <option value="all">{t('logins.allClasses')}</option>
            {classOptions.map(c => <option key={c.id} value={c.id}>{c.grade}{c.section}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="il-role">{t('users.role')}</Label>
          <NativeSelect id="il-role" value={role} onChange={e => setRole(e.target.value as typeof role)}>
            <option value="all">{t('logins.studentsAndTeachers')}</option>
            <option value="student">{t('roles.student')}</option>
            <option value="teacher">{t('roles.teacher')}</option>
          </NativeSelect>
        </div>
        <p role="status" className="sm:col-span-2 rounded-lg bg-muted px-3 py-2 text-sm">
          {busy ? t('logins.progress', { done, total: picked.length }) : t('logins.count', { count: picked.length })}
          {!busy && resets > 0 && <span className="block text-amber-700 dark:text-amber-300 mt-1">{t('logins.resetWarn', { count: resets })}</span>}
        </p>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button>
        {busy ? <Button disabled><Loader2 className="w-4 h-4 me-2 animate-spin" />{t('logins.working')}</Button>
          : resets > 0
            ? <HoldButton onConfirm={run}>{t('logins.resetAndIssue', { count: picked.length })}</HoldButton>
            : <Button onClick={run} disabled={!picked.length}>{t('logins.issue', { count: picked.length })}</Button>}
      </DialogFooter>
    </>
  );
}

function printSheet() {
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}

/** One printed page per class: who, email, password, where to log in. Only visible when printing. */
function LoginSheet({ rows }: { rows: Row[] }) {
  const { t, i18n } = useTranslation();
  const url = `${window.location.origin}${import.meta.env.BASE_URL}`;
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = `${r.school} · ${r.className === '-' ? t(`roles.${r.role}`) : r.className}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const date = new Intl.DateTimeFormat(i18n.language === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'long' }).format(new Date());
  return createPortal(
    <div className="print-sheet" dir={i18n.dir()}>
      {[...groups.entries()].map(([title, list]) => (
        <section key={title} className="print-page">
          <header className="print-head">
            <div>
              <p className="print-brand">CMind</p>
              <h1>{title}</h1>
              <p className="print-sub">{t('logins.sheetSub')} · {date}</p>
            </div>
            <div className="print-url"><span>{t('logins.loginAt')}</span><strong dir="ltr">{url}</strong></div>
          </header>
          <table>
            <thead><tr><th>#</th><th>{t('users.name')}</th><th>{t('users.email')}</th><th>{t('common.password')}</th></tr></thead>
            <tbody>
              {list.map((r, i) => (
                <tr key={r.email}><td>{i + 1}</td><td>{r.name}</td><td dir="ltr">{r.email}</td><td dir="ltr" className="print-pw">{r.password}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="print-note">{t(list[0]?.role === 'student' ? 'logins.sheetNote' : 'logins.sheetNoteStaff')}</p>
        </section>
      ))}
    </div>,
    document.body,
  );
}
