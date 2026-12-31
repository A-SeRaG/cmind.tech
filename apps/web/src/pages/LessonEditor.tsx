import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useGamificationStore } from '@/store/gamificationStore';
import { useLanguageStore } from '@/store/languageStore';
import { isPublished, loadLesson, saveLesson, signImages, unpublishLesson, uploadImage } from '@/lib/lessons/api';
import { embedUrl, emptyDoc, newBlock, stepsOf, uid } from '@/lib/lessons/logic';
import type { Block, BlockType, Effect, LessonDoc, Slide } from '@/lib/lessons/types';
import { SlideView } from '@/components/lessons/SlideView';
import { Handoff, PageSkeleton } from '@/components/ui/handoff';
import { HoldButton } from '@/components/ui/hold-button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  AlignLeft, ArrowDown, ArrowLeft, ArrowUp, CheckSquare, Code2, Copy, Eye, FileUp, Heading, Image as ImageIcon, Info, ListOrdered,
  Loader2, Plus, Save, Send, Shuffle, Trash2, ToggleLeft, Type, Video, TextCursorInput,
} from 'lucide-react';

const ADDERS: { type: BlockType; icon: React.ElementType }[] = [
  { type: 'heading', icon: Heading }, { type: 'text', icon: Type }, { type: 'image', icon: ImageIcon }, { type: 'code', icon: Code2 },
  { type: 'video', icon: Video }, { type: 'callout', icon: Info }, { type: 'mcq', icon: CheckSquare }, { type: 'truefalse', icon: ToggleLeft },
  { type: 'fill', icon: TextCursorInput }, { type: 'order', icon: ListOrdered }, { type: 'match', icon: Shuffle },
];
const EFFECTS: Effect[] = ['none', 'fade', 'up', 'down', 'left', 'right', 'zoom', 'pop'];

/**
 * The lesson editor (admins only): slides on the side, the slide in the middle, settings for what's
 * selected on the other side. Add text, pictures, code, video and questions; set each one's entrance
 * effect and click; import a PowerPoint; save a draft; publish when ready.
 */
export function LessonEditor() {
  const { trackId = '', lessonId = '' } = useParams();
  const { t } = useTranslation();
  const ar = useLanguageStore(s => s.language) === 'ar';
  const meta = useGamificationStore(s => s.tracks.find(x => x.id === trackId)?.lessons.find(l => l.id === lessonId));
  const [doc, setDoc] = useState<LessonDoc | null>(null);
  const [published, setPublished] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'' | 'save' | 'publish' | 'import' | 'upload'>('');
  const [idx, setIdx] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [images, setImages] = useState<Record<string, string>>({});
  const [skipped, setSkipped] = useState<string[] | null>(null);
  const pptxInput = useRef<HTMLInputElement>(null);
  const savedOnce = useRef(false);   // a draft exists in the database

  useEffect(() => {
    let live = true;
    Promise.all([loadLesson(lessonId, 'draft'), isPublished(lessonId)])
      .then(([l, pub]) => { if (!live) return; savedOnce.current = !!l; setDoc(l?.doc ?? emptyDoc(meta ? (ar ? meta.titleAr : meta.title) : '')); setPublished(pub); })
      .catch(() => { if (live) { toast.error(t('lesson.loadFailed')); setDoc(emptyDoc('')); } });
    return () => { live = false; };
  }, [lessonId]); // eslint-disable-line react-hooks/exhaustive-deps

  const paths = useMemo(() => (doc?.slides ?? []).flatMap(s => s.blocks.flatMap(b => (b.type === 'image' && b.path && !b.path.startsWith('pptx:') ? [b.path] : []))).join('\n'), [doc]);
  useEffect(() => {
    const list = paths ? paths.split('\n') : [];
    if (list.length) signImages(list).then(setImages).catch(() => {});
  }, [paths]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = useCallback((fn: (d: LessonDoc) => LessonDoc) => { setDoc(d => (d ? fn(d) : d)); setDirty(true); }, []);
  const safeIdx = doc ? Math.min(idx, doc.slides.length - 1) : 0;
  const slide = doc?.slides[safeIdx];
  const block = slide?.blocks.find(b => b.id === sel) ?? null;
  const setSlide = (fn: (s: Slide) => Slide) => change(d => ({ ...d, slides: d.slides.map((s, i) => (i === safeIdx ? fn(s) : s)) }));
  const setBlock = (id: string, patch: Partial<Block>) => setSlide(s => ({ ...s, blocks: s.blocks.map(b => (b.id === id ? ({ ...b, ...patch } as Block) : b)) }));

  const save = useCallback(async (publish: boolean) => {
    if (!doc) return;
    if (publish) {
      // A question nobody can get right is worse than no question: find any without an answer first.
      const bad = doc.slides.findIndex(sl => sl.blocks.some(b => (b.type === 'mcq' && !b.correct.length) || (b.type === 'fill' && !/\[\[[^\]]+\]\]/.test(b.text))
        || (b.type === 'order' && b.items.length < 2) || (b.type === 'match' && b.pairs.filter(x => x.left.trim() && x.right.trim()).length < 2)));
      if (bad >= 0) { setIdx(bad); toast.error(t('lesson.fixQuestions', { n: bad + 1 })); return; }
    }
    setBusy(publish ? 'publish' : 'save');
    try {
      await saveLesson(lessonId, trackId, doc, publish);
      setDirty(false); savedOnce.current = true;
      if (publish) setPublished(true);
      toast.success(t(publish ? 'lesson.publishedNow' : 'lesson.saved'));
    } catch (e) {
      toast.error(`${t('lesson.saveFailed')} ${e instanceof Error ? e.message : ''}`);
    } finally { setBusy(''); }
  }, [doc, lessonId, trackId, t]);

  // Preview shows what's on screen: save the draft first, then open it. The tab is opened straight
  // away (browsers block tabs opened after a wait) and pointed at the lesson once the save is done.
  const preview = useCallback(async () => {
    if (!doc) return;
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    const url = `${import.meta.env.BASE_URL}lessons/${trackId}/${lessonId}?preview=draft`;
    if (dirty || !savedOnce.current) {
      setBusy('save');
      try {
        await saveLesson(lessonId, trackId, doc, false);
        setDirty(false); savedOnce.current = true;
      } catch (e) {
        tab?.close();
        toast.error(`${t('lesson.saveFailed')} ${e instanceof Error ? e.message : ''}`);
        return;
      } finally { setBusy(''); }
    }
    if (tab) tab.location.href = url; else window.location.assign(url);
  }, [doc, dirty, lessonId, trackId, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  const addBlock = (type: BlockType) => {
    if (!slide) return;
    const b = newBlock(type, stepsOf(slide) + (slide.blocks.length ? 1 : 0));
    setSlide(s => ({ ...s, blocks: [...s.blocks, b] }));
    setSel(b.id);
  };
  const moveBlock = (id: string, d: -1 | 1) => setSlide(s => {
    const i = s.blocks.findIndex(b => b.id === id), j = i + d;
    if (i < 0 || j < 0 || j >= s.blocks.length) return s;
    const blocks = [...s.blocks]; [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
    return { ...s, blocks };
  });
  const removeBlock = (id: string) => { setSlide(s => ({ ...s, blocks: s.blocks.filter(b => b.id !== id) })); setSel(null); };

  const addSlide = () => { change(d => { const s = { id: uid('s'), blocks: [] }; const slides = [...d.slides]; slides.splice(safeIdx + 1, 0, s); return { ...d, slides }; }); setIdx(safeIdx + 1); setSel(null); };
  const dupSlide = (i: number) => change(d => {
    const src = d.slides[i];
    const copy: Slide = { ...src, id: uid('s'), blocks: src.blocks.map(b => ({ ...b, id: uid() })) };
    const slides = [...d.slides]; slides.splice(i + 1, 0, copy); return { ...d, slides };
  });
  const delSlide = (i: number) => { setIdx(x => Math.max(0, x >= i ? x - 1 : x)); change(d => ({ ...d, slides: d.slides.length > 1 ? d.slides.filter((_, k) => k !== i) : d.slides })); setSel(null); };
  const moveSlide = (i: number, d: -1 | 1) => { change(doc_ => { const j = i + d; if (j < 0 || j >= doc_.slides.length) return doc_; const s = [...doc_.slides]; [s[i], s[j]] = [s[j], s[i]]; return { ...doc_, slides: s }; }); setIdx(i + d); };

  const onImage = async (id: string, file: File) => {
    setBusy('upload');
    try {
      const path = await uploadImage(lessonId, file);
      setBlock(id, { path } as Partial<Block>);
      if (!(block as { alt?: string })?.alt) setBlock(id, { path, alt: file.name.replace(/\.[^.]+$/, '') } as Partial<Block>);
    } catch (e) { toast.error(`${t('lesson.uploadFailed')} ${e instanceof Error ? e.message : ''}`); }
    finally { setBusy(''); }
  };

  const onPptx = async (file: File) => {
    setBusy('import');
    try {
      const [{ default: JSZip }, { importPptx }] = await Promise.all([import('jszip'), import('@/lib/lessons/pptx')]);
      const zip = await JSZip.loadAsync(file);
      const res = await importPptx(zip as never);
      // Upload the pictures, then point the image blocks at them.
      const done = new Map<string, string>();
      for (const [key, blob] of res.media) {
        try { done.set(key, await uploadImage(lessonId, blob)); } catch { res.skipped.push(`${key.replace('pptx:ppt/', '')}: upload failed`); }
      }
      const slides = res.doc.slides.map(s => ({ ...s, blocks: s.blocks.map(b => (b.type === 'image' && b.path.startsWith('pptx:') ? { ...b, path: done.get(b.path) ?? '' } : b)) }));
      change(d => ({ ...d, ratio: res.doc.ratio, title: d.title || res.doc.title, slides: isBlank(d) ? slides : [...d.slides, ...slides] }));
      setIdx(isBlank(doc) ? 0 : (doc?.slides.length ?? 0));
      toast.success(t('lesson.imported', { count: slides.length }));
      if (res.skipped.length) setSkipped(res.skipped);
    } catch (e) {
      toast.error(`${t('lesson.importFailed')} ${e instanceof Error ? e.message : ''}`);
    } finally { setBusy(''); if (pptxInput.current) pptxInput.current.value = ''; }
  };

  if (!doc) return <PageSkeleton />;
  const ratio = doc.ratio ?? 16 / 9;

  return (
    <Handoff ready={!!doc} skeleton={<PageSkeleton />}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" asChild><Link to="/admin/curriculum"><ArrowLeft className="w-4 h-4 me-2 rtl:rotate-180" />{t('common.back')}</Link></Button>
          <Input value={doc.title} onChange={e => change(d => ({ ...d, title: e.target.value }))} aria-label={t('lesson.title')} className="h-9 max-w-sm font-semibold" />
          <Badge variant={published ? 'secondary' : 'outline'}>{published ? t('lesson.isPublished') : t('lesson.isDraft')}</Badge>
          {dirty && <span className="text-xs text-amber-600" role="status">{t('lesson.unsaved')}</span>}
          <div className="ms-auto flex flex-wrap gap-2">
            <input ref={pptxInput} type="file" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) void onPptx(f); }} data-testid="pptx-input" />
            <Button variant="outline" size="sm" onClick={() => pptxInput.current?.click()} disabled={!!busy}>
              {busy === 'import' ? <Loader2 className="w-4 h-4 me-1.5 animate-spin" /> : <FileUp className="w-4 h-4 me-1.5" />}{t('lesson.importPptx')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void preview()} disabled={!!busy}><Eye className="w-4 h-4 me-1.5" />{t('lesson.preview')}</Button>
            <Button variant="outline" size="sm" onClick={() => void save(false)} disabled={!!busy}>
              {busy === 'save' ? <Loader2 className="w-4 h-4 me-1.5 animate-spin" /> : <Save className="w-4 h-4 me-1.5" />}{t('lesson.saveDraft')}
            </Button>
            <Button size="sm" onClick={() => void save(true)} disabled={!!busy}>
              {busy === 'publish' ? <Loader2 className="w-4 h-4 me-1.5 animate-spin" /> : <Send className="w-4 h-4 me-1.5" />}{t(published ? 'lesson.updatePublished' : 'lesson.publish')}
            </Button>
            {published && <HoldButton onConfirm={() => { void unpublishLesson(lessonId).then(() => { setPublished(false); toast.success(t('lesson.unpublished')); }).catch(() => toast.error(t('lesson.saveFailed'))); }} className="h-8 text-xs">{t('lesson.unpublish')}</HoldButton>}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[180px_minmax(0,1fr)_300px]">
          {/* Slides */}
          <nav aria-label={t('lesson.slides')} className="space-y-2 lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto lg:pe-1">
            {doc.slides.map((s, i) => (
              <div key={s.id} className={cn('group relative rounded-lg border-2 p-1 transition-colors', i === safeIdx ? 'border-primary' : 'border-transparent hover:border-border')}>
                <button type="button" onClick={() => { setIdx(i); setSel(null); }} className="block w-full text-start" aria-label={t('lesson.slideN', { n: i + 1 })} aria-current={i === safeIdx}>
                  <span className="absolute start-2 top-2 z-10 rounded bg-background/80 px-1 text-[10px] font-semibold tabular-nums">{i + 1}</span>
                  <div className="pointer-events-none"><SlideView slide={s} ratio={ratio} mode="thumb" images={images} /></div>
                </button>
                <div className="mt-1 flex justify-end gap-0.5 opacity-60 group-hover:opacity-100">
                  <button type="button" className="rounded p-1 hover:bg-accent" aria-label={t('lesson.moveUp', { item: i + 1 })} disabled={i === 0} onClick={() => moveSlide(i, -1)}><ArrowUp className="w-3.5 h-3.5" /></button>
                  <button type="button" className="rounded p-1 hover:bg-accent" aria-label={t('lesson.moveDown', { item: i + 1 })} disabled={i === doc.slides.length - 1} onClick={() => moveSlide(i, 1)}><ArrowDown className="w-3.5 h-3.5" /></button>
                  <button type="button" className="rounded p-1 hover:bg-accent" aria-label={t('lesson.duplicate')} onClick={() => dupSlide(i)}><Copy className="w-3.5 h-3.5" /></button>
                  <button type="button" className="rounded p-1 text-red-600 hover:bg-red-500/10 disabled:opacity-30" aria-label={t('lesson.deleteSlide')} disabled={doc.slides.length === 1} onClick={() => delSlide(i)}><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" className="w-full" onClick={addSlide}><Plus className="w-4 h-4 me-1.5" />{t('lesson.addSlide')}</Button>
          </nav>

          {/* Canvas */}
          <div className="space-y-3 min-w-0">
            {slide && (
              <div onClick={() => setSel(null)}>
                <SlideView slide={slide} ratio={ratio} mode="edit" images={images} selected={sel} onSelect={setSel} className="ring-1 ring-border shadow-sm" />
              </div>
            )}
            <div role="toolbar" aria-label={t('lesson.addBlock')} className="flex flex-wrap gap-1.5 rounded-xl border bg-card p-2">
              {ADDERS.map(({ type, icon: Icon }) => (
                <Button key={type} variant="ghost" size="sm" onClick={() => addBlock(type)}><Icon className="w-4 h-4 me-1.5" />{t(`lesson.type.${type}`)}</Button>
              ))}
            </div>
            {slide && slide.blocks.length > 0 && (
              <ol className="rounded-xl border bg-card p-2 text-sm" aria-label={t('lesson.onThisSlide')}>
                {slide.blocks.map((b, i) => (
                  <li key={b.id}>
                    <button type="button" onClick={() => setSel(b.id)} className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-start hover:bg-accent', sel === b.id && 'bg-primary/10')}>
                      <span className="w-5 text-muted-foreground tabular-nums">{i + 1}</span>
                      <span className="font-medium">{t(`lesson.type.${b.type}`)}</span>
                      <span className="flex-1 truncate text-muted-foreground">{summary(b)}</span>
                      <span className="text-xs text-muted-foreground">{t('lesson.clickN', { n: b.anim?.step ?? 0 })}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Inspector */}
          <aside className="space-y-4 rounded-xl border bg-card p-4 lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto" aria-label={t('lesson.settings')}>
            {block ? (
              <BlockInspector key={block.id} block={block} onChange={p => setBlock(block.id, p)} onImage={f => void onImage(block.id, f)} uploading={busy === 'upload'}
                onUp={() => moveBlock(block.id, -1)} onDown={() => moveBlock(block.id, 1)} onDelete={() => removeBlock(block.id)} />
            ) : slide && (
              <div className="space-y-4">
                <h2 className="font-semibold">{t('lesson.slideSettings', { n: safeIdx + 1 })}</h2>
                <F label={t('lesson.background')}>
                  <div className="flex gap-2">
                    <input type="color" value={slide.bg ?? '#ffffff'} onChange={e => setSlide(s => ({ ...s, bg: e.target.value }))} className="h-9 w-12 rounded border" aria-label={t('lesson.background')} />
                    {slide.bg && <Button variant="ghost" size="sm" onClick={() => setSlide(s => ({ ...s, bg: undefined }))}>{t('lesson.themeColor')}</Button>}
                  </div>
                </F>
                <F label={t('lesson.notes')}><Textarea rows={5} value={slide.notes ?? ''} onChange={e => setSlide(s => ({ ...s, notes: e.target.value }))} placeholder={t('lesson.notesPh')} /></F>
                <p className="text-xs text-muted-foreground">{t('lesson.selectHint')}</p>
              </div>
            )}
          </aside>
        </div>
      </div>

      <Dialog open={!!skipped} onOpenChange={o => !o && setSkipped(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('lesson.skippedTitle')}</DialogTitle>
            <DialogDescription>{t('lesson.skippedText')}</DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 list-disc space-y-1 overflow-y-auto ps-5 text-sm">{skipped?.map((s, i) => <li key={i}>{s}</li>)}</ul>
          <DialogFooter><Button onClick={() => setSkipped(null)}>{t('common.close')}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Handoff>
  );
}

const isBlank = (d: LessonDoc | null) => !d || (d.slides.length === 1 && d.slides[0].blocks.length <= 1);
function summary(b: Block): string {
  switch (b.type) {
    case 'heading': case 'text': case 'callout': return b.text;
    case 'image': return b.alt;
    case 'code': return b.code.split('\n')[0];
    case 'video': return b.url;
    case 'mcq': return b.question;
    case 'truefalse': return b.statement;
    case 'fill': return b.text;
    case 'order': case 'match': return b.prompt;
  }
}

function F({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <div className="space-y-1.5"><Label>{label}</Label>{children}{hint && <p className="text-xs text-muted-foreground">{hint}</p>}</div>;
}

function BlockInspector({ block: b, onChange, onImage, uploading, onUp, onDown, onDelete }: {
  block: Block; onChange: (p: Partial<Block>) => void; onImage: (f: File) => void; uploading: boolean; onUp: () => void; onDown: () => void; onDelete: () => void;
}) {
  const { t } = useTranslation();
  const set = (p: Record<string, unknown>) => onChange(p as Partial<Block>);
  const anim = b.anim ?? { effect: 'none' as Effect, step: 0 };
  const ta = (key: string, value: string, rows = 3, extra?: React.ComponentProps<typeof Textarea>) =>
    <Textarea rows={rows} value={value} onChange={e => set({ [key]: e.target.value })} dir="auto" {...extra} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 font-semibold">{t(`lesson.type.${b.type}`)}</h2>
        <Button variant="ghost" size="icon" aria-label={t('lesson.moveUp', { item: '' })} onClick={onUp}><ArrowUp className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" aria-label={t('lesson.moveDown', { item: '' })} onClick={onDown}><ArrowDown className="w-4 h-4" /></Button>
        <Button variant="ghost" size="icon" className="text-red-600" aria-label={t('common.delete')} onClick={onDelete}><Trash2 className="w-4 h-4" /></Button>
      </div>

      {(b.type === 'heading' || b.type === 'text') && (
        <>
          <F label={t('lesson.text')}>{ta('text', b.text, b.type === 'heading' ? 2 : 5)}</F>
          <div className="grid grid-cols-2 gap-2">
            <F label={t('lesson.size')}><Input type="number" min={8} max={200} value={b.size ?? ''} placeholder={b.type === 'heading' ? (b.level === 1 ? '52' : '36') : '22'} onChange={e => set({ size: e.target.value ? Number(e.target.value) : undefined })} /></F>
            <F label={t('lesson.align')}>
              <NativeSelect value={b.align ?? 'start'} onChange={e => set({ align: e.target.value })}>
                <option value="start">{t('lesson.alignStart')}</option><option value="center">{t('lesson.alignCenter')}</option><option value="end">{t('lesson.alignEnd')}</option>
              </NativeSelect>
            </F>
          </div>
          {b.type === 'heading'
            ? <F label={t('lesson.level')}><NativeSelect value={b.level} onChange={e => set({ level: Number(e.target.value) })}><option value={1}>{t('lesson.big')}</option><option value={2}>{t('lesson.medium')}</option></NativeSelect></F>
            : <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!b.bold} onChange={e => set({ bold: e.target.checked })} />{t('lesson.bold')}</label>
                <label className="flex items-center gap-2 text-sm">{t('lesson.color')}<input type="color" value={b.color ?? '#0b1b24'} onChange={e => set({ color: e.target.value })} className="h-7 w-10 rounded border" /></label>
                {b.color && <button type="button" className="text-xs underline" onClick={() => set({ color: undefined })}>{t('lesson.themeColor')}</button>}
              </div>}
        </>
      )}

      {b.type === 'image' && (
        <>
          <F label={t('lesson.picture')} hint={t('lesson.pictureHint')}>
            <Input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml" disabled={uploading} onChange={e => { const f = e.target.files?.[0]; if (f) onImage(f); }} />
            {uploading && <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" />{t('lesson.uploading')}</p>}
          </F>
          <F label={t('lesson.alt')} hint={t('lesson.altHint')}><Input value={b.alt} onChange={e => set({ alt: e.target.value })} dir="auto" /></F>
          <F label={t('lesson.fit')}><NativeSelect value={b.fit ?? 'contain'} onChange={e => set({ fit: e.target.value })}><option value="contain">{t('lesson.fitContain')}</option><option value="cover">{t('lesson.fitCover')}</option></NativeSelect></F>
        </>
      )}

      {b.type === 'code' && (
        <>
          <F label={t('lesson.code')}><Textarea rows={8} dir="ltr" className="font-mono text-xs" value={b.code} onChange={e => set({ code: e.target.value })} spellCheck={false} /></F>
          <F label={t('lesson.language')}><Input value={b.lang ?? ''} onChange={e => set({ lang: e.target.value })} placeholder="python" dir="ltr" /></F>
        </>
      )}

      {b.type === 'video' && (
        <F label={t('lesson.videoUrl')} hint={b.url && !embedUrl(b.url) ? t('lesson.videoBad') : t('lesson.videoHint')}>
          <Input value={b.url} onChange={e => set({ url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" dir="ltr" aria-invalid={!!b.url && !embedUrl(b.url)} />
        </F>
      )}

      {b.type === 'callout' && (
        <>
          <F label={t('lesson.tone')}><NativeSelect value={b.tone} onChange={e => set({ tone: e.target.value })}><option value="info">{t('lesson.toneInfo')}</option><option value="tip">{t('lesson.toneTip')}</option><option value="warn">{t('lesson.toneWarn')}</option></NativeSelect></F>
          <F label={t('lesson.text')}>{ta('text', b.text)}</F>
        </>
      )}

      {b.type === 'mcq' && (
        <>
          <F label={t('lesson.question')}>{ta('question', b.question, 2)}</F>
          <F label={t('lesson.options')} hint={t('lesson.optionsHint')}>
            <div className="space-y-2">
              {b.options.map((o, i) => (
                <div key={o.id} className="flex items-center gap-2">
                  <input type="checkbox" aria-label={t('lesson.markCorrect', { n: i + 1 })} checked={b.correct.includes(o.id)}
                    onChange={e => set({ correct: e.target.checked ? [...b.correct, o.id] : b.correct.filter(x => x !== o.id) })} />
                  <Input value={o.text} dir="auto" onChange={e => set({ options: b.options.map(x => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} />
                  <Button variant="ghost" size="icon" aria-label={t('common.delete')} disabled={b.options.length <= 2}
                    onClick={() => set({ options: b.options.filter(x => x.id !== o.id), correct: b.correct.filter(x => x !== o.id) })}><Trash2 className="w-4 h-4" /></Button>
                </div>
              ))}
              {b.options.length < 8 && <Button variant="outline" size="sm" onClick={() => set({ options: [...b.options, { id: uid('o'), text: '' }] })}><Plus className="w-4 h-4 me-1" />{t('lesson.addOption')}</Button>}
              {!b.correct.length && <p className="text-xs text-red-600" role="alert">{t('lesson.needCorrect')}</p>}
            </div>
          </F>
          <F label={t('lesson.explain')}>{ta('explain', b.explain ?? '', 2)}</F>
        </>
      )}

      {b.type === 'truefalse' && (
        <>
          <F label={t('lesson.statement')}>{ta('statement', b.statement, 2)}</F>
          <F label={t('lesson.answer')}><NativeSelect value={String(b.answer)} onChange={e => set({ answer: e.target.value === 'true' })}><option value="true">{t('lesson.true')}</option><option value="false">{t('lesson.false')}</option></NativeSelect></F>
          <F label={t('lesson.explain')}>{ta('explain', b.explain ?? '', 2)}</F>
        </>
      )}

      {b.type === 'fill' && (
        <>
          <F label={t('lesson.text')} hint={t('lesson.fillHint')}>{ta('text', b.text, 4)}</F>
          <F label={t('lesson.explain')}>{ta('explain', b.explain ?? '', 2)}</F>
        </>
      )}

      {b.type === 'order' && (
        <>
          <F label={t('lesson.prompt')}>{ta('prompt', b.prompt, 2)}</F>
          <F label={t('lesson.itemsInOrder')} hint={t('lesson.itemsHint')}>
            <Textarea rows={5} dir="auto" value={b.items.join('\n')} onChange={e => set({ items: e.target.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10) })} />
          </F>
          <F label={t('lesson.explain')}>{ta('explain', b.explain ?? '', 2)}</F>
        </>
      )}

      {b.type === 'match' && (
        <>
          <F label={t('lesson.prompt')}>{ta('prompt', b.prompt, 2)}</F>
          <F label={t('lesson.pairs')}>
            <div className="space-y-2">
              {b.pairs.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input value={p.left} dir="auto" aria-label={t('lesson.pairLeft', { n: i + 1 })} onChange={e => set({ pairs: b.pairs.map((x, k) => (k === i ? { ...x, left: e.target.value } : x)) })} />
                  <span aria-hidden>→</span>
                  <Input value={p.right} dir="auto" aria-label={t('lesson.pairRight', { n: i + 1 })} onChange={e => set({ pairs: b.pairs.map((x, k) => (k === i ? { ...x, right: e.target.value } : x)) })} />
                  <Button variant="ghost" size="icon" aria-label={t('common.delete')} disabled={b.pairs.length <= 2} onClick={() => set({ pairs: b.pairs.filter((_, k) => k !== i) })}><Trash2 className="w-4 h-4" /></Button>
                </div>
              ))}
              {b.pairs.length < 10 && <Button variant="outline" size="sm" onClick={() => set({ pairs: [...b.pairs, { left: '', right: '' }] })}><Plus className="w-4 h-4 me-1" />{t('lesson.addPair')}</Button>}
            </div>
          </F>
          <F label={t('lesson.explain')}>{ta('explain', b.explain ?? '', 2)}</F>
        </>
      )}

      <div className="space-y-3 border-t pt-4">
        <h3 className="text-sm font-semibold flex items-center gap-1.5"><AlignLeft className="w-4 h-4" />{t('lesson.animation')}</h3>
        <div className="grid grid-cols-2 gap-2">
          <F label={t('lesson.effect')}>
            <NativeSelect value={anim.effect} onChange={e => set({ anim: { ...anim, effect: e.target.value } })}>
              {EFFECTS.map(x => <option key={x} value={x}>{t(`lesson.fx.${x}`)}</option>)}
            </NativeSelect>
          </F>
          <F label={t('lesson.appears')}>
            <NativeSelect value={anim.step} onChange={e => set({ anim: { ...anim, step: Number(e.target.value) } })}>
              <option value={0}>{t('lesson.withSlide')}</option>
              {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{t('lesson.onClick', { n: i + 1 })}</option>)}
            </NativeSelect>
          </F>
        </div>
        {b.box && (
          <>
            <h3 className="text-sm font-semibold pt-2">{t('lesson.position')}</h3>
            <div className="grid grid-cols-4 gap-1.5">
              {(['x', 'y', 'w', 'h'] as const).map(k => (
                <label key={k} className="text-xs"><span className="text-muted-foreground uppercase">{k}%</span>
                  <Input type="number" className="h-8 px-1.5" value={Math.round(b.box![k] * 10) / 10} onChange={e => set({ box: { ...b.box!, [k]: Number(e.target.value) } })} /></label>
              ))}
            </div>
            <Button variant="outline" size="sm" onClick={() => set({ box: undefined })}>{t('lesson.stack')}</Button>
          </>
        )}
        {!b.box && <Button variant="outline" size="sm" onClick={() => set({ box: { x: 10, y: 10, w: 40, h: 20 } })}>{t('lesson.placeFreely')}</Button>}
      </div>
    </div>
  );
}
