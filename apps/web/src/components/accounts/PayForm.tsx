import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { usePayStore, NO_PAY, monthlyPay } from '@/store/payStore';
import { useSchoolStore } from '@/store/schoolStore';
import { workDaysInMonth } from '@/lib/schedule';
import { useMoney } from '@/lib/scheduleLabels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Set a teacher's daily rate. */
export function PayForm({ teacherId, name, onDone }: { teacherId: string; name: string; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { pay, setPay } = usePayStore();
  const sessions = useSchoolStore(s => s.sessions).filter(s => s.teacherId === teacherId);
  const [rate, setRate] = useState(String((pay[teacherId] ?? NO_PAY).perDay || ''));
  const perDay = Math.max(0, Math.round(Number(rate) || 0));
  const now = new Date();
  const preview = monthlyPay({ perDay, currency: 'EGP' }, workDaysInMonth(sessions, now.getFullYear(), now.getMonth()));

  return (
    <form onSubmit={e => { e.preventDefault(); setPay(teacherId, { perDay, currency: 'EGP' }); toast.success(t('pay.saved')); onDone(); }}>
      <DialogHeader>
        <DialogTitle>{t('pay.title', { name })}</DialogTitle>
        <DialogDescription>{t('pay.text')}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4 py-4">
        <div className="space-y-1.5 max-w-xs">
          <Label htmlFor="pf-rate">{t('pay.perDay')}</Label>
          <Input id="pf-rate" type="number" min={0} inputMode="numeric" dir="ltr" value={rate} onChange={e => setRate(e.target.value)} placeholder="0" autoFocus />
        </div>
        <p className="text-sm rounded-lg bg-muted/50 p-3" role="status">
          {t('pay.preview', { count: preview.workDays, total: money(preview.total) })}
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit">{t('common.save')}</Button>
      </DialogFooter>
    </form>
  );
}
