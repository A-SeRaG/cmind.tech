import { useTranslation } from 'react-i18next';
import { useLedgerStore, type Txn } from '@/store/ledgerStore';
import { useAccountStore } from '@/store/accountStore';
import { groupOf } from '@/lib/ledger';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { ChangeHistory } from './CloudStatus';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowDownLeft, ArrowUpRight, Check, Edit, Trash2 } from 'lucide-react';

/** Everything about one entry: what, when, who paid, where, the receipt, part-payments and change history. */
export function TxnDetails({ txn, onClose, onEdit, onSettle, onDelete, onOpen }: {
  txn: Txn | null; onClose: () => void; onEdit: (t: Txn) => void; onSettle: (t: Txn) => void; onDelete: (t: Txn) => void; onOpen: (t: Txn) => void;
}) {
  return (
    <Dialog open={!!txn} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        {txn && <Body txn={txn} onEdit={onEdit} onSettle={onSettle} onDelete={onDelete} onOpen={onOpen} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({ txn, onEdit, onSettle, onDelete, onOpen }: { txn: Txn; onEdit: (t: Txn) => void; onSettle: (t: Txn) => void; onDelete: (t: Txn) => void; onOpen: (t: Txn) => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const { settings, txns, contracts } = useLedgerStore();
  const accounts = useAccountStore(s => s.accounts);
  const live = txns.find(x => x.id === txn.id) ?? txn;
  const person = (id?: string) => (id ? accounts.find(a => a.id === id)?.name ?? '-' : '-');
  const stamp = (iso?: string) => (iso ? L.stamp(iso) : '');
  const contract = contracts.find(c => c.id === live.contractId);
  const parent = live.parentId ? txns.find(x => x.id === live.parentId) : undefined;
  const parts = txns.filter(x => x.parentId === live.id).sort((a, b) => (a.paidDate ?? '').localeCompare(b.paidDate ?? ''));
  const paidParts = parts.reduce((n, x) => n + x.amount, 0);
  const late = live.status === 'due' && live.date < todayIso();
  const incoming = live.type === 'in';

  const rows: [string, React.ReactNode][] = [
    [t('ledger.date'), L.date(live.date)],
    [t('ledger.category'), `${L.cat(live.category)}${incoming ? '' : ` · ${t(`ledger.group.${groupOf(settings, live.category)}`)}`}`],
    [t('ledger.description'), live.description || '-'],
    [t('ledger.paidBy'), live.paidBy || '-'],
    [t('ledger.paidTo'), live.paidTo || '-'],
    [t('ledger.methodField'), L.method(live.method)],
    ...(live.status === 'paid' ? [
      [t('ledger.paidDate'), live.paidDate ? L.date(live.paidDate) : '-'],
      [t('ledger.place'), live.place || '-'],
      [t('ledger.reference'), live.reference ? <span dir="auto">{live.reference}</span> : '-'],
    ] as [string, React.ReactNode][] : []),
    [t('ledger.contract'), contract ? `${contract.school}${contract.number ? ` · ${contract.number}` : ''}` : '-'],
    [t('school.school'), live.schoolName || (live.schoolId ? L.school(live.schoolId) : '-')],
    [t('ledger.note'), live.note || '-'],
    [t('ledger.recordedBy'), `${person(live.createdBy)} · ${stamp(live.createdAt)}`],
    ...(live.settledBy ? [[t('ledger.paymentRecordedBy'), `${person(live.settledBy)} · ${stamp(live.settledAt)}`]] as [string, React.ReactNode][] : []),
  ];

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {incoming ? <ArrowDownLeft className="w-5 h-5 text-[hsl(var(--fin-in))]" aria-hidden /> : <ArrowUpRight className="w-5 h-5 text-[hsl(var(--fin-out))]" aria-hidden />}
          {live.title || L.cat(live.category)}
        </DialogTitle>
        <DialogDescription className="flex flex-wrap items-center gap-2">
          <span>{t(incoming ? 'ledger.in' : 'ledger.out')}</span>
          {live.status === 'paid'
            ? <Badge variant="secondary">{t('ledger.paid')}</Badge>
            : <Badge variant="outline" className={late ? 'border-red-500 text-red-600' : 'border-amber-500 text-amber-700 dark:text-amber-300'}>{late ? t('ledger.overdue') : t(incoming ? 'ledger.dueIn' : 'ledger.dueOut')}</Badge>}
          {live.payoutId && <Badge variant="outline">{t('ledger.fromPayoutShort')}</Badge>}
        </DialogDescription>
      </DialogHeader>

      <div className="py-4 space-y-5">
        <div>
          <p className="text-3xl font-bold tabular-nums">{incoming ? '+' : '−'}{money(live.amount)}</p>
          {parts.length > 0 && (
            <p className="text-sm text-muted-foreground mt-1">
              {t('ledger.partsSummary', { total: money(live.amount + paidParts), paid: money(paidParts), count: parts.length, left: money(live.amount) })}
            </p>
          )}
          {parent && (
            <p className="text-sm text-muted-foreground mt-1">
              {t('ledger.partOf')} <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => onOpen(parent)}>{parent.title || L.cat(parent.category)}</button>
              {parent.status === 'due' && ` · ${t('ledger.stillDueAmount', { amount: money(parent.amount) })}`}
            </p>
          )}
        </div>

        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-muted-foreground text-xs">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>

        {parts.length > 0 && (
          <section aria-labelledby="tx-parts">
            <h3 id="tx-parts" className="font-semibold text-sm mb-2">{t('ledger.payments')}</h3>
            <ul className="divide-y rounded-lg border text-sm">
              {parts.map(p => (
                <li key={p.id}>
                  <button type="button" onClick={() => onOpen(p)} className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-start hover:bg-accent/50 transition-colors">
                    <span className="tabular-nums font-medium">{money(p.amount)}</span>
                    <span className="text-muted-foreground">{p.paidDate && L.date(p.paidDate)}</span>
                    <span className="flex-1 text-muted-foreground truncate">{[p.paidBy, p.place, p.reference].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <ChangeHistory table="ledger_txns" rowId={live.id} />
      </div>

      <DialogFooter className="gap-2">
        {!live.payoutId && <Button type="button" variant="ghost" className="text-red-600 sm:me-auto" onClick={() => onDelete(live)}><Trash2 className="w-4 h-4 me-1.5" />{t('common.delete')}</Button>}
        <Button type="button" variant="outline" onClick={() => onEdit(live)}><Edit className="w-4 h-4 me-1.5" />{live.payoutId ? t('ledger.view') : t('common.edit')}</Button>
        {live.status === 'due' && <Button type="button" onClick={() => onSettle(live)}><Check className="w-4 h-4 me-1.5" />{t(incoming ? 'ledger.recordReceipt' : 'ledger.recordPayment')}</Button>}
      </DialogFooter>
    </>
  );
}
