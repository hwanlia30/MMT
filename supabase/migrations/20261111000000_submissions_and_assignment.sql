-- VirtuosoConnect: PRD v2 submission + request model (US-1.2, US-1.3)
--
-- Splits the old critique_requests table into
--   submissions       what the student uploaded and why (video, piece, focus)
--   critique_requests one submission sent to one instructor, with a deadline
-- and changes pricing to 1 credit per request.
--
-- Replaces the tables from 20261021000000. There is no real data yet, so the
-- old request table is dropped rather than migrated.

-- ---------------------------------------------------------------------------
-- Remove the old request model
-- ---------------------------------------------------------------------------

drop policy if exists "Assigned instructor reads submission files" on storage.objects;
drop function if exists public.submit_critique_request(
  bigint, bigint, text[], text, date, text, text, text, numeric);
drop function if exists public.seconds_per_credit();

alter table public.credit_ledger drop column critique_request_id;
drop table public.critique_requests;
drop type public.critique_status;
drop domain public.focus_area;

-- Ledger reasons as named in PRD v2 §8.
alter table public.credit_ledger drop constraint credit_ledger_reason_check;
update public.credit_ledger set reason = 'consume' where reason = 'critique';
update public.credit_ledger set reason = 'restore' where reason = 'refund';
alter table public.credit_ledger
  add constraint credit_ledger_reason_check
  check (reason in ('grant', 'revoke', 'consume', 'restore'));

-- ---------------------------------------------------------------------------
-- Submissions
-- ---------------------------------------------------------------------------

-- The R1 focus tags (PRD v2 §5.1). Must match FOCUS_TAGS in src/lib/critiques.ts.
create domain public.focus_tag as text
  check (value in ('intonation', 'rhythm', 'bowing', 'tone', 'phrasing', 'technique', 'other'));

create table public.submissions (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.profiles (id) on delete cascade,
  instrument_id    smallint not null references public.instruments (id),
  -- Either a piece from the catalogue, or free text when it isn't listed.
  piece_id         bigint references public.pieces (id),
  movement_id      bigint,
  piece_text       text check (char_length(piece_text) <= 300),
  target_schools   text not null check (char_length(trim(target_schools)) between 1 and 300),
  audition_date    date not null,
  focus_tags       public.focus_tag[] not null check (cardinality(focus_tags) between 1 and 3),
  question         text check (char_length(question) <= 500),
  video_path       text not null unique,
  score_path       text,
  duration_seconds numeric(7, 2) not null check (duration_seconds > 0 and duration_seconds <= 900),
  created_at       timestamptz not null default now(),
  foreign key (movement_id, piece_id) references public.movements (id, piece_id),
  check (piece_id is not null or nullif(trim(piece_text), '') is not null)
);

create index on public.submissions (student_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Critique requests
-- ---------------------------------------------------------------------------

-- PRD v2 §6.2, the states needed before the Studio exists. 'in_progress',
-- 'delivered' and 'rated' are set by the Studio and viewer.
create type public.request_status as enum (
  'unassigned', 'assigned', 'in_progress', 'delivered', 'rated', 'cancelled'
);

create table public.critique_requests (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions (id) on delete cascade,
  instructor_id uuid references public.profiles (id),
  status        public.request_status not null default 'unassigned',
  assigned_at   timestamptz,
  due_at        timestamptz,
  created_at    timestamptz not null default now(),
  check ((status = 'unassigned') = (instructor_id is null) or status = 'cancelled')
);

create index on public.critique_requests (instructor_id, due_at) where instructor_id is not null;
create index on public.critique_requests (status);

alter table public.credit_ledger
  add column request_id uuid references public.critique_requests (id);

-- ---------------------------------------------------------------------------
-- Deadlines
-- ---------------------------------------------------------------------------

-- Standard SLA: 5 business days (PRD v2 §5.1), counted in Korean time.
-- Skips weekends only; Korean public holidays are a later addition.
create function public.add_business_days(p_from timestamptz, p_days integer)
returns timestamptz
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_ts timestamp := p_from at time zone 'Asia/Seoul';
  v_left integer := p_days;
begin
  while v_left > 0 loop
    v_ts := v_ts + interval '1 day';
    if extract(isodow from v_ts) < 6 then
      v_left := v_left - 1;
    end if;
  end loop;
  return v_ts at time zone 'Asia/Seoul';
end;
$$;

create function public.sla_business_days()
returns integer
language sql
immutable
as $$ select 5 $$;

-- ---------------------------------------------------------------------------
-- Submitting (student)
-- ---------------------------------------------------------------------------

create function public.submit_critique_request(
  p_instrument_id    smallint,
  p_piece_id         bigint,
  p_movement_id      bigint,
  p_piece_text       text,
  p_target_schools   text,
  p_audition_date    date,
  p_focus_tags       text[],
  p_question         text,
  p_video_path       text,
  p_score_path       text,
  p_duration_seconds numeric,
  p_instructor_id    uuid       -- null = "any available instructor"
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_balance    integer;
  v_submission uuid;
  v_request    uuid;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  if not exists (select 1 from public.profiles where id = v_user and role = 'student') then
    raise exception 'Only student accounts can request critiques' using errcode = '42501';
  end if;

  -- The video (and score, if given) must already be uploaded into this
  -- user's own folder.
  if split_part(p_video_path, '/', 1) <> v_user::text
     or not exists (select 1 from storage.objects where bucket_id = 'performances' and name = p_video_path)
     or (p_score_path is not null and (
           split_part(p_score_path, '/', 1) <> v_user::text
           or not exists (select 1 from storage.objects where bucket_id = 'scores' and name = p_score_path)))
  then
    raise exception 'Upload not found. Please upload the files again.' using errcode = 'P0002';
  end if;

  -- Read from the file by the browser; a processing step re-checks it later.
  if p_duration_seconds is null or p_duration_seconds <= 0 or p_duration_seconds > 900 then
    raise exception 'Videos can be at most 15 minutes long' using errcode = '22023';
  end if;

  if p_instructor_id is not null
     and not exists (select 1 from public.profiles where id = p_instructor_id and role = 'instructor')
  then
    raise exception 'That instructor is not available' using errcode = '22023';
  end if;

  -- Lock this user's ledger so two submissions at once can't both spend
  -- the same credit.
  perform pg_advisory_xact_lock(hashtext('credits:' || v_user::text));

  select coalesce(sum(delta), 0) into v_balance
  from public.credit_ledger where user_id = v_user;

  if v_balance < 1 then
    raise exception 'You have no critique credits left. Please contact the VirtuosoConnect team.'
      using errcode = 'P0001';
  end if;

  insert into public.submissions (
    student_id, instrument_id, piece_id, movement_id, piece_text, target_schools,
    audition_date, focus_tags, question, video_path, score_path, duration_seconds
  ) values (
    v_user, p_instrument_id, p_piece_id, p_movement_id, nullif(trim(p_piece_text), ''),
    trim(p_target_schools), p_audition_date, p_focus_tags::public.focus_tag[],
    nullif(trim(p_question), ''), p_video_path, p_score_path, p_duration_seconds
  )
  returning id into v_submission;

  -- A chosen instructor is assigned straight away; "any available" waits
  -- in the admin queue.
  insert into public.critique_requests (submission_id, instructor_id, status, assigned_at, due_at)
  values (
    v_submission,
    p_instructor_id,
    case when p_instructor_id is null then 'unassigned' else 'assigned' end::public.request_status,
    case when p_instructor_id is null then null else now() end,
    case when p_instructor_id is null then null
         else public.add_business_days(now(), public.sla_business_days()) end
  )
  returning id into v_request;

  insert into public.credit_ledger (user_id, delta, reason, request_id)
  values (v_user, -1, 'consume', v_request);

  return v_request;
end;
$$;

-- ---------------------------------------------------------------------------
-- Withdrawing (student), before the instructor starts
-- ---------------------------------------------------------------------------

create function public.withdraw_critique_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_status public.request_status;
begin
  select r.status into v_status
  from public.critique_requests r
  join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and s.student_id = v_user
  for update of r;

  if v_status is null then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if v_status not in ('unassigned', 'assigned') then
    raise exception 'The instructor has already started this critique, so it can no longer be withdrawn'
      using errcode = 'P0001';
  end if;

  update public.critique_requests set status = 'cancelled' where id = p_request_id;
  insert into public.credit_ledger (user_id, delta, reason, request_id)
  values (v_user, 1, 'restore', p_request_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin tools (pilot console)
-- ---------------------------------------------------------------------------

create function public.assign_critique_request(p_request_id uuid, p_instructor_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = p_instructor_id and role = 'instructor') then
    raise exception 'That user is not an instructor' using errcode = '22023';
  end if;

  update public.critique_requests
  set instructor_id = p_instructor_id,
      status = 'assigned',
      assigned_at = now(),
      due_at = public.add_business_days(now(), public.sla_business_days())
  where id = p_request_id and status in ('unassigned', 'assigned');

  if not found then
    raise exception 'Only requests that have not been started can be (re)assigned' using errcode = 'P0001';
  end if;
end;
$$;

create function public.set_user_role(p_user_id uuid, p_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
end;
$$;

-- Everyone with an account, with their email and credit balance.
create function public.admin_list_users()
returns table (id uuid, email text, display_name text, role public.user_role, credits integer, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.display_name, p.role,
           coalesce((select sum(l.delta) from public.credit_ledger l where l.user_id = p.id), 0)::integer,
           p.created_at
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.created_at desc;
end;
$$;

revoke execute on function
  public.submit_critique_request(smallint, bigint, bigint, text, text, date, text[], text, text, text, numeric, uuid),
  public.withdraw_critique_request(uuid),
  public.assign_critique_request(uuid, uuid),
  public.set_user_role(uuid, public.user_role),
  public.admin_list_users()
from public, anon;
grant execute on function
  public.submit_critique_request(smallint, bigint, bigint, text, text, date, text[], text, text, text, numeric, uuid),
  public.withdraw_critique_request(uuid),
  public.assign_critique_request(uuid, uuid),
  public.set_user_role(uuid, public.user_role),
  public.admin_list_users()
to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.submissions enable row level security;
alter table public.critique_requests enable row level security;

-- Is this submission assigned to the current user (and not cancelled)?
create function public.is_assigned_instructor(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.critique_requests
    where submission_id = p_submission_id
      and instructor_id = (select auth.uid())
      and status <> 'cancelled'
  );
$$;

create policy "Read own, assigned or all (admin) submissions" on public.submissions
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_assigned_instructor(id)
    or (select public.is_admin())
  );

create policy "Read own, assigned or all (admin) requests" on public.critique_requests
  for select to authenticated
  using (
    instructor_id = (select auth.uid())
    or exists (select 1 from public.submissions s
               where s.id = submission_id and s.student_id = (select auth.uid()))
    or (select public.is_admin())
  );

-- All writes go through the functions above.
revoke insert, update, delete on public.submissions, public.critique_requests from anon, authenticated;

-- Instructors are a public roster inside the app (students choose one), and
-- an instructor can see the name of a student they are critiquing.
create policy "Signed-in users see instructors" on public.profiles
  for select to authenticated using (role = 'instructor');

create policy "Instructors see their students" on public.profiles
  for select to authenticated
  using (exists (
    select 1 from public.submissions s
    where s.student_id = profiles.id and public.is_assigned_instructor(s.id)
  ));

-- Files: the assigned instructor (and admins) may open a submission's
-- video and score.
create policy "Assigned instructor reads submission files" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('performances', 'scores')
    and exists (
      select 1 from public.submissions s
      where name in (s.video_path, s.score_path)
        and (public.is_assigned_instructor(s.id) or public.is_admin())
    )
  );

-- Students may delete their own files unless an active request uses them
-- (used when withdrawing, and to clean up abandoned uploads).
create policy "Students delete own unused files" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('performances', 'scores')
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (
      select 1 from public.submissions s
      join public.critique_requests r on r.submission_id = s.id
      where name in (s.video_path, s.score_path) and r.status <> 'cancelled'
    )
  );
