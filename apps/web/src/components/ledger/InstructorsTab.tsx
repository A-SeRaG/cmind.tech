import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useAccountStore } from '@/store/accountStore';
import { useLedgerStore } from '@/store/ledgerStore';
import { usePayStore } from '@/store/payStore';
import { useSchoolStore } from '@/store/schoolStore';
import { instructorMonth, splitPayout, monthOf } from '@/lib/ledger';
import { useLedgerText, thisMonth } from '@/lib/ledgerLabels';
import { useMoney } from '@/lib/scheduleLabels';
import { todayIso } from '@/lib/tasks';
import { PayForm } from '@/components/accounts/PayForm';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CalendarPlus, ChevronDown, ChevronUp, HandCoins, Trash2, Wand2 } from 'lucide-react';

type Row = { id: string; name: string; schoolId: string; rate: number };

export function InstructorsTab() {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const accounts = useAccountStore(s => s.accounts);
  const pay = usePayStore(s => s.pay);
  const sessions = useSchoolStore(s => s.sessions);
  const { visits, payouts, addVisits, removeVisit, removePayout } = useLedgerStore();
  const [month, setMonth] = useState(thisMonth());
  const [by, setBy] = useState<'instructor' | 'school'>('instructor');
  const [logging, setLogging] = useState<Row | null>(null);
  const [paying, setPaying] = useState<Row | null>(null);
  const [rating, setRating] = useState<Row | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const teachers: Row[] = accounts.filter(a => a.role === 'teacher')
    .map(a => ({ id: a.id, name: a.name, schoolId: a.schoolId, rate: pay[a.id]?.perDay ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const stats = (id: string) => instructorMonth(id, month, visits, payouts);

  // Attendance from the weekly timetable: one full day per date the teacher has sessions at a school.
  const fillFromTimetable = (r: Row) => {
    if (!r.rate) { toast.error(t('ledger.setRateFirst')); return; }
    const [y, m] = month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const today = todayIso();
    const mine = sessions.filter(s => s.teacherId === r.id);
    const list: { teacherId: string; schoolId: string; date: string; days: 1; rate: number }[] = [];
    for (let d = 1; d <= last; d++) {
      const iso = `${month}-${String(d).padStart(2, '0')}`;
      if (iso > today) break;
      const dow = new Date(y, m - 1, d).getDay();
      new Set(mine.filter(s => s.day === dow).map(s => s.schoolId)).forEach(schoolId => list.push({ teacherId: r.id, schoolId, date: iso, days: 1, rate: r.rate }));
    }
    const added = addVisits(list);
    toast.success(added ? t('ledger.filled', { count: added }) : t('ledger.nothingToFill'));
  };

  const schoolsSeen = [...new Set([...visits.filter(v => monthOf(v.date) === month).map(v => v.schoolId), ...teachers.map(x => x.schoolId)])];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="it-month">{t('ledger.monthOpt')}</Label>
          <Input id="it-month" type="month" dir="ltr" className="w-44" value={month} onChange={e => e.target.value && setMonth(e.target.value)} />
        </div>
        <div role="group" aria-label={t('ledger.groupBy')} className="inline-flex rounded-lg border p-0.5 h-10">
          {(['instructor', 'school'] as const).map(k => (
            <button key={k} type="button" aria-pressed={by === k} onClick={() => setBy(k)}
              className={`px-3 rounded-md text-sm transition-colors duration-150 ${by === k ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>{t(`ledger.by.${k}`)}</button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground sm:ms-auto max-w-md">{t('ledger.instructorsText')}</p>
      </div>

      {teachers.length === 0 ? (
        <Card><CardContent className="py-10 text-center text-muted-foreground">{t('school.no_teacher')}</CardContent></Card>
      ) : by === 'instructor' ? (
        <Card>
          <CardContent className="p-2 sm:p-4">
            <Table>
              <TableHeader><TableRow>
                <TableHead>{t('ledger.instructor')}</TableHead><TableHead>{t('ledger.ratePerDay')}</TableHead><TableHead>{t('ledger.days')}</TableHead>
                <TableHead>{t('ledger.owed')}</TableHead><TableHead>{t('ledger.paidCol')}</TableHead><TableHead>{t('ledger.left')}</TableHead><TableHead className="text-end">{t('common.actions')}</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {teachers.map(r => {
                  const s = stats(r.id);
                  const expanded = open === r.id;
                  const log = visits.filter(v => v.teacherId === r.id && monthOf(v.date) === month).sort((a, b) => a.date.localeCompare(b.date));
                  const paidList = payouts.filter(p => p.teacherId === r.id && p.month === month);
                  return [
                    <TableRow key={r.id}>
                      <TableCell>
                        <button type="button" className="font-medium text-start inline-flex items-center gap-1" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.id)}>
                          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}{r.name}
                        </button>
                        <span className="block text-xs text-muted-foreground ps-5">{L.school(r.schoolId)}</span>
                      </TableCell>
                      <TableCell>
                        <button type="button" className="text-sm underline-offset-4 hover:underline" onClick={() => setRating(r)} aria-label={`${t('pay.edit')}: ${r.name}`}>
                          {r.rate ? money(r.rate) : <span className="text-amber-700 dark:text-amber-300">{t('pay.notSet')}</span>}
                        </button>
                      </TableCell>
                      <TableCell className="tabular-nums">{s.days}</TableCell>
                      <TableCell className="tabular-nums">{money(s.owed)}</TableCell>
                      <TableCell className="tabular-nums">{money(s.paid)}</TableCell>
                      <TableCell className={`tabular-nums font-medium ${s.left > 0 ? 'text-amber-700 dark:text-amber-300' : ''}`}>{money(s.left)}</TableCell>
                      <TableCell className="text-end whitespace-nowrap">
                        <Button variant="ghost" size="icon" onClick={() => (r.rate ? setLogging(r) : toast.error(t('ledger.setRateFirst')))} aria-label={`${t('ledger.logDay')}: ${r.name}`} title={t('ledger.logDay')}><CalendarPlus className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => fillFromTimetable(r)} aria-label={`${t('ledger.fill')}: ${r.name}`} title={t('ledger.fill')}><Wand2 className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="sm" disabled={s.left <= 0} onClick={() => setPaying(r)}><HandCoins className="w-4 h-4 me-1" />{t('ledger.pay')}</Button>
                      </TableCell>
                    </TableRow>,
                    expanded && (
                      <TableRow key={r.id + '-log'}>
                        <TableCell colSpan={7} className="bg-muted/30">
                          <div className="grid gap-4 md:grid-cols-2">
                            <div>
                              <p className="text-sm font-medium mb-2">{t('ledger.attendance')}</p>
                              {log.length === 0 ? <p className="text-sm text-muted-foreground">{t('ledger.noAttendance')}</p> : (
                                <ul className="space-y-1 text-sm max-h-56 overflow-y-auto">
                                  {log.map(v => (
                                    <li key={v.id} className="flex items-center gap-2">
                                      <span className="flex-1">{L.date(v.date)} · {L.school(v.schoolId)} · {v.days === 1 ? t('ledger.fullDay') : t('ledger.halfDay')}</span>
                                      <span className="tabular-nums">{money(v.days * v.rate)}</span>
                                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => removeVisit(v.id)} aria-label={`${t('common.delete')} ${L.date(v.date)}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-medium mb-2">{t('ledger.payments')}</p>
                              {paidList.length === 0 ? <p className="text-sm text-muted-foreground">{t('ledger.noPayments')}</p> : (
                                <ul className="space-y-1 text-sm">
                                  {paidList.map(p => (
                                    <li key={p.id} className="flex items-center gap-2">
                                      <span className="flex-1">{L.date(p.date)} · {Object.entries(p.perSchool).map(([k, v]) => `${L.school(k)} ${money(v)}`).join('، ')}</span>
                                      <span className="tabular-nums font-medium">{money(p.amount)}</span>
                                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => { removePayout(p.id); toast.success(t('ledger.payoutRemoved')); }} aria-label={`${t('common.delete')} ${L.date(p.date)}`}><Trash2 className="w-3.5 h-3.5" /></Button>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    ),
                  ];
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {schoolsSeen.map(schoolId => {
            const rows = teachers.map(r => ({ r, owed: stats(r.id).perSchool[schoolId] ?? 0, days: visits.filter(v => v.teacherId === r.id && v.schoolId === schoolId && monthOf(v.date) === month).reduce((n, v) => n + v.days, 0) }))
              .filter(x => x.owed > 0 || x.r.schoolId === schoolId);
            const paid = payouts.filter(p => p.month === month).reduce((n, p) => n + (p.perSchool[schoolId] ?? 0), 0);
            const owed = rows.reduce((n, x) => n + x.owed, 0);
            return (
              <Card key={schoolId}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex justify-between gap-2">
                    <h3 className="font-semibold">{L.school(schoolId)}</h3>
                    <span className="text-sm tabular-nums">{t('ledger.owed')}: {money(owed)} · {t('ledger.paidCol')}: {money(paid)}</span>
                  </div>
                  <ul className="text-sm divide-y">
                    {rows.map(x => (
                      <li key={x.r.id} className="flex justify-between py-1.5"><span>{x.r.name} <span className="text-muted-foreground">· {t('ledger.daysN', { count: x.days })}</span></span><span className="tabular-nums">{money(x.owed)}</span></li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!logging} onOpenChange={o => !o && setLogging(null)}>
        <DialogContent className="max-w-md">{logging && <LogDayForm row={logging} month={month} onDone={() => setLogging(null)} />}</DialogContent>
      </Dialog>
      <Dialog open={!!paying} onOpenChange={o => !o && setPaying(null)}>
        <DialogContent className="max-w-md">{paying && <PayoutForm row={paying} month={month} onDone={() => setPaying(null)} />}</DialogContent>
      </Dialog>
      <Dialog open={!!rating} onOpenChange={o => !o && setRating(null)}>
        <DialogContent className="max-w-lg">{rating && <PayForm teacherId={rating.id} name={rating.name} onDone={() => setRating(null)} />}</DialogContent>
      </Dialog>
    </div>
  );
}

function LogDayForm({ row, month, onDone }: { row: Row; month: string; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const schools = useSchoolStore(s => s.schools);
  const addVisits = useLedgerStore(s => s.addVisits);
  const today = todayIso();
  const [date, setDate] = useState(today.startsWith(month) ? today : `${month}-01`);
  const [schoolId, setSchoolId] = useState(row.schoolId);
  const [days, setDays] = useState<1 | 0.5>(1);
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const n = addVisits([{ teacherId: row.id, schoolId, date, days, rate: row.rate }]);
      if (n) toast.success(t('ledger.dayLogged')); else toast.error(t('ledger.dayExists'));
      onDone();
    }}>
      <DialogHeader><DialogTitle>{t('ledger.logDay')}</DialogTitle><DialogDescription>{row.name} · {t('ledger.ratePerDay')}: {money(row.rate)}</DialogDescription></DialogHeader>
      <div className="grid gap-4 py-4">
        <div className="space-y-1.5"><Label htmlFor="ld-date">{t('ledger.date')}</Label><Input id="ld-date" type="date" dir="ltr" value={date} onChange={e => setDate(e.target.value)} /></div>
        <div className="space-y-1.5">
          <Label htmlFor="ld-school">{t('school.school')}</Label>
          <NativeSelect id="ld-school" value={schoolId} onChange={e => setSchoolId(e.target.value)}>
            {schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </NativeSelect>
        </div>
        <fieldset className="flex gap-4 text-sm">
          <legend className="sr-only">{t('ledger.days')}</legend>
          <label className="flex items-center gap-2"><input type="radio" name="ld-days" checked={days === 1} onChange={() => setDays(1)} className="accent-[hsl(var(--primary))]" />{t('ledger.fullDay')} ({money(row.rate)})</label>
          <label className="flex items-center gap-2"><input type="radio" name="ld-days" checked={days === 0.5} onChange={() => setDays(0.5)} className="accent-[hsl(var(--primary))]" />{t('ledger.halfDay')} ({money(row.rate / 2)})</label>
        </fieldset>
      </div>
      <DialogFooter><Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button><Button type="submit">{t('common.save')}</Button></DialogFooter>
    </form>
  );
}

function PayoutForm({ row, month, onDone }: { row: Row; month: string; onDone: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const L = useLedgerText();
  const user = useAuthStore(s => s.user)!;
  const { visits, payouts, contracts, settings, addPayout } = useLedgerStore();
  const s = instructorMonth(row.id, month, visits, payouts);
  const [amount, setAmount] = useState(String(s.left));
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState(settings.methods[0] ?? 'cash');
  const value = Number(amount);
  const split = splitPayout(value > 0 ? value : 0, s.perSchool);
  // The school's contract running in that month, if any, so the cost lands on the right contract.
  const contractFor = (schoolId: string) => {
    const list = contracts.filter(c => c.schoolId === schoolId);
    return (list.find(c => (!c.start || c.start.slice(0, 7) <= month) && (!c.end || c.end.slice(0, 7) >= month)) ?? list[0])?.id;
  };
  return (
    <form onSubmit={e => {
      e.preventDefault();
      if (!(value > 0)) { toast.error(t('ledger.errAmount')); return; }
      addPayout({ teacherId: row.id, month, amount: value, perSchool: split, date }, method, user.id, contractFor);
      toast.success(t('ledger.paidOut', { name: row.name, amount: money(value) }));
      onDone();
    }}>
      <DialogHeader><DialogTitle>{t('ledger.payTitle', { name: row.name })}</DialogTitle><DialogDescription>{t('ledger.payText', { month: L.month(month), left: money(s.left) })}</DialogDescription></DialogHeader>
      <div className="grid gap-4 py-4 grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="po-amount">{t('ledger.amount')}</Label><Input id="po-amount" type="number" min={0} step="0.01" dir="ltr" value={amount} onChange={e => setAmount(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="po-date">{t('ledger.paidDate')}</Label><Input id="po-date" type="date" dir="ltr" value={date} onChange={e => setDate(e.target.value)} /></div>
        <div className="space-y-1.5 col-span-2">
          <Label htmlFor="po-method">{t('ledger.methodField')}</Label>
          <NativeSelect id="po-method" value={method} onChange={e => setMethod(e.target.value)}>{settings.methods.map(m => <option key={m} value={m}>{L.method(m)}</option>)}</NativeSelect>
        </div>
        <div className="col-span-2 rounded-lg bg-muted/50 p-3 text-sm" role="status">
          <p className="font-medium mb-1">{t('ledger.splitBySchool')}</p>
          <ul>{Object.entries(split).map(([k, v]) => <li key={k} className="flex justify-between"><span>{L.school(k)}</span><span className="tabular-nums">{money(v)}</span></li>)}</ul>
        </div>
      </div>
      <DialogFooter><Button type="button" variant="outline" onClick={onDone}>{t('common.cancel')}</Button><Button type="submit">{t('ledger.recordPayment')}</Button></DialogFooter>
    </form>
  );
}
