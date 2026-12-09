import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useLedgerStore, type Txn } from '@/store/ledgerStore';
import { cashBalance } from '@/lib/ledger';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Record that a due entry was paid: how much, when, how, by whom, where and the receipt number. */
export function SettleDialog({ txn, onClose }: { txn: Txn | null; onClose: () => void }) {
  return (
    <Dialog open={!!txn} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-xl">{txn && <SettleForm key={txn.id} txn={txn} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function SettleForm({ txn, onDone }: { txn: Txn; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const user = useAuthStore(s => s.user)!;
  const { settings, txns, contracts, settle } = useLedgerStore();
  const incoming = txn.type === 'in';
  const who = txn.schoolName || contracts.find(c => c.id === txn.contractId)?.school || '';
  const [amount, setAmount] = useState(String(txn.amount));
  const [paidDate, setPaidDate] = useState(todayIso());
  const [method, setMethod] = useState(txn.method || settings.methods[0] || 'cash');
  const [paidBy, setPaidBy] = useState(txn.paidBy || (incoming ? who : ''));
  const [paidTo, setPaidTo] = useState(txn.paidTo || (incoming ? settings.companyName : ''));
  const [place, setPlace] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const value = Number(amount);
  const partial = value > 0 && value < txn.amount;
  const cash = cashBalance(settings, txns);
  const after = value > 0 ? cash + (incoming ? value : -value) : cash;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(value > 0) || value > txn.amount) { setError(t('ledger.errPayAmount', { max: money(txn.amount) })); document.getElementById('st-amount')?.focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidDate)) { setError(t('ledger.errDate')); return; }
    if (!paidBy.trim()) { setError(t('ledger.errPaidBy')); document.getElementById('st-by')?.focus(); return; }
    const id = settle(txn.id, { amount: value, paidDate, method, paidBy, paidTo, place, reference, note }, user.id);
    if (!id) { setError(t('ledger.errPayAmount', { max: money(txn.amount) })); return; }
    toast.success(partial ? t('ledger.partPaid', { amount: money(value), left: money(txn.amount - value) }) : t('ledger.settled'));
    onDone();
  };

  return (
    <form noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t(incoming ? 'ledger.recordReceipt' : 'ledger.recordPayment')}</DialogTitle>
        <DialogDescription>
          {txn.title || L.cat(txn.category)} · {t('ledger.dueAmount')}: <span className="tabular-nums">{money(txn.amount)}</span> · {L.date(txn.date)}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="st-amount">{t('ledger.amountPaid')}</Label>
          <Input id="st-amount" type="number" min={0} max={txn.amount} step="0.01" inputMode="decimal" dir="ltr" value={amount} autoFocus
            onChange={e => { setAmount(e.target.value); setError(''); }} aria-invalid={!!error} aria-describedby="st-help" />
          <p id="st-help" className="text-xs text-muted-foreground">
            {partial ? t('ledger.partHelp', { left: money(txn.amount - value) }) : t('ledger.fullHelp')}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-date">{t('ledger.paidDate')}</Label>
          <Input id="st-date" type="date" dir="ltr" value={paidDate} onChange={e => setPaidDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-by">{t('ledger.paidBy')}</Label>
          <Input id="st-by" value={paidBy} onChange={e => { setPaidBy(e.target.value); setError(''); }} autoComplete="off" placeholder={t(incoming ? 'ledger.paidByPhIn' : 'ledger.paidByPhOut')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-to">{t('ledger.paidTo')}</Label>
          <Input id="st-to" value={paidTo} onChange={e => setPaidTo(e.target.value)} autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-method">{t('ledger.methodField')}</Label>
          <NativeSelect id="st-method" value={method} onChange={e => setMethod(e.target.value)}>
            {settings.methods.map(m => <option key={m} value={m}>{L.method(m)}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-place">{t('ledger.place')}</Label>
          <Input id="st-place" value={place} onChange={e => setPlace(e.target.value)} autoComplete="off" placeholder={t('ledger.placePh')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-ref">{t('ledger.reference')}</Label>
          <Input id="st-ref" value={reference} onChange={e => setReference(e.target.value)} autoComplete="off" dir="auto" placeholder={t('ledger.referencePh')} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-note">{t('ledger.note')}</Label>
          <Input id="st-note" value={note} onChange={e => setNote(e.target.value)} autoComplete="off" />
        </div>
        {error && <p role="alert" className="sm:col-span-2 text-sm text-red-600">{error}</p>}
        <p role="status" className="sm:col-span-2 rounded-lg bg-muted px-3 py-2 text-sm">
          {t('ledger.cashChange', { now: money(cash), after: money(after) })}
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit">{partial ? t('ledger.savePart') : t('ledger.saveFull')}</Button>
      </DialogFooter>
    </form>
  );
}
