import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { checkFill, checkMatch, checkMcq, checkOrder, parseFill, shuffled } from '@/lib/lessons/logic';
import type { FillBlock, MatchBlock, McqBlock, OrderBlock, QuestionBlock, TrueFalseBlock } from '@/lib/lessons/types';
import { celebrate } from './celebrate';
import { cn } from '@/lib/utils';
import { ArrowDown, ArrowUp, Check, GripVertical, RotateCcw, X } from 'lucide-react';

/**
 * The interactive parts of a lesson. Each one checks the answer in the browser, then:
 * right → green, a confetti burst and onSolved(true) (points); wrong → a shake, red, a hint, try again.
 * mode 'edit' / 'thumb' shows them inert; reveal shows the answer (teachers presenting).
 */
export interface QProps<B> { block: B; mode: 'play' | 'edit' | 'thumb'; reveal?: boolean; onSolved?: (id: string, correct: boolean) => void }
type Status = 'idle' | 'right' | 'wrong';

function useResult(block: QuestionBlock, onSolved?: QProps<QuestionBlock>['onSolved']) {
  const [status, setStatus] = useState<Status>('idle');
  const [shakeKey, setShakeKey] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const report = (ok: boolean) => {
    setStatus(ok ? 'right' : 'wrong');
    if (ok) {
      const r = ref.current?.getBoundingClientRect();
      if (r) celebrate(r.left + r.width / 2, r.top + r.height / 3);
      navigator.vibrate?.(20);
    } else setShakeKey(k => k + 1);
    onSolved?.(block.id, ok);
  };
  return { status, setStatus, shakeKey, ref, report };
}

function Shell({ title, status, shakeKey, refEl, explain, children, onCheck, onRetry, canCheck, inert }: {
  title: React.ReactNode; status: Status; shakeKey: number; refEl: React.RefObject<HTMLDivElement | null>; explain?: string;
  children: React.ReactNode; onCheck: () => void; onRetry: () => void; canCheck: boolean; inert: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div ref={refEl} key={shakeKey} className={cn('lx-q rounded-[1.4cqw] border-[0.25cqw] p-[2cqw] transition-colors duration-300',
      status === 'right' && 'border-emerald-500 bg-emerald-500/10', status === 'wrong' && 'border-red-500 bg-red-500/5 lx-shake',
      status === 'idle' && 'border-border bg-background/60')}>
      <p className="font-semibold mb-[1.4cqw]" style={{ fontSize: 'calc(24 * 100cqw / 960)' }}>{title}</p>
      {children}
      <div className="mt-[1.6cqw] flex flex-wrap items-center gap-[1.2cqw]" style={{ fontSize: 'calc(18 * 100cqw / 960)' }}>
        {status !== 'right' && (
          <button type="button" disabled={inert || !canCheck} onClick={onCheck}
            className="rounded-[0.8cqw] bg-primary px-[2cqw] py-[0.8cqw] font-semibold text-primary-foreground transition-transform active:scale-95 disabled:opacity-40">
            {t('lesson.check')}
          </button>
        )}
        {status === 'right' && <span role="status" className="inline-flex items-center gap-[0.6cqw] font-semibold text-emerald-600 dark:text-emerald-400"><Check className="size-[2.2cqw]" />{t('lesson.right')}</span>}
        {status === 'wrong' && (
          <>
            <span role="status" className="inline-flex items-center gap-[0.6cqw] font-semibold text-red-600"><X className="size-[2.2cqw]" />{t('lesson.wrong')}</span>
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-[0.5cqw] underline underline-offset-4"><RotateCcw className="size-[1.8cqw]" />{t('lesson.tryAgain')}</button>
          </>
        )}
      </div>
      {status !== 'idle' && explain && <p className="mt-[1.2cqw] text-muted-foreground" style={{ fontSize: 'calc(17 * 100cqw / 960)' }}>{explain}</p>}
    </div>
  );
}

const optionCls = (sel: boolean, state?: 'right' | 'wrong') => cn(
  'w-full rounded-[1cqw] border-[0.2cqw] px-[1.6cqw] py-[1cqw] text-start transition-[background-color,border-color,transform] duration-200 active:scale-[0.98]',
  sel ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent/60',
  state === 'right' && 'border-emerald-500 bg-emerald-500/15', state === 'wrong' && 'border-red-500 bg-red-500/10');

export function Mcq({ block, mode, reveal, onSolved }: QProps<McqBlock>) {
  const { t } = useTranslation();
  const r = useResult(block, onSolved);
  const [picked, setPicked] = useState<string[]>([]);
  const multi = block.correct.length > 1;
  const inert = mode !== 'play';
  const options = useMemo(() => shuffled(block.options, block.id), [block.options, block.id]);
  const toggle = (id: string) => {
    if (inert || r.status === 'right') return;
    r.setStatus('idle');
    setPicked(p => (multi ? (p.includes(id) ? p.filter(x => x !== id) : [...p, id]) : [id]));
  };
  return (
    <Shell title={<>{block.question}{multi && <span className="ms-[0.8cqw] font-normal text-muted-foreground">({t('lesson.pickAll')})</span>}</>}
      status={r.status} shakeKey={r.shakeKey} refEl={r.ref} explain={block.explain} inert={inert}
      canCheck={picked.length > 0} onCheck={() => r.report(checkMcq(block, picked))} onRetry={() => { r.setStatus('idle'); setPicked([]); }}>
      <div role={multi ? 'group' : 'radiogroup'} className="grid gap-[1cqw] sm:grid-cols-2">
        {options.map(o => {
          const sel = picked.includes(o.id);
          const shown = reveal || r.status === 'right';
          return (
            <button key={o.id} type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={sel} disabled={inert}
              onClick={() => toggle(o.id)} className={optionCls(sel, shown && block.correct.includes(o.id) ? 'right' : r.status === 'wrong' && sel ? 'wrong' : undefined)}>
              {o.text}
            </button>
          );
        })}
      </div>
    </Shell>
  );
}

export function TrueFalse({ block, mode, reveal, onSolved }: QProps<TrueFalseBlock>) {
  const { t } = useTranslation();
  const r = useResult(block, onSolved);
  const [pick, setPick] = useState<boolean | null>(null);
  const inert = mode !== 'play';
  return (
    <Shell title={block.statement} status={r.status} shakeKey={r.shakeKey} refEl={r.ref} explain={block.explain} inert={inert}
      canCheck={pick !== null} onCheck={() => r.report(pick === block.answer)} onRetry={() => { r.setStatus('idle'); setPick(null); }}>
      <div role="radiogroup" className="grid grid-cols-2 gap-[1cqw]">
        {[true, false].map(v => (
          <button key={String(v)} type="button" role="radio" aria-checked={pick === v} disabled={inert}
            onClick={() => { if (r.status !== 'right') { r.setStatus('idle'); setPick(v); } }}
            className={optionCls(pick === v, (reveal || r.status === 'right') && v === block.answer ? 'right' : r.status === 'wrong' && pick === v ? 'wrong' : undefined)}>
            {v ? t('lesson.true') : t('lesson.false')}
          </button>
        ))}
      </div>
    </Shell>
  );
}

export function Fill({ block, mode, reveal, onSolved }: QProps<FillBlock>) {
  const { t } = useTranslation();
  const r = useResult(block, onSolved);
  const parts = useMemo(() => parseFill(block.text), [block.text]);
  const blanks = parts.filter(p => p.kind === 'blank').length;
  const [values, setValues] = useState<string[]>([]);
  const [marks, setMarks] = useState<boolean[]>([]);
  const inert = mode !== 'play';
  return (
    <Shell title={t('lesson.fillTitle')} status={r.status} shakeKey={r.shakeKey} refEl={r.ref} explain={block.explain} inert={inert}
      canCheck={values.filter(Boolean).length === blanks}
      onCheck={() => { const m = checkFill(block, values); setMarks(m); r.report(m.every(Boolean)); }}
      onRetry={() => { r.setStatus('idle'); setMarks([]); }}>
      <p className="leading-[2.2]" style={{ fontSize: 'calc(22 * 100cqw / 960)' }}>
        {parts.map((p, i) => p.kind === 'text' ? <span key={i}>{p.text}</span> : (
          <input key={i} aria-label={t('lesson.blank', { n: p.index + 1 })} disabled={inert || r.status === 'right'} dir="auto"
            value={reveal ? p.answers[0] : values[p.index] ?? ''} autoComplete="off" spellCheck={false}
            onChange={e => { r.setStatus('idle'); setMarks([]); setValues(v => { const n = [...v]; n[p.index] = e.target.value; return n; }); }}
            className={cn('mx-[0.4cqw] inline-block rounded-[0.6cqw] border-b-[0.3cqw] bg-muted/60 px-[0.8cqw] text-center outline-none focus:border-primary',
              marks[p.index] === true && 'border-emerald-500 bg-emerald-500/10', marks[p.index] === false && 'border-red-500 bg-red-500/10')}
            style={{ width: `${Math.max(5, Math.max(...p.answers.map(a => a.length)) + 2)}ch` }} />
        ))}
      </p>
    </Shell>
  );
}

export function Order({ block, mode, reveal, onSolved }: QProps<OrderBlock>) {
  const { t } = useTranslation();
  const r = useResult(block, onSolved);
  const [order, setOrder] = useState(() => shuffled(block.items, block.id));
  const [drag, setDrag] = useState<number | null>(null);
  const inert = mode !== 'play' || r.status === 'right';
  const list = reveal ? block.items : order;
  const move = (from: number, to: number) => {
    if (inert || to < 0 || to >= order.length) return;
    r.setStatus('idle');
    setOrder(o => { const n = [...o]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n; });
  };
  return (
    <Shell title={block.prompt} status={r.status} shakeKey={r.shakeKey} refEl={r.ref} explain={block.explain} inert={mode !== 'play'}
      canCheck onCheck={() => r.report(checkOrder(block, order))} onRetry={() => r.setStatus('idle')}>
      <ol className="grid gap-[0.8cqw]" aria-label={t('lesson.orderHint')}>
        {list.map((item, i) => (
          <li key={item} draggable={!inert}
            onDragStart={() => setDrag(i)} onDragOver={e => { e.preventDefault(); if (drag !== null && drag !== i) { move(drag, i); setDrag(i); } }} onDragEnd={() => setDrag(null)}
            className={cn('flex items-center gap-[1cqw] rounded-[1cqw] border-[0.2cqw] bg-background px-[1.2cqw] py-[0.8cqw] transition-[transform,box-shadow] duration-200',
              drag === i && 'scale-[1.02] shadow-lg', r.status === 'right' && 'border-emerald-500', !inert && 'cursor-grab')}>
            <GripVertical className="size-[2cqw] text-muted-foreground" aria-hidden />
            <span className="font-mono text-muted-foreground">{i + 1}</span>
            <span className="flex-1">{item}</span>
            {!inert && (
              <span className="flex gap-[0.4cqw]">
                <button type="button" aria-label={t('lesson.moveUp', { item })} onClick={() => move(i, i - 1)} disabled={i === 0} className="rounded p-[0.4cqw] hover:bg-accent disabled:opacity-30"><ArrowUp className="size-[1.8cqw]" /></button>
                <button type="button" aria-label={t('lesson.moveDown', { item })} onClick={() => move(i, i + 1)} disabled={i === list.length - 1} className="rounded p-[0.4cqw] hover:bg-accent disabled:opacity-30"><ArrowDown className="size-[1.8cqw]" /></button>
              </span>
            )}
          </li>
        ))}
      </ol>
    </Shell>
  );
}

export function Match({ block, mode, reveal, onSolved }: QProps<MatchBlock>) {
  const { t } = useTranslation();
  const r = useResult(block, onSolved);
  const rights = useMemo(() => shuffled(block.pairs.map(p => p.right), block.id), [block.pairs, block.id]);
  const [picks, setPicks] = useState<string[]>([]);
  const [marks, setMarks] = useState<boolean[]>([]);
  const inert = mode !== 'play' || r.status === 'right';
  return (
    <Shell title={block.prompt} status={r.status} shakeKey={r.shakeKey} refEl={r.ref} explain={block.explain} inert={mode !== 'play'}
      canCheck={picks.filter(Boolean).length === block.pairs.length}
      onCheck={() => { const m = checkMatch(block, picks); setMarks(m); r.report(m.every(Boolean)); }}
      onRetry={() => { r.setStatus('idle'); setMarks([]); }}>
      <div className="grid gap-[0.8cqw]">
        {block.pairs.map((p, i) => (
          <label key={i} className={cn('grid grid-cols-2 items-center gap-[1.2cqw] rounded-[1cqw] border-[0.2cqw] px-[1.2cqw] py-[0.6cqw]',
            marks[i] === true && 'border-emerald-500 bg-emerald-500/10', marks[i] === false && 'border-red-500 bg-red-500/5')}>
            <span className="font-medium">{p.left}</span>
            <select disabled={inert} value={reveal ? p.right : picks[i] ?? ''} aria-label={t('lesson.matchFor', { item: p.left })}
              onChange={e => { r.setStatus('idle'); setMarks([]); setPicks(v => { const n = [...v]; n[i] = e.target.value; return n; }); }}
              className="rounded-[0.6cqw] border bg-background px-[0.8cqw] py-[0.4cqw]">
              <option value="">{t('lesson.choose')}</option>
              {rights.map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
        ))}
      </div>
    </Shell>
  );
}
