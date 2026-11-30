import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';
import { useLanguageStore } from '@/store/languageStore';
import { useMoney } from '@/lib/scheduleLabels';
import type { monthlySeries } from '@/lib/finance';
import { Button } from '@/components/ui/button';
import { Table as TableIcon, BarChart3 } from 'lucide-react';

type Series = ReturnType<typeof monthlySeries>;

// Colours validated for colour-blind separation and contrast on both card surfaces (see index.css).
const IN = 'hsl(var(--fin-in))';
const OUT = 'hsl(var(--fin-out))';
const AXIS = 'hsl(var(--muted-foreground))';
const GRID = 'hsl(var(--border))';

function useLabels() {
  const { language } = useLanguageStore();
  const locale = language === 'ar' ? 'ar-EG' : 'en-GB';
  const month = (key: string, long = false) => new Intl.DateTimeFormat(locale, { month: long ? 'long' : 'short', year: long ? 'numeric' : undefined })
    .format(new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1));
  const compact = (n: number) => new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  return { month, compact };
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  const money = useMoney();
  const { month } = useLabels();
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="font-medium mb-1">{month(label, true)}</p>
      {payload.map(p => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: p.color }} aria-hidden="true" />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ms-auto ps-3 tabular-nums font-medium">{money(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

/** Capital at the end of each month, and money in vs out per month. Two charts, one axis each. */
export function FinanceCharts({ series }: { series: Series }) {
  const { t } = useTranslation();
  const { isRTL } = useLanguageStore();
  const money = useMoney();
  const { month, compact } = useLabels();
  const [asTable, setAsTable] = useState(false);
  const axis = { tick: { fill: AXIS, fontSize: 12 }, tickLine: false, axisLine: false } as const;

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setAsTable(!asTable)} aria-pressed={asTable}>
          {asTable ? <BarChart3 className="w-4 h-4 me-2" /> : <TableIcon className="w-4 h-4 me-2" />}{asTable ? t('fin.showCharts') : t('fin.showTable')}
        </Button>
      </div>
      {asTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-muted-foreground">
              <th scope="col" className="text-start p-2 font-medium">{t('fin.month')}</th>
              <th scope="col" className="text-end p-2 font-medium">{t('fin.moneyIn')}</th>
              <th scope="col" className="text-end p-2 font-medium">{t('fin.moneyOut')}</th>
              <th scope="col" className="text-end p-2 font-medium">{t('fin.capitalEnd')}</th>
            </tr></thead>
            <tbody>
              {series.map(r => (
                <tr key={r.key} className="border-b last:border-0">
                  <th scope="row" className="text-start p-2 font-normal">{month(r.key, true)}</th>
                  <td className="text-end p-2 tabular-nums">{money(r.moneyIn)}</td>
                  <td className="text-end p-2 tabular-nums">{money(r.moneyOut)}</td>
                  <td className="text-end p-2 tabular-nums font-medium">{money(r.closing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <figure>
            <figcaption className="text-sm font-medium mb-2">{t('fin.capitalOverTime')}</figcaption>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="key" tickFormatter={k => month(k)} reversed={isRTL} {...axis} />
                  <YAxis tickFormatter={compact} width={48} orientation={isRTL ? 'right' : 'left'} {...axis} />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: GRID }} />
                  <Line type="linear" dataKey="closing" name={t('fin.capital')} stroke={IN} strokeWidth={2}
                    dot={{ r: 4, fill: IN, stroke: 'hsl(var(--card))', strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </figure>
          <figure>
            <figcaption className="text-sm font-medium mb-2">{t('fin.inVsOut')}</figcaption>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={series} margin={{ top: 8, right: 12, bottom: 0, left: 4 }} barGap={2} barCategoryGap="18%">
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="key" tickFormatter={k => month(k)} reversed={isRTL} {...axis} />
                  <YAxis tickFormatter={compact} width={48} orientation={isRTL ? 'right' : 'left'} {...axis} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }} />
                  <Legend verticalAlign="top" align={isRTL ? 'right' : 'left'} height={28} iconType="square" iconSize={10}
                    formatter={(v: string) => <span style={{ color: 'hsl(var(--foreground))', fontSize: 12 }}>{v}</span>} />
                  <Bar dataKey="moneyIn" name={t('fin.moneyIn')} fill={IN} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                  <Bar dataKey="moneyOut" name={t('fin.moneyOut')} fill={OUT} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </figure>
        </div>
      )}
    </div>
  );
}
