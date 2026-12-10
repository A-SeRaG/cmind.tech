import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useLedgerStore, type Txn, type TxStatus, type TxType } from '@/store/ledgerStore';
import { useSchoolStore } from '@/store/schoolStore';
import { cashBalance, groupOf } from '@/lib/ledger';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';

export type TxnPreset = Partial<Pick<Txn, 'type' | 'amount' | 'category' | 'note' | 'status' | 'contractId' | 'schoolId' | 'title' | 'paidBy' | 'paidTo'>>;

/** Add or edit an income or expense entry, paid now or still due. */
export function TxnForm({ value, preset, onDone }: { value?: Txn | null; preset?: TxnPreset; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const user = useAuthStore(s => s.user)!;
  const { settings, txns, contracts, addTxn, updateTxn } = useLedgerStore();
  const schools = useSchoolStore(s => s.schools);
  const start = value ?? preset ?? {};
  const [type, setType] = useState<TxType>(start.type ?? 'in');
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : '');
  const [date, setDate] = useState(value?.date ?? todayIso());
  const [status, setStatus] = useState<TxStatus>(start.status ?? 'paid');
  const [paidDate, setPaidDate] = useState(value?.paidDate ?? todayIso());
  const [category, setCategory] = useState(start.category ?? '');
  const [method, setMethod] = useState(value?.method ?? settings.methods[0] ?? 'cash');
  const [contractId, setContractId] = useState(start.contractId ?? '');
  const [schoolId, setSchoolId] = useState(start.schoolId ?? '');
  const [note, setNote] = useState(start.note ?? '');
  const [title, setTitle] = useState(start.title ?? (value ? L.cat(value.category) : ''));
  const [description, setDescription] = useState(value?.description ?? '');
  const [paidBy, setPaidBy] = useState(start.paidBy ?? '');
  const [paidTo, setPaidTo] = useState(start.paidTo ?? '');
  const [place, setPlace] = useState(value?.place ?? '');
  const [reference, setReference] = useState(value?.reference ?? '');
  const [error, setError] = useState('');

  const outCats = [...settings.groups.direct, ...settings.groups.operating, ...settings.groups.asset];
  const cats = type === 'in' ? settings.catsIn : outCats;
  const cat = category && cats.includes(category) ? category : cats[0];
  const value_ = Number(amount);
  const balance = cashBalance(settings, txns);
  const negative = type === 'out' && status === 'paid' && !value && value_ > balance;
  const locked = !!value?.payoutId;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError(t('ledger.errTitle')); document.getElementById('lx-title')?.focus(); return; }
    if (!(value_ > 0)) { setError(t('ledger.errAmount')); document.getElementById('lx-amount')?.focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError(t('ledger.errDate')); return; }
    const c = contracts.find(x => x.id === contractId);
    const data = {
      type, amount: value_, date, status, paidDate: status === 'paid' ? paidDate || date : undefined, category: cat, method,
      contractId: contractId || undefined, schoolId: c?.schoolId || schoolId || undefined, note: note.trim(),
      title: title.trim(), description: description.trim(), paidBy: paidBy.trim(), paidTo: paidTo.trim(),
      place: status === 'paid' ? place.trim() : '', reference: status === 'paid' ? reference.trim() : '',
    };
    if (value) { updateTxn(value.id, { ...data, ...(value.status === 'due' && status === 'paid' ? { settledBy: user.id, settledAt: new Date().toISOString() } : {}) }); toast.success(t('accounts.saved')); }
    else { addTxn({ ...data, createdBy: user.id, ...(status === 'paid' ? { settledBy: user.id, settledAt: new Date().toISOString() } : {}) }); toast.success(t(type === 'in' ? 'ledger.addedIn' : 'ledger.addedOut', { amount: money(value_) })); }
    onDone();
  };

  return (
    <form noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{value ? t('ledger.editTxn') : t('ledger.newTxn')}</DialogTitle>
        <DialogDescription>{locked ? t('ledger.fromPayout') : t('ledger.cashNow', { amount: money(balance) })}</DialogDescription>
      </DialogHeader>
      <fieldset disabled={locked} className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="sm:col-span-2 grid grid-cols-2 gap-2" role="group" aria-label={t('ledger.type')}>
          {(['in', 'out'] as const).map(k => (
            <button key={k} type="button" aria-pressed={type === k} onClick={() => { setType(k); setCategory(''); }}
              className={`flex items-center justify-center gap-2 h-11 rounded-lg border text-sm font-medium transition-colors ${type === k ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-accent'}`}>
              {k === 'in' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}{t(`ledger.${k}`)}
            </button>
          ))}
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lx-title">{t('ledger.titleField')}</Label>
          <Input id="lx-title" value={title} onChange={e => { setTitle(e.target.value); setError(''); }} autoComplete="off" autoFocus={!value}
            placeholder={t(type === 'in' ? 'ledger.titlePhIn' : 'ledger.titlePhOut')} aria-invalid={!!error && !title.trim()} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lx-desc">{t('ledger.description')}</Label>
          <Textarea id="lx-desc" rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder={t('ledger.descriptionPh')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lx-amount">{t('ledger.amount')}</Label>
          <Input id="lx-amount" type="number" min={0} step="0.01" inputMode="decimal" dir="ltr" value={amount}
            onChange={e => { setAmount(e.target.value); setError(''); }} aria-invalid={!!error} aria-describedby={error ? 'lx-err' : undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lx-cat">{t('ledger.category')}</Label>
          <NativeSelect id="lx-cat" value={cat} onChange={e => setCategory(e.target.value)}>
            {type === 'in' ? cats.map(c => <option key={c} value={c}>{L.cat(c)}{settings.nonRevenue.includes(c) ? ` (${t('ledger.notRevenue')})` : ''}</option>) : (
              (['direct', 'operating', 'asset'] as const).map(g => (
                <optgroup key={g} label={t(`ledger.group.${g}`)}>
                  {settings.groups[g].map(c => <option key={c} value={c}>{L.cat(c)}</option>)}
                </optgroup>
              ))
            )}
          </NativeSelect>
          {type === 'out' && <p className="text-xs text-muted-foreground">{t(`ledger.group.${groupOf(settings, cat)}`)}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lx-date">{t('ledger.date')}</Label>
          <Input id="lx-date" type="date" dir="ltr" value={date} onChange={e => setDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lx-status">{t('ledger.status')}</Label>
          <NativeSelect id="lx-status" value={status} onChange={e => setStatus(e.target.value as TxStatus)}>
            <option value="paid">{t('ledger.paid')}</option>
            <option value="due">{t(type === 'in' ? 'ledger.dueIn' : 'ledger.dueOut')}</option>
          </NativeSelect>
        </div>
        {status === 'paid' && (
          <div className="space-y-1.5">
            <Label htmlFor="lx-paid">{t('ledger.paidDate')}</Label>
            <Input id="lx-paid" type="date" dir="ltr" value={paidDate} onChange={e => setPaidDate(e.target.value)} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="lx-method">{t('ledger.methodField')}</Label>
          <NativeSelect id="lx-method" value={method} onChange={e => setMethod(e.target.value)}>
            {settings.methods.map(m => <option key={m} value={m}>{L.method(m)}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lx-by">{t('ledger.paidBy')}</Label>
          <Input id="lx-by" value={paidBy} onChange={e => setPaidBy(e.target.value)} autoComplete="off" placeholder={t(type === 'in' ? 'ledger.paidByPhIn' : 'ledger.paidByPhOut')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lx-to">{t('ledger.paidTo')}</Label>
          <Input id="lx-to" value={paidTo} onChange={e => setPaidTo(e.target.value)} autoComplete="off" placeholder={t(type === 'in' ? 'ledger.paidToPhIn' : 'ledger.paidToPhOut')} />
        </div>
        {status === 'paid' && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="lx-place">{t('ledger.place')}</Label>
              <Input id="lx-place" value={place} onChange={e => setPlace(e.target.value)} autoComplete="off" placeholder={t('ledger.placePh')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lx-ref">{t('ledger.reference')}</Label>
              <Input id="lx-ref" value={reference} onChange={e => setReference(e.target.value)} autoComplete="off" dir="auto" placeholder={t('ledger.referencePh')} />
            </div>
          </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="lx-contract">{t('ledger.contract')}</Label>
          <NativeSelect id="lx-contract" value={contractId} onChange={e => setContractId(e.target.value)}>
            <option value="">{t('ledger.noContract')}</option>
            {contracts.map(c => <option key={c.id} value={c.id}>{c.school}{c.number ? ` · ${c.number}` : ''}</option>)}
          </NativeSelect>
        </div>
        {!contractId && schools.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="lx-school">{t('school.school')}</Label>
            <NativeSelect id="lx-school" value={schoolId} onChange={e => setSchoolId(e.target.value)}>
              <option value="">{t('ledger.noSchool')}</option>
              {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </NativeSelect>
          </div>
        )}
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="lx-note">{t('ledger.note')}</Label>
          <Input id="lx-note" value={note} onChange={e => setNote(e.target.value)} autoComplete="off" />
        </div>
        {error && <p id="lx-err" role="alert" className="sm:col-span-2 text-sm text-red-600">{error}</p>}
        {negative && <p role="status" className="sm:col-span-2 text-sm text-amber-700 dark:text-amber-300">{t('ledger.goesNegative', { amount: money(balance - value_) })}</p>}
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{locked ? t('common.close') : t('common.cancel')}</Button>
        {!locked && <Button type="submit">{t('common.save')}</Button>}
      </DialogFooter>
    </form>
  );
}
