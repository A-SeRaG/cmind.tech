import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useFinanceStore, DEPOSIT_CATEGORIES, WITHDRAW_CATEGORIES, type Transaction } from '@/store/financeStore';
import { capital } from '@/lib/finance';
import { todayIso } from '@/lib/tasks';
import { useMoney } from '@/lib/scheduleLabels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';

export type TxPreset = Partial<Pick<Transaction, 'type' | 'amount' | 'category' | 'note'>>;

/** Record money coming in (deposit) or going out (withdraw). */
export function TransactionForm({ preset, onDone }: { preset?: TxPreset; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const user = useAuthStore(s => s.user)!;
  const { transactions, addTransaction } = useFinanceStore();
  const [type, setType] = useState<Transaction['type']>(preset?.type ?? 'deposit');
  const [amount, setAmount] = useState(preset?.amount ? String(preset.amount) : '');
  const [date, setDate] = useState(todayIso());
  const [category, setCategory] = useState(preset?.category ?? '');
  const [note, setNote] = useState(preset?.note ?? '');
  const [error, setError] = useState('');

  const cats = type === 'deposit' ? DEPOSIT_CATEGORIES : WITHDRAW_CATEGORIES;
  const value = Number(amount);
  const balance = capital(transactions);
  const goesNegative = type === 'withdraw' && value > 0 && value > balance;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(value > 0)) { setError(t('fin.errAmount')); document.getElementById('tx-amount')?.focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError(t('fin.errDate')); return; }
    addTransaction({ type, amount: value, date, category: category || cats[cats.length - 1], note: note.trim(), createdBy: user.id });
    toast.success(type === 'deposit' ? t('fin.deposited', { amount: money(value) }) : t('fin.withdrawn', { amount: money(value) }));
    onDone();
  };

  return (
    <form noValidate onSubmit={submit}>
      <DialogHeader>
        <DialogTitle>{t('fin.newTx')}</DialogTitle>
        <DialogDescription>{t('fin.balanceNow', { amount: money(balance) })}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <fieldset className="sm:col-span-2">
          <legend className="sr-only">{t('fin.type')}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['deposit', 'withdraw'] as const).map(k => (
              <button key={k} type="button" aria-pressed={type === k} onClick={() => { setType(k); setCategory(''); }}
                className={`flex items-center justify-center gap-2 h-11 rounded-lg border text-sm font-medium transition-colors ${type === k ? 'bg-primary text-primary-foreground border-primary' : 'hover:bg-accent'}`}>
                {k === 'deposit' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}{t(`fin.${k}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="tx-amount">{t('fin.amount')}</Label>
          <Input id="tx-amount" type="number" min={0} step="0.01" inputMode="decimal" dir="ltr" value={amount} autoFocus
            onChange={e => { setAmount(e.target.value); setError(''); }} aria-invalid={!!error} aria-describedby={error ? 'tx-err' : undefined} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tx-date">{t('fin.date')}</Label>
          <Input id="tx-date" type="date" dir="ltr" value={date} onChange={e => setDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tx-cat">{t('fin.category')}</Label>
          <NativeSelect id="tx-cat" value={category || cats[0]} onChange={e => setCategory(e.target.value)}>
            {cats.map(c => <option key={c} value={c}>{t(`fin.cat.${c}`)}</option>)}
          </NativeSelect>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tx-note">{t('fin.note')}</Label>
          <Input id="tx-note" value={note} onChange={e => setNote(e.target.value)} autoComplete="off" />
        </div>
        {error && <p id="tx-err" role="alert" className="sm:col-span-2 text-sm text-red-600">{error}</p>}
        {goesNegative && <p role="status" className="sm:col-span-2 text-sm text-amber-700 dark:text-amber-300">{t('fin.goesNegative', { amount: money(balance - value) })}</p>}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit">{t(`fin.save_${type}`)}</Button>
      </DialogFooter>
    </form>
  );
}
