import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useLedgerStore, type Txn } from '@/store/ledgerStore';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { TxnForm } from './TxnForm';
import { TxnDetails } from './TxnDetails';
import { SettleDialog } from './SettleDialog';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ArrowDownLeft, ArrowUpRight, Check, Edit, Search, Trash2 } from 'lucide-react';

export function TransactionsTab() {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const { txns, contracts, removeTxn } = useLedgerStore();
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [status, setStatus] = useState('all');
  const [month, setMonth] = useState('');
  const [editing, setEditing] = useState<Txn | null>(null);
  const [deleting, setDeleting] = useState<Txn | null>(null);
  const [viewing, setViewing] = useState<Txn | null>(null);
  const [paying, setPaying] = useState<Txn | null>(null);

  const query = q.trim().toLowerCase();
  const list = txns
    .filter(x => (type === 'all' || x.type === type) && (status === 'all' || x.status === status) && (!month || x.date.startsWith(month)))
    .filter(x => !query || [x.title, x.description, x.paidBy, x.paidTo, x.place, x.reference, x.note, x.schoolName, L.cat(x.category), contracts.find(c => c.id === x.contractId)?.school, String(x.amount)]
      .some(s => (s ?? '').toLowerCase().includes(query)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const totalIn = list.filter(x => x.type === 'in').reduce((n, x) => n + x.amount, 0);
  const totalOut = list.filter(x => x.type === 'out').reduce((n, x) => n + x.amount, 0);
  const today = todayIso();

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
          <div className="space-y-1.5 flex-1">
            <Label htmlFor="tf-q">{t('common.search')}</Label>
            <div className="relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input id="tf-q" className="ps-10" value={q} onChange={e => setQ(e.target.value)} placeholder={t('ledger.searchPh')} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tf-type">{t('ledger.type')}</Label>
            <NativeSelect id="tf-type" className="lg:w-36" value={type} onChange={e => setType(e.target.value)}>
              <option value="all">{t('ledger.all')}</option><option value="in">{t('ledger.in')}</option><option value="out">{t('ledger.out')}</option>
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tf-status">{t('ledger.status')}</Label>
            <NativeSelect id="tf-status" className="lg:w-36" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="all">{t('ledger.all')}</option><option value="paid">{t('ledger.paid')}</option><option value="due">{t('ledger.due')}</option>
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tf-month">{t('ledger.monthOpt')}</Label>
            <Input id="tf-month" type="month" dir="ltr" className="lg:w-44" value={month} onChange={e => setMonth(e.target.value)} />
          </div>
        </div>
        <p className="text-sm text-muted-foreground" role="status">
          {t('ledger.showing', { count: list.length })} · {t('ledger.in')}: <span className="tabular-nums text-foreground">{money(totalIn)}</span> · {t('ledger.out')}: <span className="tabular-nums text-foreground">{money(totalOut)}</span>
        </p>
        {list.length === 0 ? <p className="text-muted-foreground py-8 text-center">{t('ledger.empty')}</p> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t('ledger.date')}</TableHead><TableHead>{t('ledger.category')}</TableHead><TableHead>{t('ledger.titleField')}</TableHead>
              <TableHead>{t('ledger.status')}</TableHead><TableHead className="text-end">{t('ledger.amount')}</TableHead><TableHead className="text-end">{t('common.actions')}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {list.map(x => {
                const c = contracts.find(k => k.id === x.contractId);
                const late = x.status === 'due' && x.date < today;
                return (
                  <TableRow key={x.id}>
                    <TableCell className="whitespace-nowrap">{L.date(x.date)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {x.type === 'in' ? <ArrowDownLeft className="w-4 h-4 text-[hsl(var(--fin-in))]" aria-label={t('ledger.in')} /> : <ArrowUpRight className="w-4 h-4 text-[hsl(var(--fin-out))]" aria-label={t('ledger.out')} />}
                        {L.cat(x.category)}
                      </span>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <button type="button" onClick={() => setViewing(x)} className="block w-full text-start rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="block truncate font-medium hover:underline underline-offset-2">{x.title || x.note || L.cat(x.category)}</span>
                        <span className="block text-xs text-muted-foreground truncate">
                          {[x.description, x.paidBy && `${t(x.type === 'in' ? 'ledger.fromWho' : 'ledger.paidByShort')} ${x.paidBy}`, c?.school ?? x.schoolName ?? (x.schoolId ? L.school(x.schoolId) : ''), L.method(x.method)].filter(Boolean).join(' · ')}
                        </span>
                      </button>
                    </TableCell>
                    <TableCell>
                      {x.status === 'paid'
                        ? <Badge variant="secondary">{t('ledger.paid')}{x.paidDate && x.paidDate !== x.date ? ` · ${L.date(x.paidDate)}` : ''}</Badge>
                        : <Badge variant="outline" className={late ? 'border-red-500 text-red-600' : 'border-amber-500 text-amber-700 dark:text-amber-300'}>{late ? t('ledger.overdue') : t(x.type === 'in' ? 'ledger.dueIn' : 'ledger.dueOut')}</Badge>}
                    </TableCell>
                    <TableCell className="text-end tabular-nums font-medium whitespace-nowrap">{x.type === 'in' ? '+' : '−'}{money(x.amount)}</TableCell>
                    <TableCell className="text-end whitespace-nowrap">
                      {x.status === 'due' && (
                        <Button variant="ghost" size="sm" onClick={() => setPaying(x)} aria-label={`${t('ledger.settle')}: ${L.cat(x.category)} ${money(x.amount)}`}>
                          <Check className="w-4 h-4 me-1" />{t('ledger.settle')}
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => setEditing(x)} aria-label={`${t('common.edit')} ${L.cat(x.category)} ${money(x.amount)}`}><Edit className="w-4 h-4" /></Button>
                      <Button variant="ghost" size="icon" className="text-red-500" onClick={() => (x.payoutId ? toast.info(t('ledger.fromPayout')) : setDeleting(x))} aria-label={`${t('common.delete')} ${L.cat(x.category)} ${money(x.amount)}`}><Trash2 className="w-4 h-4" /></Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <TxnDetails txn={viewing} onClose={() => setViewing(null)} onOpen={setViewing}
        onEdit={x => { setViewing(null); setEditing(x); }} onSettle={x => { setViewing(null); setPaying(x); }} onDelete={x => { setViewing(null); setDeleting(x); }} />
      <SettleDialog txn={paying} onClose={() => setPaying(null)} />
      <Dialog open={!!editing} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">{editing && <TxnForm value={editing} onDone={() => setEditing(null)} />}</DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('ledger.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{deleting && t('ledger.deleteText', { amount: money(deleting.amount), date: L.date(deleting.date) })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 text-white hover:bg-red-700" onClick={() => { if (deleting && removeTxn(deleting.id)) toast.success(t('ledger.deleted')); setDeleting(null); }}>{t('accounts.remove')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
