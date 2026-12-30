-- Security advisor clean-up (already applied to the CMind project on 2026-12-30). Safe to rerun.
-- No SECURITY DEFINER function in public may be called by signed-out visitors (anon).
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
  end loop;
end $$;
-- Fixed search_path on trigger helpers.
alter function public.ledger_touch() set search_path = public;
do $$ begin
  if exists (select 1 from pg_proc where proname = 'set_updated_at' and pronamespace = 'public'::regnamespace) then
    alter function public.set_updated_at() set search_path = public;
  end if;
end $$;
