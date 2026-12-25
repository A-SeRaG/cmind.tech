import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

/**
 * Hold to confirm, for actions that delete or replace data.
 * Press and hold (mouse, touch, or Enter/Space) until the fill reaches the end; letting go early
 * cancels. Screen readers and switch devices that "click" without pressing get the action directly,
 * because they can't hold.
 */
export function HoldButton({ onConfirm, children, className, ms = 900, tone = 'danger' }: {
  onConfirm: () => void;
  children: React.ReactNode;
  className?: string;
  ms?: number;
  tone?: 'danger' | 'primary';
}) {
  const { t } = useTranslation();
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressed = useRef(false);
  const startedAt = useRef(0);
  const [hint, setHint] = useState(false);

  const stop = () => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
    // A quick tap: tell them it needs a hold.
    if (Date.now() - startedAt.current < 350) { setHint(true); setTimeout(() => setHint(false), 1600); }
  };
  const start = () => {
    if (done || timer.current) return;
    pressed.current = true;
    startedAt.current = Date.now();
    setHint(false);
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setDone(true);
      navigator.vibrate?.(12);
      onConfirm();
    }, ms);
  };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const colors = tone === 'danger'
    ? 'bg-red-600/90 text-white hover:bg-red-600 focus-visible:ring-red-500/50'
    : 'bg-primary/90 text-primary-foreground hover:bg-primary focus-visible:ring-ring/50';
  const fill = tone === 'danger' ? 'bg-red-800' : 'bg-[hsl(var(--primary)/0.6)] mix-blend-multiply';

  return (
    <button
      type="button"
      className={cn('cm-hold relative isolate inline-flex h-9 items-center justify-center overflow-hidden rounded-md px-4 text-sm font-medium select-none touch-none outline-none focus-visible:ring-[3px] transition-colors', colors, className)}
      data-holding={holding}
      data-done={done}
      style={{ '--hold-ms': `${ms}ms` } as React.CSSProperties}
      aria-description={t('common.holdHint')}
      title={t('common.holdHint')}
      onPointerDown={e => { if (e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); start(); } }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();                       // no instant click from the keyboard: hold instead
        if (!e.repeat) start();
      }}
      onKeyUp={e => { if (e.key === 'Enter' || e.key === ' ') stop(); }}
      onClick={e => {
        // A click with no press before it comes from assistive technology: act on it.
        if (e.detail === 0 && !pressed.current && !done) { setDone(true); onConfirm(); }
        pressed.current = false;
      }}
    >
      <span aria-hidden className={cn('cm-hold-fill absolute inset-0 -z-10', fill)} />
      {/* All labels share one grid cell, so the button keeps the width of the longest one and
          never moves under the finger when the text changes. */}
      <span className="grid" aria-live="polite">
        {[['idle', children], ['hold', t('common.keepHolding')], ['hint', t('common.holdHint')]].map(([k, label]) => (
          <span key={k as string} className="[grid-area:1/1] text-center"
            style={{ visibility: (holding && !done ? 'hold' : hint ? 'hint' : 'idle') === k ? 'visible' : 'hidden' }}>
            {label as React.ReactNode}
          </span>
        ))}
      </span>
    </button>
  );
}
