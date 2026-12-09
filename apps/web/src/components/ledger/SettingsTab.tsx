import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useLedgerStore, type ExpenseGroup } from '@/store/ledgerStore';
import { useAccountStore } from '@/store/accountStore';
import { useLedgerText } from '@/lib/ledgerLabels';
import { downloadText, stamp, toCsv } from '@/lib/download';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatabaseBackup, Download, Plus, X } from 'lucide-react';
import { DatabaseCard } from './CloudStatus';
import { ExcelButton } from './ExcelButton';

/** Categories the app itself relies on (installments, instructor payouts) can't be removed. */
const LOCKED = ['school_contract', 'trainer_wages'];

function ListEditor({ id, label, items, onChange, extra }: {
  id: string; label: string; items: string[]; onChange: (v: string[]) => void; extra?: (item: string) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const L = useLedgerText();
  const [draft, setDraft] = useState('');
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <ul className="flex flex-wrap gap-2">
        {items.map(item => (
          <li key={item} className="inline-flex items-center gap-1 rounded-md border bg-muted/40 ps-2.5 pe-1 py-1 text-sm">
            {L.cat(item) !== item ? L.cat(item) : L.method(item)}
            {extra?.(item)}
            {!LOCKED.includes(item) && (
              <button type="button" className="rounded p-0.5 hover:bg-accent" onClick={() => onChange(items.filter(x => x !== item))} aria-label={`${t('common.delete')} ${item}`}>
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form className="flex gap-2 max-w-sm" onSubmit={e => {
        e.preventDefault();
        const v = draft.trim();
        if (!v || items.includes(v)) return;
        onChange([...items, v]); setDraft('');
      }}>
        <Input id={id} value={draft} onChange={e => setDraft(e.target.value)} placeholder={t('ledger.addItem')} autoComplete="off" />
        <Button type="submit" variant="outline" aria-label={`${t('ledger.add')}: ${label}`}><Plus className="w-4 h-4" /></Button>
      </form>
    </div>
  );
}

export function SettingsTab() {
  const { t } = useTranslation();
  const L = useLedgerText();
  const store = useLedgerStore();
  const accounts = useAccountStore(s => s.accounts);
  const { settings, updateSettings } = store;
  const [name, setName] = useState(settings.companyName);
  const [opening, setOpening] = useState(String(settings.opening));

  const name_ = (id: string) => accounts.find(a => a.id === id)?.name ?? id;
  const exports: { key: string; rows: () => Record<string, unknown>[] }[] = [
    { key: 'transactions', rows: () => store.txns.map(x => ({
      id: x.id, date: x.date, type: x.type, title: x.title ?? '', description: x.description ?? '', amount: x.amount, category: L.cat(x.category),
      status: x.status, paid_date: x.paidDate ?? '', method: L.method(x.method), paid_by: x.paidBy ?? '', paid_to: x.paidTo ?? '', place: x.place ?? '',
      reference: x.reference ?? '', contract: store.contracts.find(c => c.id === x.contractId)?.school ?? '', school: x.schoolName || (x.schoolId ? L.school(x.schoolId) : ''),
      part_of: x.parentId ?? '', note: x.note, recorded_by: name_(x.createdBy), payment_recorded_by: x.settledBy ? name_(x.settledBy) : '',
    })) },
    { key: 'contracts', rows: () => store.contracts.map(c => ({ school: c.school, number: c.number, value: c.value, service: c.service, start: c.start, end: c.end, contact: c.contact, phone: c.phone, notes: c.notes })) },
    { key: 'attendance', rows: () => store.visits.map(v => ({ date: v.date, instructor: v.teacherName || name_(v.teacherId), school: L.school(v.schoolId), days: v.days, rate: v.rate, amount: v.days * v.rate })) },
    { key: 'payouts', rows: () => store.payouts.map(p => ({ date: p.date, month: p.month, instructor: p.teacherName || name_(p.teacherId), amount: p.amount, per_school: Object.entries(p.perSchool).map(([k, v]) => `${L.school(k)}: ${v}`).join('; ') })) },
    { key: 'funds', rows: () => store.transfers.map(f => ({ date: f.date, from: f.from, to: f.to, amount: f.amount, note: f.note })) },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2"><DatabaseCard /></div>
      <Card>
        <CardHeader><CardTitle className="text-base">{t('ledger.company')}</CardTitle></CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={e => {
            e.preventDefault();
            updateSettings({ companyName: name.trim() || 'CMind', opening: Number(opening) || 0 });
            toast.success(t('accounts.saved'));
          }}>
            <div className="space-y-1.5"><Label htmlFor="ls-name">{t('ledger.companyName')}</Label><Input id="ls-name" value={name} onChange={e => setName(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label htmlFor="ls-open">{t('ledger.openingBalance')}</Label>
              <Input id="ls-open" type="number" step="0.01" dir="ltr" value={opening} onChange={e => setOpening(e.target.value)} />
              <p className="text-xs text-muted-foreground">{t('ledger.openingText')}</p>
            </div>
            <Button type="submit">{t('common.save')}</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">{t('ledger.exportTitle')}</CardTitle><CardDescription>{t('ledger.exportText')}</CardDescription></CardHeader>
        <CardContent className="space-y-3">
          <ExcelButton variant="default" />
          <p className="text-xs text-muted-foreground">{t('excel.sheetsHelp')}</p>
          <div className="flex flex-wrap gap-2">
            {exports.map(x => (
              <Button key={x.key} variant="outline" size="sm" onClick={() => {
                const rows = x.rows();
                if (!rows.length) { toast.info(t('ledger.nothingToExport')); return; }
                downloadText(`cmind-${x.key}-${stamp()}.csv`, toCsv(rows), 'text/csv;charset=utf-8');
              }}><Download className="w-4 h-4 me-1.5" />{t(`ledger.export.${x.key}`)}</Button>
            ))}
          </div>
          <Button asChild><Link to="/admin/backup"><DatabaseBackup className="w-4 h-4 me-2" />{t('backup.open')}</Link></Button>
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle className="text-base">{t('ledger.categories')}</CardTitle><CardDescription>{t('ledger.categoriesText')}</CardDescription></CardHeader>
        <CardContent className="space-y-6">
          <ListEditor id="ls-in" label={t('ledger.incomeCats')} items={settings.catsIn} onChange={v => updateSettings({ catsIn: v, nonRevenue: settings.nonRevenue.filter(x => v.includes(x)) })}
            extra={item => (
              <label className="inline-flex items-center gap-1 text-xs text-muted-foreground ms-1">
                <input type="checkbox" className="h-3.5 w-3.5 accent-[hsl(var(--primary))]" checked={settings.nonRevenue.includes(item)}
                  onChange={e => updateSettings({ nonRevenue: e.target.checked ? [...settings.nonRevenue, item] : settings.nonRevenue.filter(x => x !== item) })} />
                {t('ledger.notRevenue')}
              </label>
            )} />
          {(['direct', 'operating', 'asset'] as ExpenseGroup[]).map(g => (
            <ListEditor key={g} id={`ls-${g}`} label={t(`ledger.group.${g}`)} items={settings.groups[g]}
              onChange={v => {
                // A category lives in one group only.
                const others = (['direct', 'operating', 'asset'] as ExpenseGroup[]).filter(x => x !== g);
                const groups = { ...settings.groups, [g]: v };
                others.forEach(o => { groups[o] = groups[o].filter(c => !v.includes(c)); });
                updateSettings({ groups });
              }} />
          ))}
          <ListEditor id="ls-methods" label={t('ledger.methods')} items={settings.methods} onChange={v => updateSettings({ methods: v.length ? v : settings.methods })} />
        </CardContent>
      </Card>
    </div>
  );
}
