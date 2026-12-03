import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLedgerStore } from '@/store/ledgerStore';
import { statement, monthsOf } from '@/lib/ledger';
import { ledgerYears } from '@/lib/ledgerYears';
import { useLedgerText } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { Card, CardContent } from '@/components/ui/card';
import { YearPicker } from './Bits';

type Line = { key: 'revenue' | 'direct' | 'gross' | 'operating' | 'operatingProfit' | 'asset' | 'net'; total?: boolean; minus?: boolean; margin?: 'grossMargin' | 'operatingMargin' | 'netMargin' };
const LINES: Line[] = [
  { key: 'revenue' },
  { key: 'direct', minus: true },
  { key: 'gross', total: true, margin: 'grossMargin' },
  { key: 'operating', minus: true },
  { key: 'operatingProfit', total: true, margin: 'operatingMargin' },
  { key: 'asset', minus: true },
  { key: 'net', total: true, margin: 'netMargin' },
];

/** Income statement: one column per month and the year total. */
export function PnlTab() {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const { settings, txns } = useLedgerStore();
  const years = ledgerYears(txns);
  const [year, setYear] = useState(years[0]);
  const cols = [...monthsOf(year).map(m => ({ key: m, label: L.month(m, false), s: statement(settings, txns, m) })), { key: year, label: t('ledger.total'), s: statement(settings, txns, year) }];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <YearPicker id="pl-year" value={year} onChange={setYear} years={years} />
        <p className="text-sm text-muted-foreground max-w-lg">{t('ledger.pnlText')}</p>
      </div>
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm min-w-[1100px]">
            <caption className="sr-only">{t('ledger.tabs.pnl')} {year}</caption>
            <thead>
              <tr className="border-b bg-muted/40">
                <th scope="col" className="sticky start-0 bg-muted/40 text-start p-3 font-medium min-w-44">{t('ledger.line')}</th>
                {cols.map(c => <th key={c.key} scope="col" className={`text-end p-3 font-medium whitespace-nowrap ${c.key === year ? 'bg-muted' : ''}`}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {LINES.map(line => (
                <tr key={line.key} className={`border-b ${line.total ? 'font-semibold bg-muted/20' : ''}`}>
                  <th scope="row" className={`sticky start-0 text-start p-3 font-[inherit] ${line.total ? 'bg-muted/20' : 'bg-card'}`}>
                    <span className="inline-flex gap-1.5">{line.minus && <span aria-hidden="true" className="text-muted-foreground">−</span>}<span>{t(`ledger.pl.${line.key}`)}</span></span>
                  </th>
                  {cols.map(c => {
                    const v = c.s[line.key];
                    const m = line.margin ? c.s[line.margin] : null;
                    return (
                      <td key={c.key} className={`text-end p-3 tabular-nums whitespace-nowrap ${c.key === year ? 'bg-muted/60' : ''} ${line.total && v < 0 ? 'text-red-600' : ''}`}>
                        {v ? money(v) : <span className="text-muted-foreground">–</span>}
                        {line.margin && m !== null && <span className="block text-xs font-normal text-muted-foreground">{m}%</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
