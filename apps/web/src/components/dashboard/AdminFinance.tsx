import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLedgerStore } from '@/store/ledgerStore';
import { useAccountStore } from '@/store/accountStore';
import { cashBalance, cashFlow, instructorMonth, payables, receivables, statement } from '@/lib/ledger';
import { thisMonth } from '@/lib/ledgerLabels';
import { daysSinceBackup } from '@/lib/backupStatus';
import { useMoney } from '@/lib/scheduleLabels';
import { TxnForm, type TxnPreset } from '@/components/ledger/TxnForm';
import { FinanceCharts } from '@/components/finance/FinanceCharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ArrowDownLeft, ArrowUpRight, DatabaseBackup, Landmark } from 'lucide-react';

/** CMind's money at a glance, from the company ledger. */
export function AdminFinance() {
  const { t } = useTranslation();
  const money = useMoney();
  const { settings, txns, visits, payouts } = useLedgerStore();
  const teachers = useAccountStore(s => s.accounts).filter(a => a.role === 'teacher');
  const [form, setForm] = useState<TxnPreset | null>(null);

  const month = thisMonth();
  const cash = cashBalance(settings, txns);
  const s = statement(settings, txns, month);
  const wagesLeft = teachers.reduce((n, x) => n + Math.max(0, instructorMonth(x.id, month, visits, payouts).left), 0);
  const year = Number(month.slice(0, 4));
  const rolling = [...cashFlow(settings, txns, String(year - 1)), ...cashFlow(settings, txns, String(year))]
    .filter(r => r.month <= month).slice(-12)
    .map(r => ({ key: r.month, moneyIn: r.moneyIn, moneyOut: r.moneyOut, closing: r.closing }));
  const since = daysSinceBackup();
  const backupDue = since === null || since >= 7;

  return (
    <section aria-labelledby="fin-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 id="fin-heading" className="text-xl font-semibold">{t('fin.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('fin.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setForm({ type: 'in' })}><ArrowDownLeft className="w-4 h-4 me-2" />{t('ledger.in')}</Button>
          <Button variant="outline" onClick={() => setForm({ type: 'out' })}><ArrowUpRight className="w-4 h-4 me-2" />{t('ledger.out')}</Button>
          <Button variant="ghost" asChild><Link to="/admin/finance"><Landmark className="w-4 h-4 me-2" />{t('fin.open')}</Link></Button>
        </div>
      </div>

      {backupDue && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm flex flex-wrap items-center gap-3" role="status">
          <DatabaseBackup className="w-5 h-5 text-amber-600" aria-hidden="true" />
          <span className="flex-1">{since === null ? t('backup.reminderNever') : t('backup.reminderDays', { count: since })}</span>
          <Button size="sm" variant="outline" asChild><Link to="/admin/backup">{t('backup.backupNow')}</Link></Button>
        </div>
      )}

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4 stagger">
        {[
          { label: t('ledger.cash'), value: money(cash), bad: cash < 0 },
          { label: t('fin.netThisMonth'), value: `${s.net > 0 ? '+' : ''}${money(s.net)}`, bad: s.net < 0, sub: `${t('ledger.revenue')} ${money(s.revenue)} · ${t('ledger.expenses')} ${money(s.expenses)}` },
          { label: t('ledger.owedToUs'), value: money(receivables(txns)), sub: `${t('ledger.weOwe')} ${money(payables(txns))}` },
          { label: t('fin.wagesLeft'), value: money(wagesLeft), sub: t('fin.wagesLeftText') },
        ].map(k => (
          <Card key={k.label}><CardContent className="p-4">
            <p className="text-sm text-muted-foreground">{k.label}</p>
            <p className={`text-2xl font-bold mt-1 tabular-nums ${k.bad ? 'text-red-600' : ''}`}>{k.value}</p>
            {k.sub && <p className="text-xs text-muted-foreground mt-0.5">{k.sub}</p>}
          </CardContent></Card>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle>{t('fin.state')}</CardTitle><CardDescription>{t('fin.stateText')}</CardDescription></CardHeader>
        <CardContent>
          {txns.length === 0 && !settings.opening
            ? <p className="text-sm text-muted-foreground py-8 text-center">{t('fin.empty')}</p>
            : <FinanceCharts series={rolling} />}
        </CardContent>
      </Card>

      <Dialog open={!!form} onOpenChange={o => !o && setForm(null)}>
        <DialogContent className="max-w-2xl">{form && <TxnForm preset={form} onDone={() => setForm(null)} />}</DialogContent>
      </Dialog>
    </section>
  );
}
