-- Real accounts for everyone: each LMS account (admin, school admin, teacher, student) gets a
-- Supabase login, and every row of lms_records is visible / writable only to the people it concerns.
--
-- Safe to run more than once. Needs 20261210000010_ledger.sql and 20261213000011_lms_records.sql.
--
-- Who is who: lms_profiles links a Supabase user to an LMS account id. Role, school and class come
-- from that account's row in lms_records, which only admins can change, so nobody can promote
-- themselves. Logins are created and changed only by the admin-users Edge Function (service role).

create table if not exists public.lms_profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  account_id  text not null unique,
  created_at  timestamptz not null default now()
);
alter table public.lms_profiles enable row level security;
alter table public.lms_profiles force row level security;
revoke all on public.lms_profiles from anon, authenticated;
grant select on public.lms_profiles to authenticated;

-- The signed-in person's LMS account (role, schoolId, groupId…), or null.
create or replace function public.lms_me() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(r.data, '{}'::jsonb) || jsonb_build_object('id', p.account_id)
  from public.lms_profiles p
  left join public.lms_records r on r.id = 'cmind-accounts-v1|accounts|' || p.account_id
  where p.user_id = auth.uid()
$$;

create or replace function public.lms_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_ledger_admin() or coalesce(public.lms_me() ->> 'role', '') = 'admin'
$$;

-- What the app needs right after sign-in.
create or replace function public.lms_whoami() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('account', public.lms_me(), 'admin', public.lms_is_admin(), 'books', public.is_ledger_admin())
$$;

create or replace function public.lms_account_school(account text) returns text
language sql stable security definer set search_path = public as $$
  select data ->> 'schoolId' from public.lms_records where id = 'cmind-accounts-v1|accounts|' || account
$$;
create or replace function public.lms_class_school(class text) returns text
language sql stable security definer set search_path = public as $$
  select data ->> 'schoolId' from public.lms_records where id = 'cmind-schools-v1|classes|' || class
$$;

drop policy if exists lms_profiles_read on public.lms_profiles;
create policy lms_profiles_read on public.lms_profiles for select to authenticated
  using (user_id = auth.uid() or public.lms_is_admin());

-- ── Who may see a row ───────────────────────────────────────────────────────
create or replace function public.lms_can_see(r public.lms_records) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  me jsonb := public.lms_me();
  role text; sch text; grp text; uid text; d jsonb := r.data;
begin
  if public.is_ledger_admin() then return true; end if;
  if me is null then return false; end if;
  role := coalesce(me ->> 'role', ''); sch := coalesce(me ->> 'schoolId', ''); grp := coalesce(me ->> 'groupId', ''); uid := me ->> 'id';
  if role = 'admin' then return true; end if;
  if r.rid in ('__shape__', '__value__') then return true; end if;     -- list markers, no content
  if jsonb_typeof(d) <> 'object' and r.kind not in ('done') then return false; end if;
  case r.store || '|' || r.kind
    when 'cmind-accounts-v1|accounts' then
      return r.rid = uid or (sch <> '' and d ->> 'schoolId' = sch and (
        role in ('teacher', 'school_admin')
        or d ->> 'role' in ('teacher', 'school_admin')
        or (grp <> '' and d ->> 'groupId' = grp)));
    when 'cmind-schools-v1|schools' then return r.rid = sch;
    when 'cmind-schools-v1|classes', 'cmind-schools-v1|subjects', 'cmind-schools-v1|teaching', 'cmind-schools-v1|sessions' then
      return sch <> '' and d ->> 'schoolId' = sch;
    when 'cmind-pay-v2|pay' then return r.rid = uid;
    when 'cmind-tasks-v1|tasks' then
      return sch <> '' and d ->> 'schoolId' = sch and (role <> 'student' or d ->> 'classId' = grp);
    when 'cmind-tasks-v1|done' then
      return exists (select 1 from public.lms_records t where t.id = 'cmind-tasks-v1|tasks|' || r.rid
                     and t.data ->> 'schoolId' = sch and (role <> 'student' or t.data ->> 'classId' = grp));
    when 'cmind-gamification-v2|tracks', 'cmind-gamification-v2|rules' then return true;
    when 'cmind-gamification-v2|events' then
      return d ->> 'studentId' = uid or (sch <> '' and public.lms_account_school(d ->> 'studentId') = sch);
    when 'cmind-data-v1|news' then return sch <> '' and d ->> 'schoolId' = sch;
    when 'cmind-data-v1|assignments', 'cmind-data-v1|messages' then
      return (grp <> '' and d ->> 'groupId' = grp) or (role <> 'student' and sch <> '' and public.lms_class_school(d ->> 'groupId') = sch);
    when 'cmind-data-v1|submissions' then
      return d ->> 'studentId' = uid or (role <> 'student' and sch <> '' and public.lms_account_school(d ->> 'studentId') = sch);
    else return false;
  end case;
end $$;

-- ── Who may add, change or remove a row ─────────────────────────────────────
create or replace function public.lms_can_write(r public.lms_records) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  me jsonb := public.lms_me();
  role text; sch text; uid text; d jsonb := r.data;
begin
  if public.is_ledger_admin() then return true; end if;
  if me is null then return false; end if;
  role := coalesce(me ->> 'role', ''); sch := coalesce(me ->> 'schoolId', ''); uid := me ->> 'id';
  if role = 'admin' then return true; end if;
  if r.rid in ('__shape__', '__value__') or sch = '' then return false; end if;
  case r.store || '|' || r.kind
    when 'cmind-tasks-v1|tasks' then
      return role in ('teacher', 'school_admin') and d ->> 'teacherId' = uid and d ->> 'schoolId' = sch;
    when 'cmind-tasks-v1|done' then
      return role in ('teacher', 'student') and public.lms_can_see(r);
    when 'cmind-gamification-v2|events' then
      return (role = 'student' and d ->> 'studentId' = uid)
          or (role = 'teacher' and public.lms_account_school(d ->> 'studentId') = sch);
    when 'cmind-data-v1|assignments' then
      return role = 'teacher' and d ->> 'teacherId' = uid and public.lms_class_school(d ->> 'groupId') = sch;
    when 'cmind-data-v1|news' then
      return role in ('teacher', 'school_admin') and d ->> 'authorId' = uid and d ->> 'schoolId' = sch;
    when 'cmind-data-v1|messages' then
      return d ->> 'senderId' = uid and public.lms_can_see(r);
    when 'cmind-data-v1|submissions' then
      return (role = 'student' and d ->> 'studentId' = uid)
          or (role = 'teacher' and public.lms_account_school(d ->> 'studentId') = sch);
    else return false;
  end case;
end $$;

drop policy if exists lms_admins_only on public.lms_records;
drop policy if exists lms_read on public.lms_records;
drop policy if exists lms_insert on public.lms_records;
drop policy if exists lms_update on public.lms_records;
drop policy if exists lms_delete on public.lms_records;
create policy lms_read on public.lms_records for select to authenticated using (public.lms_can_see(lms_records));
create policy lms_insert on public.lms_records for insert to authenticated with check (public.lms_can_write(lms_records));
create policy lms_update on public.lms_records for update to authenticated
  using (public.lms_can_write(lms_records)) with check (public.lms_can_write(lms_records));
create policy lms_delete on public.lms_records for delete to authenticated using (public.lms_can_write(lms_records));

revoke all on function public.lms_me(), public.lms_is_admin(), public.lms_whoami(), public.lms_account_school(text),
  public.lms_class_school(text), public.lms_can_see(public.lms_records), public.lms_can_write(public.lms_records) from public, anon;
grant execute on function public.lms_me(), public.lms_is_admin(), public.lms_whoami(), public.lms_account_school(text),
  public.lms_class_school(text), public.lms_can_see(public.lms_records), public.lms_can_write(public.lms_records) to authenticated;

-- The built-in admin account gets its link to the existing Supabase user.
insert into public.lms_profiles (user_id, account_id)
select id, 'admin-hr' from auth.users where lower(email) = 'hr@cmind.tech'
on conflict do nothing;

