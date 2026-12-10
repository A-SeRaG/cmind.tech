import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useLedgerStore } from '@/store/ledgerStore';
import { useAccountStore } from '@/store/accountStore';
import { useLanguageStore } from '@/store/languageStore';
import { useLedgerText } from '@/lib/ledgerLabels';
import { stamp } from '@/lib/download';
import { todayIso } from '@/lib/tasks';
import { Button } from '@/components/ui/button';
import { FileSpreadsheet, Loader2 } from 'lucide-react';

/** Download the whole set of books as one Excel file (also opens in Google Sheets). */
export function ExcelButton({ variant = 'outline' }: { variant?: 'outline' | 'default' }) {
  const { t } = useTranslation();
  const L = useLedgerText();
  const isRTL = useLanguageStore(s => s.isRTL);
  const accounts = useAccountStore(s => s.accounts);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const { buildBooksWorkbook } = await import('@/lib/ledgerExcel');
      const { settings, txns, contracts, visits, payouts, transfers } = useLedgerStore.getState();
      const buf = await buildBooksWorkbook({ settings, txns, contracts, visits, payouts, transfers }, {
        t: (k, v) => t(k, v ?? {}), cat: L.cat, method: L.method, school: L.school, rtl: isRTL, today: todayIso(),
        person: id => (id ? accounts.find(a => a.id === id)?.name ?? '' : ''),
      });
      const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a');
      a.href = url; a.download = `cmind-books-${stamp()}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success(t('excel.done'));
    } catch (e) {
      console.error(e);
      toast.error(t('excel.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant={variant} onClick={run} disabled={busy}>
      {busy ? <Loader2 className="w-4 h-4 me-2 animate-spin" /> : <FileSpreadsheet className="w-4 h-4 me-2" />}{t('excel.download')}
    </Button>
  );
}
