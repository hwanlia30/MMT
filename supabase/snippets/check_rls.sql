-- Paste into the Supabase dashboard's SQL Editor. Lists every table in the
-- public schema and whether row level security is on. All should say true.
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relrowsecurity, c.relname;
