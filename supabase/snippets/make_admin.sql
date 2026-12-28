-- Make one account an admin.
-- Local: open Studio at http://127.0.0.1:54323 → SQL Editor, paste this,
-- put the account's email below and press Run. (Online: the dashboard's SQL
-- Editor works the same way.) Sign up in the app first.
-- Roles are stored in public.profiles.role: student, instructor (teacher),
-- parent or admin. The admin checks (public.is_admin()) read this column.
update public.profiles
set role = 'admin'
where id = (select id from auth.users where lower(email) = lower('you@example.com'))
returning id, role, display_name;
-- One row back means it worked. No rows: check the email, or sign up first.
-- Then sign out and in again; the Admin tab appears in the header.
