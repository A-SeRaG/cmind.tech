-- Run AFTER the LMS version that logs everyone in through Supabase is live.
-- (The older app still checks passwords against these hashes; removing them first would lock it out.)
-- Safe to run more than once.

-- Old local passwords are no longer used (logins live in Supabase Auth); don't keep their hashes
-- where teachers can read account rows.
update public.lms_records
   set data = data - 'salt' - 'passwordHash' - 'iterations'
 where store = 'cmind-accounts-v1' and kind = 'accounts' and jsonb_typeof(data) = 'object'
   and (data ? 'passwordHash' or data ? 'salt' or data ? 'iterations');

-- The change log kept copies of the old rows; drop the hashes there too.
update public.ledger_audit
   set old_row = jsonb_set(old_row, '{data}', (old_row -> 'data') - 'salt' - 'passwordHash' - 'iterations')
 where tbl = 'lms_records' and row_id like 'cmind-accounts-v1|accounts|%' and old_row -> 'data' ? 'passwordHash';
update public.ledger_audit
   set new_row = jsonb_set(new_row, '{data}', (new_row -> 'data') - 'salt' - 'passwordHash' - 'iterations')
 where tbl = 'lms_records' and row_id like 'cmind-accounts-v1|accounts|%' and new_row -> 'data' ? 'passwordHash';
