-- Paste into the Supabase dashboard's SQL Editor. Sign up in the app first,
-- then put that account's email below and press Run.
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com')
returning id, role, display_name;
