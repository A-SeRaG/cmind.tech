import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLedgerStore } from '@/store/ledgerStore';
import { useLanguageStore } from '@/store/languageStore';
import { cashFlow } from '@/lib/ledger';
import { ledgerYears } from '@/lib/ledgerYears';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { YearPicker } from './Bits';

/** Paid cash only, by payment date. */
export function CashFlowTab() {
  const { t } = useTranslation();
  const { isRTL, language } = useLanguageStore();
  const money = useMoney();
  const L = useLedgerText();
  const { settings, txns } = useLedgerStore();
  const years = ledgerYears(txns);
  const [year, setYear] = useState(years[0]);
  const rows = cashFlow(settings, txns, year);
  const compact = (n: number) => new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
  const tick = { fill: 'hsl(var(--muted-foreground))', fontSize: 12 };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <YearPicker id="cf-year" value={year} onChange={setYear} years={years} />
        <p className="text-sm text-muted-foreground max-w-lg">{t('ledger.cashText')}</p>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t('ledger.closingChart')}</CardTitle></CardHeader>
        <CardContent>
          <div className="h-60" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 4 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tickFormatter={m => L.month(m, false)} reversed={isRTL} tick={tick} tickLine={false} axisLine={false} />
                <YAxis tickFormatter={compact} width={48} orientation={isRTL ? 'right' : 'left'} tick={tick} tickLine={false} axisLine={false} />
                <Tooltip formatter={(v: number) => [money(v), t('ledger.closing')]} labelFormatter={m => L.month(String(m))}
                  contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 8, color: 'hsl(var(--popover-foreground))' }} />
                <Line type="linear" dataKey="closing" stroke="hsl(var(--fin-in))" strokeWidth={2} dot={{ r: 4, fill: 'hsl(var(--fin-in))', stroke: 'hsl(var(--card))', strokeWidth: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b bg-muted/40">
              <th scope="col" className="text-start p-3 font-medium">{t('ledger.monthOpt')}</th>
              <th scope="col" className="text-end p-3 font-medium">{t('ledger.opening')}</th>
              <th scope="col" className="text-end p-3 font-medium">{t('ledger.cashIn')}</th>
              <th scope="col" className="text-end p-3 font-medium">{t('ledger.cashOut')}</th>
              <th scope="col" className="text-end p-3 font-medium">{t('ledger.closing')}</th>
            </tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.month} className="border-b last:border-0">
                  <th scope="row" className="text-start p-3 font-normal">{L.month(r.month)}</th>
                  <td className="text-end p-3 tabular-nums">{money(r.opening)}</td>
                  <td className="text-end p-3 tabular-nums">{r.moneyIn ? money(r.moneyIn) : '–'}</td>
                  <td className="text-end p-3 tabular-nums">{r.moneyOut ? money(r.moneyOut) : '–'}</td>
                  <td className={`text-end p-3 tabular-nums font-medium ${r.closing < 0 ? 'text-red-600' : ''}`}>{money(r.closing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
