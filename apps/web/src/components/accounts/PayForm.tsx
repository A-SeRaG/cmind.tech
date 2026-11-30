import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { usePayStore, NO_PAY, monthlyPay } from '@/store/payStore';
import { useSchoolStore } from '@/store/schoolStore';
import { sessionsInMonth } from '@/lib/schedule';
import { useMoney } from '@/lib/scheduleLabels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Set a teacher's pay: a fixed monthly amount, a rate per session, or both. */
export function PayForm({ teacherId, name, onDone }: { teacherId: string; name: string; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { pay, setPay } = usePayStore();
  const sessions = useSchoolStore(s => s.sessions).filter(s => s.teacherId === teacherId);
  const cur = pay[teacherId] ?? NO_PAY;
  const [base, setBase] = useState(String(cur.base || ''));
  const [rate, setRate] = useState(String(cur.perSession || ''));
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  const now = new Date();
  const preview = monthlyPay({ base: num(base), perSession: num(rate), currency: 'EGP' }, sessionsInMonth(sessions, now.getFullYear(), now.getMonth()));

  return (
    <form onSubmit={e => { e.preventDefault(); setPay(teacherId, { base: num(base), perSession: num(rate), currency: 'EGP' }); toast.success(t('pay.saved')); onDone(); }}>
      <DialogHeader>
        <DialogTitle>{t('pay.title', { name })}</DialogTitle>
        <DialogDescription>{t('pay.text')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pf-base">{t('pay.base')}</Label>
          <Input id="pf-base" type="number" min={0} inputMode="numeric" dir="ltr" value={base} onChange={e => setBase(e.target.value)} placeholder="0" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-rate">{t('pay.perSession')}</Label>
          <Input id="pf-rate" type="number" min={0} inputMode="numeric" dir="ltr" value={rate} onChange={e => setRate(e.target.value)} placeholder="0" />
        </div>
        <p className="sm:col-span-2 text-sm rounded-lg bg-muted/50 p-3" role="status">
          {t('pay.preview', { sessions: preview.sessionCount, total: money(preview.total) })}
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit">{t('common.save')}</Button>
      </DialogFooter>
    </form>
  );
}
