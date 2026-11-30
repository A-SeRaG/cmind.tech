import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useFinanceStore, type Transaction } from '@/store/financeStore';
import { useAccountStore } from '@/store/accountStore';
import { capital, monthKey, monthTotals } from '@/lib/finance';
import { useMoney } from '@/lib/scheduleLabels';
import { TransactionForm } from '@/components/finance/TransactionForm';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ArrowDownLeft, ArrowUpRight, Download, Plus, Trash2 } from 'lucide-react';

/** Every transaction, with filters, CSV export and corrections. */
export function Finance() {
  const { t } = useTranslation();
  const money = useMoney();
  const { transactions, removeTransaction } = useFinanceStore();
  const accounts = useAccountStore(s => s.accounts);
  const [type, setType] = useState<'all' | Transaction['type']>('all');
  const [month, setMonth] = useState('');
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  const list = [...transactions]
    .filter(x => (type === 'all' || x.type === type) && (!month || monthKey(x.date) === month))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const totals = month ? monthTotals(transactions, month) : null;

  const exportCsv = () => {
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = list.map(x => [x.date, x.type, x.type === 'deposit' ? x.amount : -x.amount, x.category, x.note, accounts.find(a => a.id === x.createdBy)?.name ?? ''].map(cell).join(','));
    const csv = ['date,type,amount_egp,category,note,recorded_by', ...rows].join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `cmind-transactions${month ? '-' + month : ''}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{t('fin.transactions')}</h1>
          <p className="text-muted-foreground mt-1">{t('fin.capital')}: <strong className="text-foreground tabular-nums">{money(capital(transactions))}</strong></p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={!list.length}><Download className="w-4 h-4 me-2" />CSV</Button>
          <Button onClick={() => setAdding(true)}><Plus className="w-4 h-4 me-2" />{t('fin.newTx')}</Button>
        </div>
      </div>
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="fl-type">{t('fin.type')}</Label>
              <NativeSelect id="fl-type" className="sm:w-44" value={type} onChange={e => setType(e.target.value as typeof type)}>
                <option value="all">{t('fin.allTypes')}</option>
                <option value="deposit">{t('fin.deposit')}</option>
                <option value="withdraw">{t('fin.withdraw')}</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fl-month">{t('fin.month')}</Label>
              <Input id="fl-month" type="month" dir="ltr" className="sm:w-44" value={month} onChange={e => setMonth(e.target.value)} />
            </div>
            {totals && (
              <p className="text-sm sm:ms-auto" role="status">
                {t('fin.moneyIn')}: <span className="tabular-nums">{money(totals.moneyIn)}</span> · {t('fin.moneyOut')}: <span className="tabular-nums">{money(totals.moneyOut)}</span>
              </p>
            )}
          </div>
          {list.length === 0 ? <p className="text-muted-foreground py-8 text-center">{t('fin.empty')}</p> : (
            <Table>
              <TableHeader><TableRow>
                <TableHead>{t('fin.date')}</TableHead><TableHead>{t('fin.category')}</TableHead><TableHead>{t('fin.note')}</TableHead>
                <TableHead>{t('fin.recordedBy')}</TableHead><TableHead className="text-end">{t('fin.amount')}</TableHead><TableHead className="w-12"><span className="sr-only">{t('common.actions')}</span></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {list.map(x => (
                  <TableRow key={x.id}>
                    <TableCell dir="ltr" className="whitespace-nowrap">{x.date}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {x.type === 'deposit' ? <ArrowDownLeft className="w-4 h-4 text-[hsl(var(--fin-in))]" aria-label={t('fin.deposit')} /> : <ArrowUpRight className="w-4 h-4 text-[hsl(var(--fin-out))]" aria-label={t('fin.withdraw')} />}
                        {t(`fin.cat.${x.category}`)}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-xs truncate">{x.note || '-'}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{accounts.find(a => a.id === x.createdBy)?.name ?? '-'}</TableCell>
                    <TableCell className="text-end tabular-nums font-medium whitespace-nowrap">{x.type === 'deposit' ? '+' : '−'}{money(x.amount)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" className="text-red-500" aria-label={`${t('common.delete')} ${x.date} ${money(x.amount)}`} onClick={() => setDeleting(x)}><Trash2 className="w-4 h-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-lg">{adding && <TransactionForm onDone={() => setAdding(false)} />}</DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('fin.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{deleting && t('fin.deleteText', { amount: money(deleting.amount), date: deleting.date })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => { if (deleting) { removeTransaction(deleting.id); toast.success(t('fin.deleted')); } setDeleting(null); }}>
              {t('accounts.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
