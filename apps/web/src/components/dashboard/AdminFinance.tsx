import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useFinanceStore } from '@/store/financeStore';
import { useLanguageStore } from '@/store/languageStore';
import { capital, monthTotals, monthlySeries } from '@/lib/finance';
import { usePayroll } from '@/lib/payroll';
import { useMoney } from '@/lib/scheduleLabels';
import { TransactionForm, type TxPreset } from '@/components/finance/TransactionForm';
import { FinanceCharts } from '@/components/finance/FinanceCharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { ArrowDownLeft, ArrowUpRight, Landmark, Wallet, Users } from 'lucide-react';

/** CMind's money at a glance: capital, this month, expected salaries, and the trend. */
export function AdminFinance() {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const money = useMoney();
  const transactions = useFinanceStore(s => s.transactions);
  const [form, setForm] = useState<TxPreset | null>(null);

  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const total = capital(transactions);
  const month = monthTotals(transactions, key);
  const payroll = usePayroll(now.getFullYear(), now.getMonth());
  const monthName = new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', { month: 'long', year: 'numeric' }).format(now);
  const recent = [...transactions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 5);

  return (
    <section aria-labelledby="fin-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 id="fin-heading" className="text-xl font-semibold">{t('fin.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('fin.subtitle')}</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setForm({ type: 'deposit' })}><ArrowDownLeft className="w-4 h-4 me-2" />{t('fin.deposit')}</Button>
          <Button variant="outline" onClick={() => setForm({ type: 'withdraw' })}><ArrowUpRight className="w-4 h-4 me-2" />{t('fin.withdraw')}</Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3 stagger">
        <Card className="md:col-span-1">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">{t('fin.capital')}</p>
              <div className="p-2.5 rounded-lg bg-primary/10"><Landmark className="w-5 h-5 text-primary" /></div>
            </div>
            <p className={`text-3xl font-bold mt-2 tabular-nums ${total < 0 ? 'text-red-600' : ''}`}>{money(total)}</p>
            <p className="text-xs text-muted-foreground mt-1">{t('fin.txCount', { count: transactions.length })}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">{monthName}</p>
              <div className="p-2.5 rounded-lg bg-primary/10"><Wallet className="w-5 h-5 text-primary" /></div>
            </div>
            <p className={`text-3xl font-bold mt-2 tabular-nums ${month.net < 0 ? 'text-red-600' : ''}`}>{month.net > 0 ? '+' : ''}{money(month.net)}</p>
            <dl className="text-xs mt-1 flex gap-4">
              <div className="flex gap-1"><dt className="text-muted-foreground">{t('fin.moneyIn')}:</dt><dd className="tabular-nums">{money(month.moneyIn)}</dd></div>
              <div className="flex gap-1"><dt className="text-muted-foreground">{t('fin.moneyOut')}:</dt><dd className="tabular-nums">{money(month.moneyOut)}</dd></div>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">{t('fin.payroll', { month: monthName })}</p>
              <div className="p-2.5 rounded-lg bg-primary/10"><Users className="w-5 h-5 text-primary" /></div>
            </div>
            <p className="text-3xl font-bold mt-2 tabular-nums">{money(payroll.total)}</p>
            <div className="flex items-center justify-between gap-2 mt-1">
              <p className="text-xs text-muted-foreground">{t('fin.payrollTeachers', { count: payroll.rows.length })}</p>
              {payroll.total > 0 && (
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs"
                  onClick={() => setForm({ type: 'withdraw', amount: payroll.total, category: 'salaries', note: t('fin.salariesNote', { month: monthName }) })}>
                  {t('fin.paySalaries')}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>{t('fin.state')}</CardTitle>
          <CardDescription>{t('fin.stateText')}</CardDescription>
        </CardHeader>
        <CardContent>
          {transactions.length === 0
            ? <p className="text-sm text-muted-foreground py-8 text-center">{t('fin.empty')}</p>
            : <FinanceCharts series={monthlySeries(transactions, 12)} />}
        </CardContent>
      </Card>

      {recent.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-base">{t('fin.recent')}</CardTitle>
            <Button variant="ghost" size="sm" asChild><Link to="/admin/finance">{t('fin.allTx')}</Link></Button>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {recent.map(x => (
                <li key={x.id} className="flex items-center gap-3 py-2.5 text-sm">
                  {x.type === 'deposit' ? <ArrowDownLeft className="w-4 h-4 text-[hsl(var(--fin-in))]" aria-label={t('fin.deposit')} /> : <ArrowUpRight className="w-4 h-4 text-[hsl(var(--fin-out))]" aria-label={t('fin.withdraw')} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{t(`fin.cat.${x.category}`)}{x.note ? ` · ${x.note}` : ''}</p>
                    <p className="text-xs text-muted-foreground" dir="ltr">{x.date}</p>
                  </div>
                  <span className="tabular-nums font-medium">{x.type === 'deposit' ? '+' : '−'}{money(x.amount)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!form} onOpenChange={o => !o && setForm(null)}>
        <DialogContent className="max-w-lg">{form && <TransactionForm preset={form} onDone={() => setForm(null)} />}</DialogContent>
      </Dialog>
    </section>
  );
}
