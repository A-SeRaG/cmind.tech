import { useTranslation } from 'react-i18next';
import type { Day, Session } from '@/store/schoolStore';
import { byTime } from '@/lib/schedule';
import { useDayName, useSessionText } from '@/lib/scheduleLabels';
import { Plus } from 'lucide-react';

/**
 * A school week as columns of days, each with its sessions in time order.
 * Works with any session times (no fixed grid), so editing one session's time never breaks the layout.
 */
export function WeekGrid({ sessions, days, show, onAdd, onEdit, today }: {
  sessions: Session[];
  days: Day[];
  /** Which details to print on each card (the one you filtered by is hidden). */
  show: { class?: boolean; teacher?: boolean; school?: boolean };
  onAdd?: (day: Day) => void;
  onEdit?: (s: Session) => void;
  today?: Day;
}) {
  const { t } = useTranslation();
  const dayName = useDayName();
  const text = useSessionText();

  return (
    <div className="grid gap-3 overflow-x-auto pb-2" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(150px, 1fr))` }}>
      {days.map(d => {
        const list = sessions.filter(s => s.day === d).sort(byTime);
        const isToday = d === today;
        return (
          <section key={d} aria-label={dayName(d)} className={`rounded-xl border p-2 flex flex-col gap-2 min-h-40 ${isToday ? 'border-primary bg-primary/5' : 'bg-muted/30'}`}>
            <h3 className="text-sm font-semibold px-1 flex items-center justify-between">
              <span>{dayName(d)}</span>
              {isToday && <span className="text-xs font-medium text-primary">{t('sched.today')}</span>}
            </h3>
            {list.length === 0 && <p className="text-xs text-muted-foreground px-1">{t('sched.free')}</p>}
            {list.map(s => {
              const x = text(s);
              const body = (
                <>
                  <span className="block text-xs tabular-nums text-muted-foreground" dir="ltr">{s.start} – {s.end}</span>
                  <span className="block font-medium text-sm leading-snug">{x.subject}</span>
                  {show.class && <span className="block text-xs">{x.className}</span>}
                  {show.teacher && <span className={`block text-xs ${x.teacher ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400'}`}>{x.teacher || t('school.needsTeacher')}</span>}
                  {show.school && x.school && <span className="block text-xs text-muted-foreground">{x.school}</span>}
                  {s.room && <span className="block text-xs text-muted-foreground">{t('school.room')} {s.room}</span>}
                </>
              );
              const cls = 'pop w-full rounded-lg border bg-card px-2.5 py-2 text-start border-s-4';
              return onEdit ? (
                <button key={s.id} type="button" onClick={() => onEdit(s)} style={{ borderInlineStartColor: x.color }}
                  className={`${cls} hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                  aria-label={`${dayName(d)} ${s.start}–${s.end}, ${x.subject}, ${x.className}`}>
                  {body}
                </button>
              ) : <div key={s.id} className={cls} style={{ borderInlineStartColor: x.color }}>{body}</div>;
            })}
            {onAdd && (
              <button type="button" onClick={() => onAdd(d)}
                className="mt-auto flex items-center justify-center gap-1 rounded-lg border border-dashed py-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${t('sched.addSession')}: ${dayName(d)}`}>
                <Plus className="w-3.5 h-3.5" />{t('sched.add')}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
