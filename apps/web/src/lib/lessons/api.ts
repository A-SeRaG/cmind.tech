import { getClient } from '@/lib/cloud/ledgerSync';
import { cleanDoc } from './logic';
import type { LessonDoc } from './types';

/**
 * Lesson content in the database (lesson_content) and pictures in the private lesson-media bucket.
 * Content is fetched only when a lesson is opened. Pictures are shown through signed links that
 * expire after an hour, so a copied link stops working.
 */
const BUCKET = 'lesson-media';
const SIGN_SECONDS = 3600;

async function db() {
  const c = await getClient();
  if (!c) throw new Error('no database');
  return c;
}

export type Stage = 'draft' | 'published';
export interface LoadedLesson { doc: LessonDoc; stage: Stage; updatedAt: string }

/** The published version (or, for admins asking for it, the draft). null if there's none. */
export async function loadLesson(lessonId: string, prefer: Stage): Promise<LoadedLesson | null> {
  const c = await db();
  const { data, error } = await c.from('lesson_content').select('stage, doc, updated_at').eq('lesson_id', lessonId);
  if (error) throw error;
  const rows = (data ?? []) as { stage: Stage; doc: unknown; updated_at: string }[];
  const row = rows.find(r => r.stage === prefer) ?? rows.find(r => r.stage === 'published') ?? rows.find(r => r.stage === 'draft');
  return row ? { doc: cleanDoc(row.doc), stage: row.stage, updatedAt: row.updated_at } : null;
}

export async function saveLesson(lessonId: string, trackId: string, doc: LessonDoc, publish: boolean): Promise<void> {
  const c = await db();
  const rows = [{ id: `${lessonId}:draft`, lesson_id: lessonId, stage: 'draft', track_id: trackId, doc }];
  if (publish) rows.push({ id: `${lessonId}:published`, lesson_id: lessonId, stage: 'published', track_id: trackId, doc });
  const { error } = await c.from('lesson_content').upsert(rows);
  if (error) throw error;
}

/** Take the lesson down: students no longer see it; the draft stays. */
export async function unpublishLesson(lessonId: string): Promise<void> {
  const c = await db();
  const { error } = await c.from('lesson_content').delete().eq('id', `${lessonId}:published`);
  if (error) throw error;
}

export async function isPublished(lessonId: string): Promise<boolean> {
  const c = await db();
  const { data } = await c.from('lesson_content').select('id').eq('id', `${lessonId}:published`).maybeSingle();
  return !!data;
}

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

/** Upload a picture for a lesson (admins only, enforced by the database). Returns its path. */
export async function uploadImage(lessonId: string, file: Blob): Promise<string> {
  const ext = EXT[file.type];
  if (!ext) throw new Error('unsupported image');
  if (file.size > 10 * 1024 * 1024) throw new Error('image over 10 MB');
  const c = await db();
  const path = `lessons/${lessonId.replace(/[^\w-]/g, '')}/${crypto.randomUUID()}.${ext}`;
  const { error } = await c.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false, cacheControl: '3600' });
  if (error) throw error;
  return path;
}

const cache = new Map<string, { url: string; until: number }>();
/** Signed, expiring links for pictures, reused until shortly before they expire. */
export async function signImages(paths: string[]): Promise<Record<string, string>> {
  const now = Date.now();
  const need = [...new Set(paths.filter(p => p && !((cache.get(p)?.until ?? 0) > now + 60_000)))];
  if (need.length) {
    const c = await db();
    const { data, error } = await c.storage.from(BUCKET).createSignedUrls(need, SIGN_SECONDS);
    if (error) throw error;
    for (const r of data ?? []) if (r.path && r.signedUrl) cache.set(r.path, { url: r.signedUrl, until: now + SIGN_SECONDS * 1000 });
  }
  return Object.fromEntries(paths.filter(p => cache.has(p)).map(p => [p, cache.get(p)!.url]));
}
