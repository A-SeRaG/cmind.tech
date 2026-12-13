-- Everything else the LMS keeps (accounts, schools, classes, timetables, pay, tasks, points,
-- curriculum, assignments, news, messages, submissions), one row per record.
--
-- Safe to run more than once. Needs 20261210000010_ledger.sql first (it uses ledger_admins
-- for "who is an admin" and ledger_audit for the change log).
--
-- id    = "<store>|<kind>|<record id>", e.g. "cmind-schools-v1|sessions|ses-42"
-- store = which part of the app (cmind-accounts-v1, cmind-schools-v1, ...)
-- kind  = which list inside it (accounts, schools, sessions, ...)
-- data  = the record itself, as the app stores it
create table if not exists public.lms_records (
  id          text primary key,
  store       text not null,
  kind        text not null,
  rid         text not null,
  ord         integer not null default 0,     -- position in its list
  data        jsonb,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  constraint lms_records_id_parts check (id = store || '|' || kind || '|' || rid),
  constraint lms_records_store check (store ~ '^cmind-[a-z0-9-]+$')
);
create index if not exists lms_records_store_idx on public.lms_records (store, kind);

drop trigger if exists lms_records_touch on public.lms_records;
create trigger lms_records_touch before insert or update on public.lms_records
  for each row execute function public.ledger_touch();
drop trigger if exists lms_records_log on public.lms_records;
create trigger lms_records_log after insert or update or delete on public.lms_records
  for each row execute function public.ledger_log();

alter table public.lms_records enable row level security;
alter table public.lms_records force row level security;
drop policy if exists lms_admins_only on public.lms_records;
create policy lms_admins_only on public.lms_records for all to authenticated
  using (public.is_ledger_admin()) with check (public.is_ledger_admin());
revoke all on public.lms_records from anon, authenticated;
grant select, insert, update, delete on public.lms_records to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lms_records') then
    alter publication supabase_realtime add table public.lms_records;
  end if;
end $$;
