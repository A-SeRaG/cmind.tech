import type { Anim, Block, Box, Effect, LessonDoc, Slide } from './types';
import { uid } from './logic';

/**
 * PowerPoint (.pptx) → CMind lesson, in the browser. A .pptx is a zip of XML: each slide lists its
 * shapes with position, text (size, bold, colour, alignment), pictures, and an animation timeline.
 * We keep text, titles, bullets, pictures, positions, backgrounds and entrance animations (order and
 * effect). Tables, charts, SmartArt, sounds and special effects are listed in `skipped` so the admin
 * can rebuild them with the editor.
 */
export interface PptxResult {
  doc: LessonDoc;
  /** 'pptx:media/image1.png' placeholders used in image blocks → the picture, to upload */
  media: Map<string, Blob>;
  skipped: string[];
}

const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

type Zip = { file(name: string): { async(t: 'string' | 'blob'): Promise<string | Blob> } | null };
const kids = (el: Element | null | undefined, ns: string, name: string) =>
  el ? Array.from(el.children).filter(c => c.namespaceURI === ns && c.localName === name) : [];
const kid = (el: Element | null | undefined, ns: string, name: string) => kids(el, ns, name)[0] ?? null;
const deep = (el: Element | Document | null | undefined, ns: string, name: string) => (el ? Array.from(el.getElementsByTagNameNS(ns, name)) : []);
const num = (v: string | null | undefined, d = 0) => (v == null || v === '' || isNaN(Number(v)) ? d : Number(v));

function resolve(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

interface Xfrm { x: number; y: number; w: number; h: number }
function xfrmOf(spPr: Element | null): Xfrm | null {
  const x = kid(spPr, A, 'xfrm');
  const off = kid(x, A, 'off'), ext = kid(x, A, 'ext');
  if (!off || !ext) return null;
  return { x: num(off.getAttribute('x')), y: num(off.getAttribute('y')), w: num(ext.getAttribute('cx')), h: num(ext.getAttribute('cy')) };
}

export async function importPptx(zip: Zip): Promise<PptxResult> {
  const parser = new DOMParser();
  const read = async (path: string) => {
    const f = zip.file(path);
    return f ? parser.parseFromString(await f.async('string') as string, 'application/xml') : null;
  };
  const relsOf = async (path: string) => {
    const name = path.split('/').pop()!;
    const doc = await read(`${path.slice(0, path.length - name.length)}_rels/${name}.rels`);
    const map = new Map<string, { target: string; type: string }>();
    for (const r of Array.from(doc?.getElementsByTagName('Relationship') ?? [])) {
      map.set(r.getAttribute('Id')!, { target: resolve(path, r.getAttribute('Target')!), type: r.getAttribute('Type') ?? '' });
    }
    return map;
  };

  const pres = await read('ppt/presentation.xml');
  if (!pres) throw new Error('not a PowerPoint file');
  const sz = deep(pres, P, 'sldSz')[0];
  const cx = num(sz?.getAttribute('cx'), 12192000), cy = num(sz?.getAttribute('cy'), 6858000);
  const scale = 960 / (cx / 12700);          // points on the slide → units on our 960-wide canvas
  const presRels = await relsOf('ppt/presentation.xml');
  const slidePaths = deep(pres, P, 'sldId').map(s => presRels.get(s.getAttributeNS(R, 'id') ?? '')?.target).filter(Boolean) as string[];

  const media = new Map<string, Blob>();
  const skipped: string[] = [];
  const slides: Slide[] = [];
  const toBox = (x: Xfrm): Box => ({ x: (x.x / cx) * 100, y: (x.y / cy) * 100, w: (x.w / cx) * 100, h: (x.h / cy) * 100 });

  for (const [si, path] of slidePaths.entries()) {
    const sdoc = await read(path);
    if (!sdoc) continue;
    const rels = await relsOf(path);
    const n = si + 1;

    // Placeholders without their own position take it from the layout, then the master.
    const layoutPath = [...rels.values()].find(r => r.type.endsWith('/slideLayout'))?.target;
    const layout = layoutPath ? await read(layoutPath) : null;
    const masterPath = layoutPath ? [...(await relsOf(layoutPath)).values()].find(r => r.type.endsWith('/slideMaster'))?.target : undefined;
    const master = masterPath ? await read(masterPath) : null;
    const phPos = (type: string, idx: string): Xfrm | null => {
      for (const d of [layout, master]) {
        for (const sp of deep(d, P, 'sp')) {
          const ph = deep(sp, P, 'ph')[0];
          if (!ph) continue;
          const t = ph.getAttribute('type') ?? 'body', i = ph.getAttribute('idx') ?? '';
          if ((idx && i === idx) || (!idx && t === type) || (type && t === type)) {
            const x = xfrmOf(kid(sp, P, 'spPr'));
            if (x) return x;
          }
        }
      }
      return null;
    };

    const blocks: Block[] = [];
    const byShape = new Map<string, Block>();

    const walk = async (tree: Element, map: (x: Xfrm) => Xfrm) => {
      for (const el of Array.from(tree.children)) {
        if (el.namespaceURI !== P) continue;
        const nv = el.querySelector(':scope > *:first-child');
        const shapeId = nv ? deep(nv, P, 'cNvPr')[0]?.getAttribute('id') ?? '' : '';
        if (el.localName === 'grpSp') {
          const gx = kid(kid(el, P, 'grpSpPr'), A, 'xfrm');
          const off = kid(gx, A, 'off'), ext = kid(gx, A, 'ext'), coff = kid(gx, A, 'chOff'), cext = kid(gx, A, 'chExt');
          if (off && ext && coff && cext) {
            const sx = num(ext.getAttribute('cx')) / (num(cext.getAttribute('cx')) || 1), sy = num(ext.getAttribute('cy')) / (num(cext.getAttribute('cy')) || 1);
            const ox = num(off.getAttribute('x')), oy = num(off.getAttribute('y')), cox = num(coff.getAttribute('x')), coy = num(coff.getAttribute('y'));
            await walk(el, x => map({ x: ox + (x.x - cox) * sx, y: oy + (x.y - coy) * sy, w: x.w * sx, h: x.h * sy }));
          } else await walk(el, map);
        } else if (el.localName === 'sp') {
          const ph = deep(el, P, 'ph')[0];
          const phType = ph?.getAttribute('type') ?? (ph ? 'body' : '');
          const own = xfrmOf(kid(el, P, 'spPr'));
          // A shape can carry a partial position (say, only moved sideways): fill the gaps from its placeholder.
          const inherited = ph ? phPos(phType, ph.getAttribute('idx') ?? '') : null;
          const whole = own && own.w > 0 && own.h > 0 ? own
            : inherited ? (own ? { ...inherited, x: own.x, w: own.w || inherited.w } : inherited) : null;
          const pos = whole ? map(whole) : null;
          const body = kid(el, P, 'txBody');
          if (!body) continue;
          const paras = kids(body, A, 'p');
          let size = 0, bold = false, color: string | undefined, align: 'start' | 'center' | 'end' | undefined;
          const lines: string[] = [];
          for (const p of paras) {
            const pPr = kid(p, A, 'pPr');
            const al = pPr?.getAttribute('algn');
            if (!align && al) align = al === 'ctr' ? 'center' : al === 'r' ? 'end' : 'start';
            let text = '';
            for (const c of Array.from(p.children)) {
              if (c.localName === 'r' || c.localName === 'fld') {
                const rPr = kid(c, A, 'rPr');
                if (!size && rPr?.getAttribute('sz')) size = num(rPr.getAttribute('sz')) / 100;
                if (rPr?.getAttribute('b') === '1') bold = true;
                const clr = deep(rPr, A, 'srgbClr')[0]?.getAttribute('val');
                if (!color && clr && /^[0-9a-f]{6}$/i.test(clr)) color = `#${clr}`;
                text += kid(c, A, 't')?.textContent ?? '';
              } else if (c.localName === 'br') text += '\n';
            }
            const bullet = !!kid(pPr, A, 'buChar') || !!kid(pPr, A, 'buAutoNum') || ((phType === 'body' || phType === 'obj') && !kid(pPr, A, 'buNone'));
            if (text.trim()) lines.push(bullet ? `• ${text}` : text);
          }
          const text = lines.join('\n');
          if (!text.trim()) continue;
          const isTitle = phType === 'title' || phType === 'ctrTitle';
          const common = { id: uid(), box: pos ? toBox(pos) : undefined };
          const px = size ? Math.round(size * scale) : undefined;
          const block: Block = isTitle
            ? { ...common, type: 'heading', level: phType === 'ctrTitle' ? 1 : 2, text: text.replace(/^• /gm, ''), align, size: px }
            : { ...common, type: 'text', text, size: px ?? (phType ? 22 : undefined), bold, align, color };
          blocks.push(block);
          if (shapeId) byShape.set(shapeId, block);
        } else if (el.localName === 'pic') {
          const embed = deep(el, A, 'blip')[0]?.getAttributeNS(R, 'embed');
          const target = embed ? rels.get(embed)?.target : undefined;
          const own = xfrmOf(kid(el, P, 'spPr'));
          const ext = target?.split('.').pop()?.toLowerCase() ?? '';
          if (!target || !MIME[ext]) { skipped.push(`slide ${n}: picture (${ext || 'unknown'} format)`); continue; }
          const f = zip.file(target);
          if (!f) continue;
          const blob = await f.async('blob') as Blob;
          const key = `pptx:${target}`;
          media.set(key, blob.type ? blob : new Blob([blob], { type: MIME[ext] }));
          const alt = deep(el, P, 'cNvPr')[0]?.getAttribute('descr') ?? '';
          const block: Block = { id: uid(), type: 'image', path: key, alt, fit: 'contain', box: own ? toBox(map(own)) : undefined };
          blocks.push(block);
          if (shapeId) byShape.set(shapeId, block);
        } else if (el.localName === 'graphicFrame') {
          const kind = deep(el, A, 'tbl').length ? 'table' : el.innerHTML.includes('chart') ? 'chart' : el.innerHTML.includes('diagram') ? 'SmartArt' : 'object';
          skipped.push(`slide ${n}: ${kind}`);
        }
      }
    };
    const tree = deep(sdoc, P, 'spTree')[0];
    if (tree) await walk(tree, x => x);

    // Entrance animations: each click group of the main sequence becomes one click (step).
    const mainSeq = deep(sdoc, P, 'cTn').find(c => c.getAttribute('nodeType') === 'mainSeq');
    if (mainSeq) {
      let stepNo = 0;
      for (const group of kids(kid(mainSeq, P, 'childTnLst'), P, 'par')) {
        const effects = deep(group, P, 'cTn').filter(c => c.getAttribute('presetClass'));
        if (!effects.length) continue;
        const startsOnClick = effects[0].getAttribute('nodeType') === 'clickEffect';
        if (startsOnClick || stepNo === 0) stepNo = startsOnClick ? stepNo + 1 : stepNo;
        for (const e of effects) {
          if (e.getAttribute('presetClass') !== 'entr') continue;
          const spid = deep(e, P, 'spTgt')[0]?.getAttribute('spid');
          const b = spid ? byShape.get(spid) : undefined;
          if (b) b.anim = { effect: effectFor(num(e.getAttribute('presetID')), num(e.getAttribute('presetSubtype'))), step: stepNo } satisfies Anim;
        }
      }
    }

    const bg = deep(kid(deep(sdoc, P, 'bg')[0] ?? null, P, 'bgPr'), A, 'srgbClr')[0]?.getAttribute('val');
    slides.push({ id: uid('s'), blocks, bg: bg && /^[0-9a-f]{6}$/i.test(bg) ? `#${bg}` : undefined });
  }

  const firstTitle = slides[0]?.blocks.find(b => b.type === 'heading') as { text: string } | undefined;
  return { doc: { version: 1, title: firstTitle?.text ?? '', ratio: cx / cy, slides }, media, skipped };
}

function effectFor(preset: number, sub: number): Effect {
  if (preset === 2 || preset === 12) return sub === 4 ? 'up' : sub === 1 ? 'down' : sub === 8 ? 'left' : sub === 2 ? 'right' : 'up';  // fly / peek in
  if (preset === 53 || preset === 23 || preset === 31) return 'zoom';
  if (preset === 26 || preset === 47) return 'pop';                                                                                    // bounce, swivel
  if (preset === 1) return 'none';                                                                                                     // appear
  return 'fade';
}
