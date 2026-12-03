import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

/** A labelled number card. */
export function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className={`text-2xl font-bold mt-1 tabular-nums ${tone === 'bad' ? 'text-red-600' : ''}`}>{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  );
}

/** Pick a month or a whole year. Value is "YYYY-MM" or "YYYY". */
export function PeriodPicker({ value, onChange, years }: { value: string; onChange: (v: string) => void; years: string[] }) {
  const { t } = useTranslation();
  const isYear = value.length === 4;
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1.5">
        <Label htmlFor="pp-kind">{t('ledger.period')}</Label>
        <NativeSelect id="pp-kind" className="w-32" value={isYear ? 'year' : 'month'}
          onChange={e => onChange(e.target.value === 'year' ? value.slice(0, 4) : `${value.slice(0, 4)}-${String(new Date().getMonth() + 1).padStart(2, '0')}`)}>
          <option value="month">{t('ledger.monthOpt')}</option>
          <option value="year">{t('ledger.yearOpt')}</option>
        </NativeSelect>
      </div>
      {isYear ? (
        <YearPicker id="pp-year" value={value} onChange={onChange} years={years} />
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="pp-month">{t('ledger.monthOpt')}</Label>
          <Input id="pp-month" type="month" dir="ltr" className="w-44" value={value} onChange={e => e.target.value && onChange(e.target.value)} />
        </div>
      )}
    </div>
  );
}

export function YearPicker({ id, value, onChange, years }: { id: string; value: string; onChange: (v: string) => void; years: string[] }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{t('ledger.yearOpt')}</Label>
      <NativeSelect id={id} className="w-28" value={value} onChange={e => onChange(e.target.value)}>
        {years.map(y => <option key={y} value={y}>{y}</option>)}
      </NativeSelect>
    </div>
  );
}
