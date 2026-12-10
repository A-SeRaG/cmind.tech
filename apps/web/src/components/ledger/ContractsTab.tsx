import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useLedgerStore, type Contract, type Txn } from '@/store/ledgerStore';
import { useSchoolStore } from '@/store/schoolStore';
import { useAccountStore } from '@/store/accountStore';
import { contractStatus } from '@/lib/ledger';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { SettleDialog } from './SettleDialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Check, ChevronDown, ChevronUp, Edit, FileSignature, Plus, Split, Trash2 } from 'lucide-react';

export function ContractsTab() {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const { txns, contracts, visits, removeContract } = useLedgerStore();
  const accounts = useAccountStore(s => s.accounts);
  const [editing, setEditing] = useState<Contract | 'new' | null>(null);
  const [splitting, setSplitting] = useState<Contract | null>(null);
  const [deleting, setDeleting] = useState<Contract | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [paying, setPaying] = useState<Txn | null>(null);

  const instructorsAt = (c: Contract) => {
    if (!c.schoolId) return [];
    const ids = new Set([
      ...accounts.filter(a => a.role === 'teacher' && a.schoolId === c.schoolId).map(a => a.id),
      ...visits.filter(v => v.schoolId === c.schoolId).map(v => v.teacherId),
    ]);
    return accounts.filter(a => ids.has(a.id)).map(a => a.name);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center gap-3">
        <p className="text-sm text-muted-foreground">{t('ledger.contractsText')}</p>
        <Button onClick={() => setEditing('new')}><Plus className="w-4 h-4 me-2" />{t('ledger.newContract')}</Button>
      </div>
      {contracts.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground"><FileSignature className="w-8 h-8 mx-auto mb-3 text-primary" />{t('ledger.noContracts')}</CardContent></Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 stagger">
          {[...contracts].sort((a, b) => b.start.localeCompare(a.start)).map(c => {
            const s = contractStatus(c, txns);
            const installments = txns.filter(x => x.contractId === c.id && x.type === 'in').sort((a, b) => a.date.localeCompare(b.date));
            const people = instructorsAt(c);
            const expanded = open === c.id;
            return (
              <Card key={c.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <CardTitle className="text-lg truncate">{c.school}</CardTitle>
                      <CardDescription>
                        {[c.number && `#${c.number}`, c.service, c.start && c.end ? `${L.date(c.start)} – ${L.date(c.end)}` : ''].filter(Boolean).join(' · ')}
                      </CardDescription>
                    </div>
                    <div className="flex shrink-0">
                      <Button variant="ghost" size="icon" onClick={() => setEditing(c)} aria-label={`${t('common.edit')} ${c.school}`}><Edit className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDeleting(c)} aria-label={`${t('common.delete')} ${c.school}`}><Trash2 className="w-4 h-4" /></Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1.5">
                      <span>{t('ledger.collectedOf', { collected: money(s.collected), value: money(c.value) })}</span>
                      <span className="tabular-nums text-muted-foreground">{c.value ? Math.round((s.collected / c.value) * 100) : 0}%</span>
                    </div>
                    <Progress value={c.value ? Math.min(100, (s.collected / c.value) * 100) : 0} className="h-2" aria-label={t('ledger.collected')} />
                  </div>
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                    <div><dt className="text-muted-foreground text-xs">{t('ledger.stillOwed')}</dt><dd className="tabular-nums font-medium">{money(s.stillOwed)}</dd></div>
                    <div><dt className="text-muted-foreground text-xs">{t('ledger.costs')}</dt><dd className="tabular-nums font-medium">{money(s.costs)}</dd></div>
                    <div><dt className="text-muted-foreground text-xs">{t('ledger.expectedProfit')}</dt><dd className={`tabular-nums font-medium ${s.expectedProfit < 0 ? 'text-red-600' : ''}`}>{money(s.expectedProfit)}</dd></div>
                    <div><dt className="text-muted-foreground text-xs">{t('ledger.overdueCount')}</dt><dd className={`font-medium ${s.overdue ? 'text-red-600' : ''}`}>{s.overdue}</dd></div>
                  </dl>
                  {s.unscheduled > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{t('ledger.unscheduled', { amount: money(s.unscheduled) })}</p>}
                  <p className="text-sm"><span className="text-muted-foreground">{t('ledger.instructors')}: </span>{people.length ? people.join('، ') : '-'}</p>
                  {(c.contact || c.phone) && <p className="text-sm"><span className="text-muted-foreground">{t('ledger.contact')}: </span>{c.contact} {c.phone && <span dir="ltr">{c.phone}</span>}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setSplitting(c)} disabled={s.unscheduled <= 0}><Split className="w-4 h-4 me-1.5" />{t('ledger.splitInstallments')}</Button>
                    {installments.length > 0 && (
                      <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : c.id)}>
                        {expanded ? <ChevronUp className="w-4 h-4 me-1" /> : <ChevronDown className="w-4 h-4 me-1" />}{t('ledger.installmentsN', { count: installments.length })}
                      </Button>
                    )}
                  </div>
                  {expanded && (
                    <ul className="divide-y rounded-lg border text-sm">
                      {installments.map(x => (
                        <li key={x.id} className="flex items-center gap-3 px-3 py-2">
                          <span className="flex-1">{L.date(x.date)}</span>
                          <span className="tabular-nums">{money(x.amount)}</span>
                          {x.status === 'paid'
                            ? <span className="text-xs text-primary w-24 text-end">{t('ledger.paid')}</span>
                            : <Button size="sm" variant="ghost" className="h-7 w-24" onClick={() => setPaying(x)}><Check className="w-3.5 h-3.5 me-1" />{t('ledger.settle')}</Button>}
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
      <SettleDialog txn={paying} onClose={() => setPaying(null)} />
      <Dialog open={editing !== null} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">{editing !== null && <ContractForm value={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}</DialogContent>
      </Dialog>
      <Dialog open={!!splitting} onOpenChange={o => !o && setSplitting(null)}>
        <DialogContent className="max-w-md">{splitting && <InstallmentsForm contract={splitting} onDone={() => setSplitting(null)} />}</DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('ledger.deleteContract', { name: deleting?.school })}</AlertDialogTitle>
            <AlertDialogDescription>{t('ledger.deleteContractText')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => { if (deleting) { removeContract(deleting.id); toast.success(t('ledger.deleted')); } setDeleting(null); }}>{t('accounts.remove')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ContractForm({ value, onDone }: { value: Contract | null; onDone: () => void }) {
  const { t } = useTranslation();
  const { addContract, updateContract } = useLedgerStore();
  const schools = useSchoolStore(s => s.schools);
  const [v, setV] = useState<Omit<Contract, 'id' | 'createdAt'>>(value ?? {
    schoolId: '', school: '', number: '', value: 0, service: '', start: todayIso(), end: '', contact: '', phone: '', notes: '',
  });
  const [amount, setAmount] = useState(value ? String(value.value) : '');
  const [error, setError] = useState('');
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV(p => ({ ...p, [k]: val }));
  const field = (k: 'number' | 'service' | 'contact' | 'phone', ltr = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`cf-${k}`}>{t(`ledger.cf.${k}`)}</Label>
      <Input id={`cf-${k}`} dir={ltr ? 'ltr' : undefined} value={v[k]} onChange={e => set(k, e.target.value)} autoComplete="off" />
    </div>
  );

  return (
    <form noValidate onSubmit={e => {
      e.preventDefault();
      const n = Number(amount);
      if (!v.school.trim()) { setError(t('ledger.errSchool')); return; }
      if (!(n > 0)) { setError(t('ledger.errAmount')); return; }
      if (v.end && v.start && v.end < v.start) { setError(t('ledger.errDates')); return; }
      const data = { ...v, school: v.school.trim(), value: n, schoolId: v.schoolId || undefined };
      if (value) updateContract(value.id, data); else addContract(data);
      toast.success(t('accounts.saved'));
      onDone();
    }}>
      <DialogHeader>
        <DialogTitle>{value ? t('ledger.editContract') : t('ledger.newContract')}</DialogTitle>
        <DialogDescription>{t('ledger.contractFormText')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cf-lms">{t('ledger.cf.lmsSchool')}</Label>
          <NativeSelect id="cf-lms" value={v.schoolId ?? ''}
            onChange={e => { const s = schools.find(x => x.id === e.target.value); setV(p => ({ ...p, schoolId: e.target.value, school: s?.name ?? p.school })); }}>
            <option value="">{t('ledger.cf.notOnPlatform')}</option>
            {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-school">{t('ledger.cf.school')}</Label>
          <Input id="cf-school" value={v.school} onChange={e => set('school', e.target.value)} autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cf-value">{t('ledger.cf.value')}</Label>
          <Input id="cf-value" type="number" min={0} inputMode="decimal" dir="ltr" value={amount} onChange={e => setAmount(e.target.value)} />
        </div>
        {field('number', true)}
        {field('service')}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5"><Label htmlFor="cf-start">{t('ledger.cf.start')}</Label><Input id="cf-start" type="date" dir="ltr" value={v.start} onChange={e => set('start', e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="cf-end">{t('ledger.cf.end')}</Label><Input id="cf-end" type="date" dir="ltr" value={v.end} onChange={e => set('end', e.target.value)} /></div>
        </div>
        {field('contact')}
        {field('phone', true)}
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="cf-notes">{t('ledger.cf.notes')}</Label>
          <Textarea id="cf-notes" rows={2} value={v.notes} onChange={e => set('notes', e.target.value)} />
        </div>
        {error && <p role="alert" className="sm:col-span-2 text-sm text-red-600">{error}</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit">{t('common.save')}</Button>
      </DialogFooter>
    </form>
  );
}

function InstallmentsForm({ contract, onDone }: { contract: Contract; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const user = useAuthStore(s => s.user)!;
  const { txns, addInstallments } = useLedgerStore();
  const left = contractStatus(contract, txns).unscheduled;
  const [count, setCount] = useState('3');
  const [first, setFirst] = useState(contract.start || todayIso());
  const n = Math.max(1, Math.min(24, Math.floor(Number(count) || 1)));
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const made = addInstallments(contract.id, left, n, first, user.id);
      toast.success(t('ledger.installmentsMade', { count: made }));
      onDone();
    }}>
      <DialogHeader>
        <DialogTitle>{t('ledger.splitInstallments')}</DialogTitle>
        <DialogDescription>{t('ledger.splitText', { amount: money(left) })}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="if-n">{t('ledger.howMany')}</Label><Input id="if-n" type="number" min={1} max={24} inputMode="numeric" dir="ltr" value={count} onChange={e => setCount(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="if-first">{t('ledger.firstDue')}</Label><Input id="if-first" type="date" dir="ltr" value={first} onChange={e => setFirst(e.target.value)} /></div>
        <p className="col-span-2 text-sm rounded-lg bg-muted/50 p-3" role="status">{t('ledger.splitPreview', { count: n, each: money(Math.floor((left / n) * 100) / 100) })}</p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit">{t('ledger.createInstallments')}</Button>
      </DialogFooter>
    </form>
  );
}
