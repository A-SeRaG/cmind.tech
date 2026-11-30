import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useSchoolStore, schoolBell, schoolDays, type Day, type Session } from '@/store/schoolStore';
import { useAccountStore } from '@/store/accountStore';
import { useLanguageStore } from '@/store/languageStore';
import { findClashes, toMin } from '@/lib/schedule';
import { useDayName, useSessionText } from '@/lib/scheduleLabels';
import { Hand } from 'lucide-react';

type Pick =
  | { kind: 'new'; subjectId: string; teacherId: string }
  | { kind: 'move'; sessionId: string };

const DRAG_TYPE = 'application/x-cmind-lesson';

/**
 * Place lessons on the timetable: rows are the school's periods, columns its work days.
 * Drag a lesson from the tray (or a placed lesson) onto a slot. Without a mouse: press a lesson, then a slot.
 */
export function PlacementBoard({ schoolId, classId, canEdit, onEdit }: {
  schoolId: string; classId: string; canEdit: boolean; onEdit: (s: Session) => void;
}) {
  const { t } = useTranslation();
  const { language } = useLanguageStore();
  const dayName = useDayName();
  const text = useSessionText();
  const { schools, classes, subjects, teaching, sessions, addSession, updateSession } = useSchoolStore();
  const accounts = useAccountStore(s => s.accounts);
  const school = schools.find(s => s.id === schoolId);
  const bell = schoolBell(school);
  const days = schoolDays(school);
  const cls = classes.find(c => c.id === classId);
  const mine = sessions.filter(s => s.classId === classId);
  const [picked, setPicked] = useState<Pick | null>(null);
  const [over, setOver] = useState<string | null>(null);

  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPicked(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked]);

  const subName = (id: string) => { const s = subjects.find(x => x.id === id); return s ? (language === 'ar' && s.nameAr) || s.name : '-'; };
  const subColor = (id: string) => subjects.find(x => x.id === id)?.color ?? '#94a3b8';
  const teacherName = (id: string) => accounts.find(a => a.id === id)?.name ?? '';

  // Tray: the class's planned subjects with how many sessions are still to place.
  const plan = teaching.filter(p => p.classId === classId);
  const tray = plan.length
    ? plan.map(p => ({ subjectId: p.subjectId, teacherId: p.teacherId, left: p.periodsPerWeek - mine.filter(s => s.subjectId === p.subjectId).length }))
    : subjects.filter(s => s.schoolId === schoolId).map(s => ({ subjectId: s.id, teacherId: '', left: Infinity }));

  const inSlot = (d: Day, i: number) => mine.filter(s => s.day === d && toMin(s.start) < toMin(bell[i].end) && toMin(bell[i].start) < toMin(s.end));
  const outside = mine.filter(s => !days.includes(s.day) || !bell.some((_, i) => inSlot(s.day, i).includes(s)));

  const place = (p: Pick, d: Day, i: number) => {
    const slot = { day: d, start: bell[i].start, end: bell[i].end };
    const existing = p.kind === 'move' ? sessions.find(s => s.id === p.sessionId) : undefined;
    if (p.kind === 'move' && !existing) return;
    const candidate = existing
      ? { ...existing, ...slot }
      : { schoolId, classId, subjectId: (p as Extract<Pick, { kind: 'new' }>).subjectId, teacherId: (p as Extract<Pick, { kind: 'new' }>).teacherId, room: cls?.room ?? '', ...slot };
    const clashes = findClashes(candidate, sessions);
    const block = clashes.find(c => c.kind !== 'room');
    if (block) {
      const x = text(block.with);
      toast.error(t(`sched.clash.${block.kind}`, { day: dayName(block.with.day), time: `${block.with.start}–${block.with.end}`, subject: x.subject, cls: x.className, school: x.school }));
      return;
    }
    if (existing) updateSession(existing.id, slot); else addSession(candidate);
    const room = clashes.find(c => c.kind === 'room');
    if (room) toast.warning(t('board.roomShared', { room: candidate.room }));
    else toast.success(existing ? t('board.moved', { day: dayName(d), n: i + 1 }) : t('board.placed', { subject: subName(candidate.subjectId), day: dayName(d), n: i + 1 }));
    setPicked(null);
  };

  const readDrag = (e: React.DragEvent): Pick | null => {
    try { return JSON.parse(e.dataTransfer.getData(DRAG_TYPE)); } catch { return null; }
  };
  const startDrag = (e: React.DragEvent, p: Pick) => {
    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(p));
    e.dataTransfer.effectAllowed = 'move';
  };
  const pickedLabel = picked?.kind === 'new' ? subName(picked.subjectId)
    : picked ? subName(sessions.find(s => s.id === picked.sessionId)?.subjectId ?? '') : '';

  return (
    <div className="space-y-4">
      {canEdit && (
        <div className="rounded-xl border bg-muted/30 p-3">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h3 className="text-sm font-semibold">{t('board.tray')}</h3>
            <p className="text-xs text-muted-foreground hidden sm:flex items-center gap-1"><Hand className="w-3.5 h-3.5" />{t('board.how')}</p>
          </div>
          {tray.length === 0 ? <p className="text-sm text-muted-foreground">{t('school.noSubjects')}</p> : (
            <ul className="flex flex-wrap gap-2">
              {tray.map(item => {
                const done = item.left <= 0;
                const on = picked?.kind === 'new' && picked.subjectId === item.subjectId;
                return (
                  <li key={item.subjectId}>
                    <button type="button" draggable={!done} disabled={done}
                      onDragStart={e => startDrag(e, { kind: 'new', subjectId: item.subjectId, teacherId: item.teacherId })}
                      onClick={() => setPicked(on ? null : { kind: 'new', subjectId: item.subjectId, teacherId: item.teacherId })}
                      aria-pressed={on}
                      className={`lift flex items-center gap-2 rounded-lg border bg-card ps-2 pe-3 py-1.5 text-sm border-s-4 ${done ? 'opacity-50 cursor-default' : 'cursor-grab active:cursor-grabbing hover:bg-accent'} ${on ? 'ring-2 ring-primary' : ''}`}
                      style={{ borderInlineStartColor: subColor(item.subjectId) }}>
                      <span className="font-medium">{subName(item.subjectId)}</span>
                      {item.teacherId && <span className="text-xs text-muted-foreground">{teacherName(item.teacherId)}</span>}
                      <span className={`text-xs rounded px-1.5 py-0.5 ${done ? 'bg-primary/15 text-primary' : 'bg-muted'}`}>
                        {done ? t('board.allPlaced') : Number.isFinite(item.left) ? t('board.left', { count: item.left }) : t('board.any')}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {picked && (
            <p className="text-sm text-primary mt-2" role="status">{t('board.pickSlot', { subject: pickedLabel })}</p>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1 text-sm min-w-[640px]">
          <thead>
            <tr>
              <th scope="col" className="w-28 text-start font-medium text-muted-foreground p-1">{t('sched.period')}</th>
              {days.map(d => <th key={d} scope="col" className="text-start font-semibold p-1">{dayName(d)}</th>)}
            </tr>
          </thead>
          <tbody>
            {bell.map((b, i) => (
              <tr key={i}>
                <th scope="row" className="align-top text-start font-normal p-1">
                  <span className="block font-medium">{t('sched.periodN', { n: i + 1 })}</span>
                  <span className="block text-xs text-muted-foreground tabular-nums" dir="ltr">{b.start}–{b.end}</span>
                </th>
                {days.map(d => {
                  const here = inSlot(d, i);
                  const id = `${d}-${i}`;
                  const target = canEdit && here.length === 0;
                  return (
                    <td key={d} className={`align-top rounded-lg h-16 p-1 transition-colors duration-150 ${over === id ? 'bg-primary/15 outline outline-2 outline-primary' : here.length ? '' : 'bg-muted/40'}`}
                      onDragOver={canEdit ? e => { e.preventDefault(); setOver(id); } : undefined}
                      onDragLeave={canEdit ? () => setOver(o => (o === id ? null : o)) : undefined}
                      onDrop={canEdit ? e => { e.preventDefault(); setOver(null); const p = readDrag(e); if (p) place(p, d, i); } : undefined}>
                      {here.map(s => (
                        <button key={s.id} type="button" draggable={canEdit} onDragStart={e => startDrag(e, { kind: 'move', sessionId: s.id })}
                          onClick={() => (picked?.kind === 'move' && picked.sessionId === s.id ? setPicked(null) : onEdit(s))}
                          disabled={!canEdit}
                          className={`pop w-full text-start rounded-md border bg-card px-2 py-1.5 border-s-4 ${canEdit ? 'cursor-grab active:cursor-grabbing hover:bg-accent' : ''}`}
                          style={{ borderInlineStartColor: subColor(s.subjectId) }}
                          aria-label={`${dayName(d)}, ${t('sched.periodN', { n: i + 1 })}: ${subName(s.subjectId)}`}>
                          <span className="block font-medium leading-tight">{subName(s.subjectId)}</span>
                          <span className={`block text-xs ${s.teacherId ? 'text-muted-foreground' : 'text-amber-600 dark:text-amber-400'}`}>{teacherName(s.teacherId) || t('school.needsTeacher')}</span>
                          {(s.start !== b.start || s.end !== b.end) && <span className="block text-xs text-muted-foreground tabular-nums" dir="ltr">{s.start}–{s.end}</span>}
                        </button>
                      ))}
                      {target && picked && (
                        <button type="button" onClick={() => place(picked, d, i)}
                          className="w-full h-full min-h-12 rounded-md border border-dashed border-primary text-xs text-primary hover:bg-primary/10"
                          aria-label={t('board.placeHere', { subject: pickedLabel, day: dayName(d), n: i + 1 })}>
                          {t('board.here')}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {outside.length > 0 && (
        <div className="rounded-lg border p-3">
          <h3 className="text-sm font-semibold mb-2">{t('board.outside')}</h3>
          <ul className="flex flex-wrap gap-2">
            {outside.map(s => (
              <li key={s.id}>
                <button type="button" draggable={canEdit} onDragStart={e => startDrag(e, { kind: 'move', sessionId: s.id })} onClick={() => onEdit(s)} disabled={!canEdit}
                  className="rounded-md border bg-card px-2 py-1 text-xs border-s-4 hover:bg-accent" style={{ borderInlineStartColor: subColor(s.subjectId) }}>
                  {subName(s.subjectId)} · {dayName(s.day)} <span dir="ltr">{s.start}–{s.end}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
