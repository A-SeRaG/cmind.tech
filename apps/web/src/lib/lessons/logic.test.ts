import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFill, checkMatch, checkMcq, checkOrder, cleanDoc, embedUrl, parseFill, shuffled, stepsOf } from './logic';

test('fill-in blanks: several accepted answers, case, spaces and Arabic spelling forgiven', () => {
  const b = { id: 'f', type: 'fill' as const, text: 'Egypt\'s capital is [[Cairo|القاهرة]] and [[ Python ]] is a language.' };
  assert.equal(parseFill(b.text).filter(p => p.kind === 'blank').length, 2);
  assert.deepEqual(checkFill(b, ['  cairo ', 'python']), [true, true]);
  assert.deepEqual(checkFill(b, ['القاهره', 'java']), [true, false]);
  assert.deepEqual(checkFill(b, []), [false, false]);
});

test('multiple choice needs exactly the right set', () => {
  const b = { id: 'm', type: 'mcq' as const, question: '', options: [{ id: 'a', text: '' }, { id: 'b', text: '' }, { id: 'c', text: '' }], correct: ['a', 'c'] };
  assert.equal(checkMcq(b, ['c', 'a']), true);
  assert.equal(checkMcq(b, ['a']), false);
  assert.equal(checkMcq(b, ['a', 'b', 'c']), false);
});

test('ordering and matching', () => {
  assert.equal(checkOrder({ id: 'o', type: 'order', prompt: '', items: ['x', 'y', 'z'] }, ['x', 'y', 'z']), true);
  assert.equal(checkOrder({ id: 'o', type: 'order', prompt: '', items: ['x', 'y', 'z'] }, ['y', 'x', 'z']), false);
  assert.deepEqual(checkMatch({ id: 'm', type: 'match', prompt: '', pairs: [{ left: 'a', right: '1' }, { left: 'b', right: '2' }] }, ['1', '1']), [true, false]);
});

test('shuffle is stable for a block and never leaves the answer order', () => {
  const items = ['a', 'b', 'c', 'd'];
  assert.deepEqual(shuffled(items, 'block-1'), shuffled(items, 'block-1'));
  assert.notDeepEqual(shuffled(items, 'block-1'), items);
  assert.notDeepEqual(shuffled(['a', 'b'], 'x'), ['a', 'b']);
});

test('only YouTube and Vimeo play, through privacy-friendly embeds', () => {
  assert.equal(embedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');
  assert.equal(embedUrl('https://youtu.be/dQw4w9WgXcQ?t=3'), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1');
  assert.equal(embedUrl('https://vimeo.com/123456789'), 'https://player.vimeo.com/video/123456789?dnt=1');
  assert.equal(embedUrl('javascript:alert(1)'), null);
  assert.equal(embedUrl('https://evil.example/embed/x'), null);
  assert.equal(embedUrl('http://youtube.com/watch?v=dQw4w9WgXcQ'), null);
});

test('documents from the database are cleaned: unknown blocks dropped, bad values fixed', () => {
  const d = cleanDoc({ title: 'L', slides: [{ id: 's1', bg: 'url(x)', blocks: [
    { id: 'a', type: 'heading', text: 'Hi', level: 9, anim: { effect: 'zoom', step: 2 } },
    { id: 'b', type: 'script', text: '<script>' },
    { id: 'c', type: 'image', path: '../../secret', alt: 'x', box: { x: 10, y: 10, w: 9999, h: 20 } },
    { id: 'd', type: 'mcq', question: 'q', options: [{ id: 'o1', text: 'A' }], correct: ['o1', 'nope'] },
  ] }, 'junk'] });
  const s = d.slides[0];
  assert.equal(s.bg, undefined);
  assert.deepEqual(s.blocks.map(b => b.type), ['heading', 'image', 'mcq']);
  assert.equal((s.blocks[0] as { level: number }).level, 1);
  assert.equal(stepsOf(s), 2);
  assert.equal((s.blocks[1] as { path: string }).path, '//secret');
  assert.equal(s.blocks[1].box?.w, 200);
  assert.deepEqual((s.blocks[2] as { correct: string[] }).correct, ['o1']);
  assert.equal(d.slides.length, 2);
});
