import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useLedgerStore, type Fund } from '@/store/ledgerStore';
import { fundBalances } from '@/lib/ledger';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { AlertTriangle, ArrowRight, Trash2 } from 'lucide-react';

const FUNDS: Fund[] = ['profit', 'asset', 'retained'];

export function FundsTab() {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const { settings, txns, transfers, addTransfer, removeTransfer } = useLedgerStore();
  const b = fundBalances(settings, txns, transfers);
  const [from, setFrom] = useState<Fund>('profit');
  const [to, setTo] = useState<Fund>('asset');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3 stagger">
        {FUNDS.map(f => (
          <Card key={f}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{t(`ledger.fund.${f}`)}</p>
              <p className={`text-2xl font-bold mt-1 tabular-nums ${b[f] < 0 ? 'text-red-600' : ''}`}>{money(b[f])}</p>
              <p className="text-xs text-muted-foreground mt-1">{t(`ledger.fundText.${f}`)}</p>
              {f === 'asset' && b.asset < 0 && <p className="text-xs text-red-600 mt-2 flex gap-1"><AlertTriangle className="w-3.5 h-3.5 shrink-0" />{t('ledger.assetNegative')}</p>}
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">{t('ledger.transfer')}</CardTitle><CardDescription>{t('ledger.transferText')}</CardDescription></CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-6 items-end" noValidate onSubmit={e => {
            e.preventDefault();
            const n = Number(amount);
            if (from === to) { setError(t('ledger.errSameFund')); return; }
            if (!(n > 0)) { setError(t('ledger.errAmount')); return; }
            addTransfer({ from, to, amount: n, date, note: note.trim() });
            if (n > b[from]) toast.warning(t('ledger.fundBelowZero', { fund: t(`ledger.fund.${from}`) })); else toast.success(t('ledger.transferred'));
            setAmount(''); setNote(''); setError('');
          }}>
            <div className="space-y-1.5"><Label htmlFor="ft-from">{t('ledger.from')}</Label>
              <NativeSelect id="ft-from" value={from} onChange={e => setFrom(e.target.value as Fund)}>{FUNDS.map(f => <option key={f} value={f}>{t(`ledger.fund.${f}`)}</option>)}</NativeSelect></div>
            <div className="space-y-1.5"><Label htmlFor="ft-to">{t('ledger.to')}</Label>
              <NativeSelect id="ft-to" value={to} onChange={e => setTo(e.target.value as Fund)}>{FUNDS.map(f => <option key={f} value={f}>{t(`ledger.fund.${f}`)}</option>)}</NativeSelect></div>
            <div className="space-y-1.5"><Label htmlFor="ft-amount">{t('ledger.amount')}</Label><Input id="ft-amount" type="number" min={0} dir="ltr" value={amount} onChange={e => setAmount(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="ft-date">{t('ledger.date')}</Label><Input id="ft-date" type="date" dir="ltr" value={date} onChange={e => setDate(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="ft-note">{t('ledger.note')}</Label><Input id="ft-note" value={note} onChange={e => setNote(e.target.value)} /></div>
            <Button type="submit">{t('ledger.doTransfer')}</Button>
            {error && <p role="alert" className="sm:col-span-6 text-sm text-red-600">{error}</p>}
          </form>
        </CardContent>
      </Card>
      {transfers.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{t('ledger.transferHistory')}</CardTitle></CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {[...transfers].sort((a, b2) => b2.date.localeCompare(a.date)).map(x => (
                <li key={x.id} className="flex items-center gap-3 py-2">
                  <span className="flex-1">{L.date(x.date)} · {t(`ledger.fund.${x.from}`)} <ArrowRight className="w-3.5 h-3.5 inline rtl:rotate-180" aria-label={t('ledger.to')} /> {t(`ledger.fund.${x.to}`)}{x.note ? ` · ${x.note}` : ''}</span>
                  <span className="tabular-nums font-medium">{money(x.amount)}</span>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500" onClick={() => removeTransfer(x.id)} aria-label={`${t('common.delete')} ${L.date(x.date)}`}><Trash2 className="w-4 h-4" /></Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
