import { useTranslation } from 'react-i18next';
import { embedUrl } from '@/lib/lessons/logic';
import type { Block, Slide } from '@/lib/lessons/types';
import { cn } from '@/lib/utils';
import { Fill, Match, Mcq, Order, TrueFalse } from './Interactions';
import { AlertTriangle, ImageIcon, Info, Lightbulb, PlayCircle } from 'lucide-react';

/**
 * Draws one slide. Blocks with a box are placed where PowerPoint (or the editor) put them; the rest
 * stack top to bottom. Blocks whose animation step is ahead of `step` wait, hidden, for their click.
 */
export interface SlideViewProps {
  slide: Slide;
  ratio?: number;
  step?: number;                         // Infinity = everything shown
  mode: 'play' | 'edit' | 'thumb';
  images: Record<string, string>;        // path → signed link
  selected?: string | null;
  onSelect?: (id: string) => void;
  onSolved?: (blockId: string, correct: boolean) => void;
  reveal?: boolean;
  watermark?: string;
  className?: string;
}

export function SlideView({ slide, ratio = 16 / 9, step = Infinity, mode, images, selected, onSelect, onSolved, reveal, watermark, className }: SlideViewProps) {
  const flow = slide.blocks.filter(b => !b.box);
  const boxed = slide.blocks.filter(b => b.box);
  // Free-standing blocks added to a slide with a placed title (as imported slides have) start below it.
  const flowTop = Math.min(60, Math.max(0, ...boxed.filter(b => b.type === 'heading' && b.box!.y < 30).map(b => b.box!.y + b.box!.h)));
  // Blocks appearing on the same click come in one after another.
  const order = new Map<string, number>();
  const seen = new Map<number, number>();
  for (const b of slide.blocks) { const s = b.anim?.step ?? 0; const n = seen.get(s) ?? 0; order.set(b.id, n); seen.set(s, n + 1); }

  const wrap = (b: Block, child: React.ReactNode, style?: React.CSSProperties) => {
    const s = b.anim?.step ?? 0;
    const shown = mode !== 'play' || s <= step;
    const delay = mode === 'play' ? (b.anim?.delay ?? 0) * 1000 + (order.get(b.id) ?? 0) * 110 : 0;
    return (
      <div key={b.id} data-block={b.id} className={cn('lx-anim', b.box && 'lx-box', mode === 'edit' && 'cursor-pointer rounded-[0.6cqw] outline-offset-[0.3cqw] hover:outline hover:outline-[0.2cqw] hover:outline-primary/40',
        selected === b.id && 'outline outline-[0.3cqw] outline-primary')}
        data-effect={mode === 'play' ? b.anim?.effect ?? 'none' : 'none'} data-shown={shown}
        style={{ ...style, '--d': `${delay}ms` } as React.CSSProperties}
        onClick={mode === 'edit' ? e => { e.stopPropagation(); onSelect?.(b.id); } : undefined}>
        {child}
      </div>
    );
  };

  return (
    <div className={cn('lx-stage lx-protect', className)} style={{ aspectRatio: String(ratio), background: slide.bg }}
      onContextMenu={e => e.preventDefault()} onDragStart={e => e.preventDefault()} dir="auto">
      {flow.length > 0 && (
        <div className="lx-flow" style={flowTop ? { top: `${flowTop}%`, paddingTop: '1.5cqw' } : undefined}>
          {flow.map(b => wrap(b, <BlockView block={b} mode={mode} images={images} onSolved={onSolved} reveal={reveal} />))}
        </div>
      )}
      {boxed.map(b => wrap(b, <BlockView block={b} mode={mode} images={images} onSolved={onSolved} reveal={reveal} />,
        { left: `${b.box!.x}%`, top: `${b.box!.y}%`, width: `${b.box!.w}%`, height: `${b.box!.h}%` }))}
      {watermark && mode === 'play' && (
        <div className="lx-watermark" aria-hidden>{Array.from({ length: 12 }, (_, i) => <span key={i}>{watermark}</span>)}</div>
      )}
    </div>
  );
}

const alignCls = (a?: string) => (a === 'center' ? 'text-center' : a === 'end' ? 'text-end' : 'text-start');

function BlockView({ block: b, mode, images, onSolved, reveal }: { block: Block; mode: SlideViewProps['mode']; images: Record<string, string>; onSolved?: SlideViewProps['onSolved']; reveal?: boolean }) {
  const { t } = useTranslation();
  const q = { mode, reveal, onSolved };
  switch (b.type) {
    case 'heading':
      return <div role="heading" aria-level={b.level} className={cn('lx-u font-bold tracking-tight', alignCls(b.align ?? (b.level === 1 && !b.box ? 'center' : undefined)))}
        style={{ '--s': b.size ?? (b.level === 1 ? 52 : 36) } as React.CSSProperties}>{b.text}</div>;
    case 'text':
      return <div className={cn('lx-u whitespace-pre-line', alignCls(b.align), b.bold && 'font-semibold')} style={{ '--s': b.size ?? 22, color: b.color } as React.CSSProperties}>{b.text}</div>;
    case 'image': {
      const url = images[b.path];
      return url
        ? <img src={url} alt={b.alt} draggable={false} className={cn('h-full w-full', b.fit === 'cover' ? 'object-cover' : 'object-contain', !b.box && 'max-h-[34cqw]')} />
        : <div className="grid h-full min-h-[12cqw] w-full place-items-center rounded-[1cqw] bg-muted text-muted-foreground"><ImageIcon className="size-[4cqw]" aria-label={b.alt || t('lesson.image')} /></div>;
    }
    case 'code':
      return <pre dir="ltr" className="lx-u h-full overflow-auto rounded-[1cqw] bg-[#0b1720] p-[1.6cqw] font-mono text-[#cfe8ee]" style={{ '--s': 18 } as React.CSSProperties}><code>{b.code}</code></pre>;
    case 'video': {
      const src = embedUrl(b.url);
      if (mode !== 'play' || !src) return <div className="grid aspect-video w-full place-items-center rounded-[1cqw] bg-muted text-muted-foreground"><PlayCircle className="size-[5cqw]" aria-label={t('lesson.video')} /></div>;
      return <iframe src={src} title={t('lesson.video')} className="aspect-video w-full rounded-[1cqw] border-0" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" loading="lazy" />;
    }
    case 'callout': {
      const Icon = b.tone === 'warn' ? AlertTriangle : b.tone === 'tip' ? Lightbulb : Info;
      return (
        <div className={cn('lx-u flex gap-[1.2cqw] rounded-[1.2cqw] border-s-[0.6cqw] p-[1.6cqw]',
          b.tone === 'warn' ? 'border-amber-500 bg-amber-500/10' : b.tone === 'tip' ? 'border-emerald-500 bg-emerald-500/10' : 'border-primary bg-primary/10')} style={{ '--s': 20 } as React.CSSProperties}>
          <Icon className="mt-[0.3cqw] size-[2.4cqw] shrink-0" aria-hidden /><p className="whitespace-pre-line">{b.text}</p>
        </div>
      );
    }
    case 'mcq': return <div className="lx-u" style={{ '--s': 20 } as React.CSSProperties}><Mcq key={qKey(b)} block={b} {...q} /></div>;
    case 'truefalse': return <div className="lx-u" style={{ '--s': 20 } as React.CSSProperties}><TrueFalse key={qKey(b)} block={b} {...q} /></div>;
    case 'fill': return <div className="lx-u" style={{ '--s': 20 } as React.CSSProperties}><Fill key={qKey(b)} block={b} {...q} /></div>;
    case 'order': return <div className="lx-u" style={{ '--s': 20 } as React.CSSProperties}><Order key={qKey(b)} block={b} {...q} /></div>;
    case 'match': return <div className="lx-u" style={{ '--s': 20 } as React.CSSProperties}><Match key={qKey(b)} block={b} {...q} /></div>;
  }
}

/** Questions keep their own answer state, so a change to the question itself starts it afresh. */
const qKey = (b: Block) => JSON.stringify(b, (k, v) => (k === 'anim' || k === 'box' ? undefined : v));
