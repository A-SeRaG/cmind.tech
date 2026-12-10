-- CMind company books (ledger), used by the LMS Finance page.
--
-- Safe to run more than once: paste the whole file into the Supabase SQL editor and run it.
-- It only creates tables that start with "ledger_", so it never touches other apps' tables
-- in the same project (for example the CMind Finance app's txns / contracts / settings).
--
-- Who can open the books: only Supabase users listed in ledger_admins (by user id, so a
-- later sign-up with the same email can't get in). Everyone else, signed in or not, sees nothing.
-- Every insert, edit and delete is written to ledger_audit with who did it and when.

-- ── Who may open the books ──────────────────────────────────────────────────
create table if not exists public.ledger_admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  email    text not null,
  added_at timestamptz not null default now()
);

create or replace function public.is_ledger_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ledger_admins where user_id = auth.uid())
$$;

-- The app calls this right after sign-in to tell "wrong account" apart from "no data yet".
create or replace function public.ledger_access() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_ledger_admin()
$$;

-- ── Tables ──────────────────────────────────────────────────────────────────
create table if not exists public.ledger_txns (
  id           text primary key,
  type         text not null check (type in ('in', 'out')),
  amount       numeric(14, 2) not null check (amount > 0),
  date         date not null,                       -- when it belongs (accrual)
  title        text not null default '',
  description  text not null default '',
  category     text not null,
  method       text not null default '',
  status       text not null check (status in ('paid', 'due')),
  paid_date    date,                                -- when the money actually moved
  paid_by      text not null default '',            -- who paid
  paid_to      text not null default '',            -- who received it
  place        text not null default '',            -- where it was paid (branch, office, account)
  reference    text not null default '',            -- receipt / invoice / transfer number
  contract_id  text,
  school_id    text,
  school_name  text not null default '',
  payout_id    text,                                -- created by an instructor payment
  parent_id    text,                                -- a part-payment of this due entry
  note         text not null default '',
  created_by   text not null default '',            -- LMS user id
  created_at   timestamptz not null default now(),
  settled_by   text,                                -- LMS user id who recorded the payment
  settled_at   timestamptz,
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid(),
  constraint ledger_txns_paid_has_date check (status = 'due' or paid_date is not null)
);
create index if not exists ledger_txns_date_idx on public.ledger_txns (date);
create index if not exists ledger_txns_status_idx on public.ledger_txns (status) where status = 'due';
create index if not exists ledger_txns_contract_idx on public.ledger_txns (contract_id);

create table if not exists public.ledger_contracts (
  id          text primary key,
  school_id   text,
  school      text not null,
  number      text not null default '',
  value       numeric(14, 2) not null default 0 check (value >= 0),
  service     text not null default '',
  start_date  date,
  end_date    date,
  contact     text not null default '',
  phone       text not null default '',
  notes       text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);

create table if not exists public.ledger_visits (
  id            text primary key,
  teacher_id    text not null,
  teacher_name  text not null default '',
  school_id     text not null,
  date          date not null,
  days          numeric(3, 1) not null check (days in (0.5, 1)),
  rate          numeric(14, 2) not null check (rate >= 0),
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid()
);
create index if not exists ledger_visits_teacher_idx on public.ledger_visits (teacher_id, date);

create table if not exists public.ledger_payouts (
  id            text primary key,
  teacher_id    text not null,
  teacher_name  text not null default '',
  month         text not null check (month ~ '^\d{4}-\d{2}$'),
  amount        numeric(14, 2) not null check (amount > 0),
  per_school    jsonb not null default '{}',
  txn_ids       jsonb not null default '[]',
  date          date not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid()
);

create table if not exists public.ledger_transfers (
  id          text primary key,
  from_fund   text not null check (from_fund in ('profit', 'asset', 'retained')),
  to_fund     text not null check (to_fund in ('profit', 'asset', 'retained')),
  amount      numeric(14, 2) not null check (amount > 0),
  date        date not null,
  note        text not null default '',
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid(),
  constraint ledger_transfers_two_funds check (from_fund <> to_fund)
);

-- One row: company name, opening balance, categories, expense groups, payment methods.
create table if not exists public.ledger_settings (
  id          text primary key default 'main' check (id = 'main'),
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);

-- ── Audit log: every change, who made it and when (read-only for admins) ────
create table if not exists public.ledger_audit (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  actor_email text,
  tbl         text not null,
  row_id      text,
  action      text not null,
  old_row     jsonb,
  new_row     jsonb
);
create index if not exists ledger_audit_row_idx on public.ledger_audit (tbl, row_id);

create or replace function public.ledger_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

create or replace function public.ledger_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.ledger_audit (actor, actor_email, tbl, row_id, action, old_row, new_row)
  values (
    auth.uid(), auth.jwt() ->> 'email', tg_table_name,
    coalesce(case when tg_op = 'DELETE' then old.id else new.id end, ''),
    lower(tg_op),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

-- ── Triggers, row level security and grants on every ledger table ───────────
do $$
declare t text;
begin
  foreach t in array array['ledger_txns', 'ledger_contracts', 'ledger_visits', 'ledger_payouts', 'ledger_transfers', 'ledger_settings'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$s', t);
    execute format('create trigger %1$s_touch before insert or update on public.%1$s for each row execute function public.ledger_touch()', t);
    execute format('drop trigger if exists %1$s_log on public.%1$s', t);
    execute format('create trigger %1$s_log after insert or update or delete on public.%1$s for each row execute function public.ledger_log()', t);

    execute format('alter table public.%s enable row level security', t);
    execute format('alter table public.%s force row level security', t);
    execute format('drop policy if exists ledger_admins_only on public.%s', t);
    execute format('create policy ledger_admins_only on public.%s for all to authenticated using (public.is_ledger_admin()) with check (public.is_ledger_admin())', t);

    execute format('revoke all on public.%s from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%s to authenticated', t);
  end loop;
end $$;

alter table public.ledger_audit enable row level security;
drop policy if exists ledger_audit_read on public.ledger_audit;
create policy ledger_audit_read on public.ledger_audit for select to authenticated using (public.is_ledger_admin());
revoke all on public.ledger_audit from anon, authenticated;
grant select on public.ledger_audit to authenticated;

alter table public.ledger_admins enable row level security;
drop policy if exists ledger_admins_read on public.ledger_admins;
create policy ledger_admins_read on public.ledger_admins for select to authenticated using (public.is_ledger_admin());
revoke all on public.ledger_admins from anon, authenticated;
grant select on public.ledger_admins to authenticated;

revoke all on function public.is_ledger_admin() from public, anon;
revoke all on function public.ledger_access() from public, anon;
grant execute on function public.is_ledger_admin(), public.ledger_access() to authenticated;
revoke all on function public.ledger_log() from public, anon, authenticated;

-- ── Live updates (Supabase Realtime), so two admins see each other's changes ─
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['ledger_txns', 'ledger_contracts', 'ledger_visits', 'ledger_payouts', 'ledger_transfers', 'ledger_settings'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%s', t);
      end if;
    end loop;
  end if;
end $$;

-- ── Give the books to the admin account(s) ──────────────────────────────────
-- Create the user first (Authentication → Users → Add user), then run this file.
-- To add someone later: add their email to the list below and run the file again.
insert into public.ledger_admins (user_id, email)
select id, lower(email) from auth.users where lower(email) in ('hr@cmind.tech')
on conflict (user_id) do nothing;
