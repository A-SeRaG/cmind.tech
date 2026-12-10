import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLedgerStore } from '@/store/ledgerStore';
import { useLanguageStore } from '@/store/languageStore';
import { statement, monthsOf, groupOf } from '@/lib/ledger';
import { ledgerYears } from '@/lib/ledgerYears';
import { useLedgerText, thisMonth } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Kpi, PeriodPicker } from './Bits';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';

const IN = 'hsl(var(--fin-in))';
const OUT = 'hsl(var(--fin-out))';

export function SummaryTab() {
  const { t } = useTranslation();
  const { isRTL, language } = useLanguageStore();
  const money = useMoney();
  const L = useLedgerText();
  const { settings, txns } = useLedgerStore();
  const [period, setPeriod] = useState(thisMonth());
  const year = period.slice(0, 4);
  const s = statement(settings, txns, period);
  const compact = (n: number) => new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  const chart = monthsOf(year).map(m => { const x = statement(settings, txns, m); return { m, revenue: x.revenue, expenses: x.expenses }; });

  const byCat = new Map<string, number>();
  txns.filter(x => x.type === 'out' && x.date.startsWith(period)).forEach(x => byCat.set(x.category, (byCat.get(x.category) ?? 0) + x.amount));
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topMax = top[0]?.[1] ?? 0;
  const latest = [...txns].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  const pct = (v: number | null) => (v === null ? '-' : `${v}%`);

  return (
    <div className="space-y-4">
      <PeriodPicker value={period} onChange={setPeriod} years={ledgerYears(txns)} />
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4 stagger">
        <Kpi label={t('ledger.revenue')} value={money(s.revenue)} />
        <Kpi label={t('ledger.expenses')} value={money(s.expenses)} />
        <Kpi label={t('ledger.netProfit')} value={money(s.net)} tone={s.net < 0 ? 'bad' : undefined} />
        <Kpi label={t('ledger.netMargin')} value={pct(s.netMargin)} sub={t('ledger.grossMarginIs', { v: pct(s.grossMargin) })} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">{t('ledger.monthlyChart', { year })}</CardTitle><CardDescription>{t('ledger.monthlyChartText')}</CardDescription></CardHeader>
          <CardContent>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: 4 }} barGap={2} barCategoryGap="18%">
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="m" tickFormatter={m => L.month(m, false)} reversed={isRTL} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={compact} width={48} orientation={isRTL ? 'right' : 'left'} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }} formatter={(v: number, name: string) => [money(v), name]} labelFormatter={m => L.month(String(m))}
                    contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, color: 'hsl(var(--popover-foreground))' }} />
                  <Legend verticalAlign="top" align={isRTL ? 'right' : 'left'} height={28} iconType="square" iconSize={10}
                    formatter={(v: string) => <span style={{ color: 'hsl(var(--foreground))', fontSize: 12 }}>{v}</span>} />
                  <Bar dataKey="revenue" name={t('ledger.revenue')} fill={IN} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                  <Bar dataKey="expenses" name={t('ledger.expenses')} fill={OUT} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{t('ledger.topExpenses')}</CardTitle></CardHeader>
          <CardContent>
            {top.length === 0 ? <p className="text-sm text-muted-foreground">{t('ledger.noExpenses')}</p> : (
              <ul className="space-y-3">
                {top.map(([c, v]) => (
                  <li key={c}>
                    <div className="flex justify-between text-sm gap-2"><span>{L.cat(c)} <span className="text-xs text-muted-foreground">· {t(`ledger.group.${groupOf(settings, c)}`)}</span></span><span className="tabular-nums">{money(v)}</span></div>
                    <div className="h-2 mt-1 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(v / topMax) * 100}%`, background: OUT }} /></div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t('ledger.latest')}</CardTitle></CardHeader>
        <CardContent>
          {latest.length === 0 ? <p className="text-sm text-muted-foreground">{t('ledger.empty')}</p> : (
            <ul className="divide-y">
              {latest.map(x => (
                <li key={x.id} className="flex items-center gap-3 py-2.5 text-sm">
                  {x.type === 'in' ? <ArrowDownLeft className="w-4 h-4 text-[hsl(var(--fin-in))]" aria-label={t('ledger.in')} /> : <ArrowUpRight className="w-4 h-4 text-[hsl(var(--fin-out))]" aria-label={t('ledger.out')} />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{x.title || L.cat(x.category)}{x.title ? '' : x.note ? ` · ${x.note}` : ''}</p>
                    <p className="text-xs text-muted-foreground">{L.date(x.date)}{x.status === 'due' ? ` · ${t(x.type === 'in' ? 'ledger.dueIn' : 'ledger.dueOut')}` : ''}</p>
                  </div>
                  <span className="tabular-nums font-medium">{x.type === 'in' ? '+' : '−'}{money(x.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
