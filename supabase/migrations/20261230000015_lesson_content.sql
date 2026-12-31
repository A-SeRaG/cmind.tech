-- Interactive lessons: the content of each lesson, and the pictures it uses.
-- Safe to run more than once. Needs 20261230000012_lms_accounts.sql (lms_me / lms_is_admin).
--
-- Each lesson has up to two rows: 'draft' (what the admin is editing) and 'published' (what teachers
-- and students see). Only admins can read drafts or change anything. Content is loaded only when a
-- lesson is opened, so it never weighs on the rest of the app.

create table if not exists public.lesson_content (
  id          text primary key,                      -- '<lessonId>:draft' or '<lessonId>:published'
  lesson_id   text not null,
  stage       text not null check (stage in ('draft', 'published')),
  track_id    text not null default '',
  doc         jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  constraint lesson_content_id check (id = lesson_id || ':' || stage),
  constraint lesson_content_doc check (jsonb_typeof(doc) = 'object' and jsonb_typeof(doc -> 'slides') = 'array'),
  unique (lesson_id, stage)
);

drop trigger if exists lesson_content_touch on public.lesson_content;
create trigger lesson_content_touch before insert or update on public.lesson_content
  for each row execute function public.ledger_touch();
drop trigger if exists lesson_content_log on public.lesson_content;
create trigger lesson_content_log after insert or update or delete on public.lesson_content
  for each row execute function public.ledger_log();

alter table public.lesson_content enable row level security;
alter table public.lesson_content force row level security;
drop policy if exists lesson_read on public.lesson_content;
drop policy if exists lesson_write on public.lesson_content;
create policy lesson_read on public.lesson_content for select to authenticated
  using (public.lms_is_admin() or (stage = 'published' and public.lms_me() is not null));
create policy lesson_write on public.lesson_content for all to authenticated
  using (public.lms_is_admin()) with check (public.lms_is_admin());
revoke all on public.lesson_content from anon, authenticated;
grant select, insert, update, delete on public.lesson_content to authenticated;

-- Pictures: a private bucket. Signed-in LMS members can read (through short-lived signed links);
-- only admins can upload, replace or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesson-media', 'lesson-media', false, 10485760, array['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists lesson_media_read on storage.objects;
drop policy if exists lesson_media_insert on storage.objects;
drop policy if exists lesson_media_update on storage.objects;
drop policy if exists lesson_media_delete on storage.objects;
create policy lesson_media_read on storage.objects for select to authenticated
  using (bucket_id = 'lesson-media' and (public.lms_is_admin() or public.lms_me() is not null));
create policy lesson_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'lesson-media' and public.lms_is_admin());
create policy lesson_media_update on storage.objects for update to authenticated
  using (bucket_id = 'lesson-media' and public.lms_is_admin()) with check (bucket_id = 'lesson-media' and public.lms_is_admin());
create policy lesson_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'lesson-media' and public.lms_is_admin());
