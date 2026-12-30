import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { useLanguageStore } from '@/store/languageStore';
import { loadLesson, signImages, type LoadedLesson } from '@/lib/lessons/api';
import { stepsOf } from '@/lib/lessons/logic';
import { SlideView } from '@/components/lessons/SlideView';
import { Handoff } from '@/components/ui/handoff';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, Maximize, Minimize, Pencil } from 'lucide-react';

/**
 * The lesson as students and teachers see it: one slide at a time, in the platform's look, with
 * click-by-click entrance animations and questions that answer back. Nothing to download: the lesson
 * arrives as data for signed-in members only, pictures through expiring links, with the viewer's name
 * across the slide.
 */
export function LessonPlayer() {
  const { trackId = '', lessonId = '' } = useParams();
  const [params] = useSearchParams();
  const { t } = useTranslation();
  const user = useAuthStore(s => s.user)!;
  const isAdmin = user.role === 'admin';
  const isStaff = user.role !== 'student';
  const ar = useLanguageStore(s => s.language) === 'ar';
  const { tracks, openLesson, awardInteractive } = useGamificationStore();
  const meta = tracks.find(x => x.id === trackId)?.lessons.find(l => l.id === lessonId);

  const [lesson, setLesson] = useState<LoadedLesson | null | 'error'>(null);
  const [loaded, setLoaded] = useState(false);
  const [images, setImages] = useState<Record<string, string>>({});
  const [idx, setIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [reveal, setReveal] = useState(false);
  const [full, setFull] = useState(false);
  const frame = useRef<HTMLDivElement>(null);

  // Load the lesson (admins can preview the draft).
  useEffect(() => {
    let live = true;
    loadLesson(lessonId, isAdmin && params.get('preview') === 'draft' ? 'draft' : 'published')
      .then(l => { if (live) { setLesson(l); setLoaded(true); } })
      .catch(() => { if (live) { setLesson('error'); setLoaded(true); } });
    return () => { live = false; };
  }, [lessonId, isAdmin, params]);

  // Pictures: signed links, refreshed before they expire.
  const paths = useMemo(() => (lesson && lesson !== 'error'
    ? lesson.doc.slides.flatMap(s => s.blocks.flatMap(b => (b.type === 'image' && b.path ? [b.path] : []))) : []), [lesson]);
  useEffect(() => {
    if (!paths.length) return;
    let live = true;
    const load = () => signImages(paths).then(m => { if (live) setImages(m); }).catch(() => {});
    load();
    const id = setInterval(load, 50 * 60 * 1000);
    return () => { live = false; clearInterval(id); };
  }, [paths]);

  // Opening the lesson counts as reading it (points once).
  useEffect(() => {
    if (user.role === 'student' && meta && lesson && lesson !== 'error') {
      const pts = openLesson(user.id, meta);
      if (pts > 0) toast.success(t('gm.pointsEarned', { points: pts }));
    }
    // once per load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson]);

  const doc = lesson && lesson !== 'error' ? lesson.doc : null;
  const slides = useMemo(() => doc?.slides ?? [], [doc]);
  const slide = slides[idx];
  const maxStep = slide ? stepsOf(slide) : 0;

  const next = useCallback(() => {
    if (!slide) return;
    if (step < maxStep) setStep(s => s + 1);
    else if (idx < slides.length - 1) { setIdx(i => i + 1); setStep(0); }
  }, [slide, step, maxStep, idx, slides.length]);
  const prev = useCallback(() => {
    if (step > 0) setStep(s => s - 1);
    else if (idx > 0) { const p = slides[idx - 1]; setIdx(i => i - 1); setStep(stepsOf(p)); }
  }, [step, idx, slides]);
  const goTo = (i: number) => { setIdx(i); setStep(0); };

  const toggleFull = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frame.current?.requestFullscreen?.().catch(() => {});
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, select, [contenteditable="true"]')) return;
      const fwd = ar ? 'ArrowLeft' : 'ArrowRight', back = ar ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === fwd || e.key === 'PageDown' || (e.key === ' ' && !el.closest('button'))) { e.preventDefault(); next(); }
      else if (e.key === back || e.key === 'PageUp') { e.preventDefault(); prev(); }
      else if (e.key.toLowerCase() === 'f') toggleFull();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const onFs = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const onSolved = (blockId: string, correct: boolean) => {
    if (!correct || user.role !== 'student') return;
    const pts = awardInteractive(user.id, lessonId, blockId);
    if (pts > 0) toast.success(t('gm.pointsEarned', { points: pts }));
  };

  // Clicking empty space on the slide moves on, like a presentation (not when clicking a question).
  const onStageClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, input, select, textarea, a, iframe, .lx-q')) return;
    next();
  };

  const title = meta ? (ar ? meta.titleAr : meta.title) : doc?.title ?? '';
  const ratio = doc?.ratio ?? 16 / 9;
  const watermark = `${user.name} · ${user.email}`;
  const atEnd = idx === slides.length - 1 && step >= maxStep;

  return (
    <div className="space-y-4 no-print">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" asChild><Link to={`/tracks/${trackId}`}><ArrowLeft className="w-4 h-4 me-2 rtl:rotate-180" />{t('common.back')}</Link></Button>
        <h1 className="text-xl font-bold flex-1 min-w-0 truncate">{title}</h1>
        {lesson && lesson !== 'error' && lesson.stage === 'draft' && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">{t('lesson.draftPreview')}</span>}
        {isStaff && doc && (
          <Button variant="outline" size="sm" onClick={() => setReveal(r => !r)} aria-pressed={reveal}>
            {reveal ? <EyeOff className="w-4 h-4 me-1.5" /> : <Eye className="w-4 h-4 me-1.5" />}{t(reveal ? 'lesson.hideAnswers' : 'lesson.showAnswers')}
          </Button>
        )}
        {isAdmin && <Button variant="outline" size="sm" asChild><Link to={`/admin/lessons/${trackId}/${lessonId}`}><Pencil className="w-4 h-4 me-1.5" />{t('common.edit')}</Link></Button>}
      </div>

      <Handoff ready={loaded} skeleton={<Skeleton className="w-full rounded-[14px]" style={{ aspectRatio: '16 / 9' }} />}>
        {!doc ? (
          <div className="rounded-xl border p-10 text-center text-muted-foreground">
            {lesson === 'error' ? t('lesson.loadFailed') : t('lesson.notPublished')}
          </div>
        ) : (
          <div ref={frame} className={cn('group/frame', full && 'flex h-full w-full flex-col items-center justify-center gap-3 bg-black p-4')}>
            <div onClick={onStageClick} className={cn('mx-auto w-full', full ? 'max-h-[calc(100vh-5rem)]' : 'max-w-5xl')}
              style={full ? { width: `min(100%, calc((100vh - 5rem) * ${ratio}))` } : undefined}>
              {slide && (
                <SlideView key={slide.id} slide={slide} ratio={ratio} step={step} mode="play" images={images}
                  onSolved={onSolved} reveal={reveal} watermark={watermark} className="shadow-sm ring-1 ring-border" />
              )}
            </div>

            <div className={cn('mx-auto mt-3 flex w-full max-w-5xl items-center gap-3', full && 'text-white')}>
              <Button variant={full ? 'secondary' : 'outline'} size="icon" onClick={prev} disabled={idx === 0 && step === 0} aria-label={t('lesson.prev')}>
                <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
              </Button>
              <div className="flex-1">
                <div className="flex gap-1" role="tablist" aria-label={t('lesson.slides')}>
                  {slides.map((s, i) => (
                    <button key={s.id} role="tab" aria-selected={i === idx} aria-label={t('lesson.slideN', { n: i + 1 })} onClick={() => goTo(i)}
                      className={cn('h-1.5 flex-1 rounded-full transition-colors', i < idx ? 'bg-primary' : i === idx ? 'bg-primary/70' : full ? 'bg-white/20' : 'bg-muted')} />
                  ))}
                </div>
                <p className={cn('mt-1.5 text-center text-xs tabular-nums', full ? 'text-white/70' : 'text-muted-foreground')}>
                  {t('lesson.slideOf', { n: idx + 1, total: slides.length })}{maxStep > 0 && ` · ${t('lesson.stepOf', { n: Math.min(step, maxStep), total: maxStep })}`}
                </p>
              </div>
              <Button variant={full ? 'secondary' : 'outline'} size="icon" onClick={toggleFull} aria-label={t(full ? 'lesson.exitPresent' : 'lesson.present')}>
                {full ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
              </Button>
              <Button onClick={next} disabled={atEnd} aria-label={t('lesson.next')}>
                {t('lesson.next')}<ChevronRight className="w-5 h-5 ms-1 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        )}
      </Handoff>
    </div>
  );
}
