import type { Block, Box, Effect, FillBlock, LessonDoc, MatchBlock, McqBlock, OrderBlock, Slide } from './types';

/** Pure lesson logic: steps, answer checking, safe embeds, cleaning documents from the database. */

export const uid = (p = 'b') => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** How many clicks a slide has (the highest animation step). */
export const stepsOf = (s: Slide) => Math.max(0, ...s.blocks.map(b => b.anim?.step ?? 0));

const norm = (v: string) => v.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  .replace(/[\u064B-\u0652]/g, '')            // ignore Arabic diacritics
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

export function checkMcq(b: McqBlock, picked: string[]): boolean {
  const a = new Set(picked), c = new Set(b.correct);
  return a.size === c.size && [...a].every(x => c.has(x));
}

export type FillPart = { kind: 'text'; text: string } | { kind: 'blank'; index: number; answers: string[] };
export function parseFill(text: string): FillPart[] {
  const out: FillPart[] = [];
  let last = 0, index = 0;
  for (const m of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
    if (m.index! > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
    out.push({ kind: 'blank', index: index++, answers: m[1].split('|').map(s => s.trim()).filter(Boolean) });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}
export function checkFill(b: FillBlock, values: string[]): boolean[] {
  return parseFill(b.text).filter(p => p.kind === 'blank')
    .map((p, i) => (p as { answers: string[] }).answers.some(a => norm(a) === norm(values[i] ?? '')));
}

export const checkOrder = (b: OrderBlock, order: string[]) => order.length === b.items.length && order.every((x, i) => x === b.items[i]);
/** picks[i] = the right-hand text chosen for pairs[i].left */
export const checkMatch = (b: MatchBlock, picks: string[]) => b.pairs.map((p, i) => picks[i] === p.right);

/** Same shuffle every time for the same block (so the page doesn't reshuffle on every render), never the answer order. */
export function shuffled<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1_000_000) / 1_000_000; };
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.length > 1 && a.every((x, i) => x === items[i])) a.push(a.shift()!);
  return a;
}

/** Only YouTube and Vimeo, as privacy-friendly embed links. Anything else: null. */
export function embedUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\./, '');
  let id = '';
  if (host === 'youtu.be') id = u.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') ?? (u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? '');
  }
  if (id && /^[\w-]{6,20}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const v = u.pathname.match(/(\d{6,12})/)?.[1];
    if (v) return `https://player.vimeo.com/video/${v}?dnt=1`;
  }
  return null;
}

const str = (v: unknown, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const box = (v: unknown): Box | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const b = v as Record<string, unknown>;
  return { x: num(b.x, -50, 150, 0), y: num(b.y, -50, 150, 0), w: num(b.w, 1, 200, 50), h: num(b.h, 1, 200, 20) };
};
const EFFECTS = ['none', 'fade', 'up', 'down', 'left', 'right', 'zoom', 'pop'];

/** Turn whatever came from the database into a valid document (unknown blocks dropped, sizes clamped). */
export function cleanDoc(raw: unknown): LessonDoc {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const slides = Array.isArray(d.slides) ? d.slides : [];
  return {
    version: 1,
    title: str(d.title, 300),
    ratio: num(d.ratio, 0.5, 3, 16 / 9),
    slides: slides.slice(0, 300).map((s: Record<string, unknown>) => ({
      id: str(s?.id, 80) || uid('s'),
      bg: typeof s?.bg === 'string' && /^#[0-9a-f]{3,8}$/i.test(s.bg) ? s.bg : undefined,
      notes: str(s?.notes, 5000) || undefined,
      blocks: (Array.isArray(s?.blocks) ? s.blocks : []).slice(0, 80).map(cleanBlock).filter(Boolean) as Block[],
    })),
  };
}

function cleanBlock(raw: unknown): Block | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const a = b.anim as Record<string, unknown> | undefined;
  const base = {
    id: str(b.id, 80) || uid(),
    box: box(b.box),
    anim: a && EFFECTS.includes(a.effect as string) ? { effect: a.effect as Effect, step: num(a.step, 0, 50, 0), delay: num(a.delay, 0, 5, 0) } : undefined,
  };
  const align = ['start', 'center', 'end'].includes(b.align as string) ? (b.align as 'start') : undefined;
  switch (b.type) {
    case 'heading': return { ...base, type: 'heading', text: str(b.text, 500), level: b.level === 2 ? 2 : 1, align, size: b.size ? num(b.size, 8, 200, 40) : undefined };
    case 'text': return { ...base, type: 'text', text: str(b.text), size: b.size ? num(b.size, 6, 200, 22) : undefined, bold: !!b.bold, align,
      color: typeof b.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(b.color) ? b.color : undefined };
    case 'image': return { ...base, type: 'image', path: str(b.path, 400).replace(/\.\.+/g, ''), alt: str(b.alt, 300), fit: b.fit === 'cover' ? 'cover' : 'contain' };
    case 'code': return { ...base, type: 'code', code: str(b.code, 20000), lang: str(b.lang, 30) || undefined };
    case 'video': return { ...base, type: 'video', url: str(b.url, 500) };
    case 'callout': return { ...base, type: 'callout', tone: (['info', 'tip', 'warn'].includes(b.tone as string) ? b.tone : 'info') as 'info', text: str(b.text, 2000) };
    case 'mcq': {
      const options = (Array.isArray(b.options) ? b.options : []).slice(0, 8).map((o: Record<string, unknown>) => ({ id: str(o?.id, 40) || uid('o'), text: str(o?.text, 500) }));
      const ids = new Set(options.map(o => o.id));
      return { ...base, type: 'mcq', question: str(b.question, 1000), options, correct: (Array.isArray(b.correct) ? b.correct : []).map(String).filter(x => ids.has(x)), explain: str(b.explain, 1000) || undefined };
    }
    case 'truefalse': return { ...base, type: 'truefalse', statement: str(b.statement, 1000), answer: !!b.answer, explain: str(b.explain, 1000) || undefined };
    case 'fill': return { ...base, type: 'fill', text: str(b.text, 2000), explain: str(b.explain, 1000) || undefined };
    case 'order': return { ...base, type: 'order', prompt: str(b.prompt, 1000), items: (Array.isArray(b.items) ? b.items : []).slice(0, 10).map(x => str(x, 300)), explain: str(b.explain, 1000) || undefined };
    case 'match': return { ...base, type: 'match', prompt: str(b.prompt, 1000),
      pairs: (Array.isArray(b.pairs) ? b.pairs : []).slice(0, 10).map((p: Record<string, unknown>) => ({ left: str(p?.left, 300), right: str(p?.right, 300) })), explain: str(b.explain, 1000) || undefined };
    default: return null;
  }
}

export const emptyDoc = (title: string): LessonDoc => ({
  version: 1, title, ratio: 16 / 9,
  slides: [{ id: uid('s'), blocks: [{ id: uid(), type: 'heading', level: 1, text: title, anim: { effect: 'up', step: 0 } }] }],
});

/** A new block of a given type, with sensible starting content. */
export function newBlock(type: Block['type'], step = 0): Block {
  const anim = { effect: 'up' as const, step };
  const id = uid();
  switch (type) {
    case 'heading': return { id, anim, type, level: 2, text: 'Heading' };
    case 'text': return { id, anim, type, text: 'Write something…' };
    case 'image': return { id, anim, type, path: '', alt: '' };
    case 'code': return { id, anim, type, code: 'print("Hello, CMind!")', lang: 'python' };
    case 'video': return { id, anim, type, url: '' };
    case 'callout': return { id, anim, type, tone: 'tip', text: 'A helpful tip' };
    case 'mcq': {
      const o = [uid('o'), uid('o'), uid('o')];
      return { id, anim, type, question: 'Which one is right?', options: [{ id: o[0], text: 'Option A' }, { id: o[1], text: 'Option B' }, { id: o[2], text: 'Option C' }], correct: [] };
    }
    case 'truefalse': return { id, anim, type, statement: 'A robot needs a power source.', answer: true };
    case 'fill': return { id, anim, type, text: 'Python uses [[print]] to show text.' };
    case 'order': return { id, anim, type, prompt: 'Put the steps in order', items: ['Plan', 'Build', 'Test'] };
    case 'match': return { id, anim, type, prompt: 'Match each part to its job', pairs: [{ left: 'Sensor', right: 'Senses' }, { left: 'Motor', right: 'Moves' }, { left: 'Battery', right: 'Powers' }] };
  }
}
