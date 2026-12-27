-- Richer teacher profiles (Dec 27 interviews): education, teaching years,
-- ensembles, languages, links to more performances, and critique-time stats
-- taken from the Studio time we already track (critiques.studio_seconds,
-- active time only).

alter table public.profiles
  add column education      jsonb not null default '[]'::jsonb,  -- [{ "school": "...", "degree": "..." }]
  add column teaching_years smallint check (teaching_years between 0 and 80),
  add column ensembles      text check (char_length(ensembles) <= 1000),
  add column languages      text[] not null default '{}',
  add constraint education_is_list check (jsonb_typeof(education) = 'array' and jsonb_array_length(education) <= 5),
  -- Keep in step with CRITIQUE_LANGUAGES in src/lib/profile.ts.
  add constraint languages_known check (languages <@ array['ko', 'en', 'ja', 'zh', 'de', 'fr', 'es', 'it', 'ru']::text[]);

grant update (education, teaching_years, ensembles, languages) on public.profiles to authenticated;

-- Links to more of a teacher's performances (YouTube or similar). Shown as
-- plain links, free to everyone signed in. The teacher confirms each time
-- that they are their own performances or that they may share them.
create table public.teacher_links (
  id               uuid primary key default gen_random_uuid(),
  instructor_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title            text not null check (char_length(trim(title)) between 1 and 120),
  url              text not null check (url ~* '^https://[^\s/$.?#].[^\s]*$' and char_length(url) <= 500),
  rights_confirmed boolean not null check (rights_confirmed),
  created_at       timestamptz not null default now()
);
create index teacher_links_by_instructor on public.teacher_links (instructor_id, created_at);

alter table public.teacher_links enable row level security;
create policy "Signed-in users read performance links" on public.teacher_links
  for select to authenticated using (true);
create policy "Teachers add their own links" on public.teacher_links
  for insert to authenticated
  with check (instructor_id = (select auth.uid()) and (select public.is_instructor())
              and (select count(*) from public.teacher_links where instructor_id = (select auth.uid())) < 10);
create policy "Teachers remove their own links" on public.teacher_links
  for delete to authenticated
  using (instructor_id = (select auth.uid()));
revoke all on public.teacher_links from anon;
revoke update, truncate on public.teacher_links from authenticated;

-- Critique numbers for one teacher: when they joined, how many critiques they
-- delivered, total active Studio time, median days to send a critique back,
-- and average Studio time per recording length. The app shows the time and
-- speed figures only from 3 delivered critiques (MIN_CRITIQUES_FOR_STATS).
create function public.teacher_stats(p_instructor_id uuid)
returns table (
  joined_at        timestamptz,
  delivered        integer,
  studio_seconds   bigint,
  median_hours     numeric,
  avg_seconds_5    integer, count_5  integer,
  avg_seconds_10   integer, count_10 integer,
  avg_seconds_15   integer, count_15 integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with d as (
    select c.studio_seconds,
           extract(epoch from (c.delivered_at - coalesce(r.assigned_at, r.created_at))) / 3600 as hours,
           coalesce(r.length_minutes, public.price_length(s.duration_seconds)) as len
    from public.critiques c
    join public.critique_requests r on r.id = c.request_id
    join public.submissions s on s.id = r.submission_id
    where c.instructor_id = p_instructor_id and c.status = 'delivered'
  )
  select p.created_at,
         (select count(*) from d)::integer,
         (select coalesce(sum(studio_seconds), 0) from d)::bigint,
         (select round(percentile_cont(0.5) within group (order by hours)::numeric, 1) from d),
         (select avg(studio_seconds)::integer from d where len = 5),  (select count(*) from d where len = 5)::integer,
         (select avg(studio_seconds)::integer from d where len = 10), (select count(*) from d where len = 10)::integer,
         (select avg(studio_seconds)::integer from d where len = 15), (select count(*) from d where len = 15)::integer
  from public.profiles p
  where p.id = p_instructor_id and p.role = 'instructor';
$$;
revoke execute on function public.teacher_stats(uuid) from public, anon;
grant execute on function public.teacher_stats(uuid) to authenticated;

-- Join date and delivered count for every teacher (Musicians cards).
create function public.teacher_summaries()
returns table (instructor_id uuid, joined_at timestamptz, delivered integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.created_at,
         (select count(*) from public.critiques c where c.instructor_id = p.id and c.status = 'delivered')::integer
  from public.profiles p
  where p.role = 'instructor' and not p.suspended;
$$;
revoke execute on function public.teacher_summaries() from public, anon;
grant execute on function public.teacher_summaries() to authenticated;
