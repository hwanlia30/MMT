-- Teachers' busy dates: ranges when they can't take new critiques. Students
-- see them on the teacher's portfolio ("Busy until …").

create function public.is_instructor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'instructor' and not suspended
  );
$$;

create table public.instructor_busy_dates (
  id            uuid primary key default gen_random_uuid(),
  instructor_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  starts_on     date not null,
  ends_on       date not null,
  note          text check (char_length(note) <= 200),
  created_at    timestamptz not null default now(),
  constraint busy_dates_in_order check (ends_on >= starts_on)
);

create index instructor_busy_dates_by_instructor on public.instructor_busy_dates (instructor_id, ends_on);

alter table public.instructor_busy_dates enable row level security;

-- Any signed-in user can read them (they show on portfolios).
create policy "Signed-in users read busy dates" on public.instructor_busy_dates
  for select to authenticated using (true);

-- Only teachers add and remove their own. No updates: remove and add again.
create policy "Teachers add their own busy dates" on public.instructor_busy_dates
  for insert to authenticated
  with check (instructor_id = (select auth.uid()) and (select public.is_instructor()));

create policy "Teachers remove their own busy dates" on public.instructor_busy_dates
  for delete to authenticated
  using (instructor_id = (select auth.uid()) and (select public.is_instructor()));

revoke all on public.instructor_busy_dates from anon;
revoke update, truncate on public.instructor_busy_dates from authenticated;
