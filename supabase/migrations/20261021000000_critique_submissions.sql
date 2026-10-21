-- VirtuosoConnect: critique credits + performance submissions (MVP step 3)
--
-- Flow: the browser uploads the video and score PDF straight to Supabase
-- Storage (into a folder named after the student's user id), then calls
-- submit_critique_request(), which checks the files, charges credits and
-- creates the request in one transaction.

-- ---------------------------------------------------------------------------
-- Credits
-- ---------------------------------------------------------------------------

-- An append-only ledger: a balance is the sum of a user's rows. Grants are
-- positive, spending is negative. Nothing is ever updated or deleted, so every
-- credit can be traced (needed later for billing and refunds).
create table public.credit_ledger (
  id                 bigint generated always as identity primary key,
  user_id            uuid not null references public.profiles (id) on delete cascade,
  delta              integer not null check (delta <> 0),
  reason             text not null check (reason in ('grant', 'critique', 'refund')),
  critique_request_id uuid,
  note               text,
  created_at         timestamptz not null default now()
);

create index on public.credit_ledger (user_id);

create function public.credit_balance()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(sum(delta), 0)::integer
  from public.credit_ledger
  where user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Critique requests
-- ---------------------------------------------------------------------------

create type public.critique_status as enum ('submitted', 'in_review', 'delivered', 'cancelled');

-- What the student wants feedback on. Kept as a check list rather than a
-- table so the submission form and the database agree on one set of values.
create domain public.focus_area as text
  check (value in (
    'intonation', 'rhythm', 'tone', 'bowing', 'phrasing',
    'technique', 'dynamics', 'memory', 'stage_presence'
  ));

create table public.critique_requests (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.profiles (id) on delete cascade,
  instructor_id    uuid references public.profiles (id),
  piece_id         bigint not null references public.pieces (id),
  movement_id      bigint,
  focus_areas      public.focus_area[] not null check (cardinality(focus_areas) between 1 and 3),
  target_school    text,
  audition_date    date,
  student_notes    text check (char_length(student_notes) <= 2000),
  video_path       text not null,
  score_path       text not null,
  duration_seconds numeric(7, 2) not null check (duration_seconds > 0),
  credits_charged  smallint not null check (credits_charged > 0),
  status           public.critique_status not null default 'submitted',
  created_at       timestamptz not null default now(),
  foreign key (movement_id, piece_id) references public.movements (id, piece_id)
);

create index on public.critique_requests (student_id, created_at desc);
create index on public.critique_requests (instructor_id) where instructor_id is not null;

alter table public.credit_ledger
  add foreign key (critique_request_id) references public.critique_requests (id);

-- One credit covers up to this many seconds of performance.
create function public.seconds_per_credit()
returns integer
language sql
immutable
as $$ select 480 $$;  -- 8 minutes

-- ---------------------------------------------------------------------------
-- Storage buckets (private; files live under "<user id>/...")
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('performances', 'performances', false, 2147483648, array['video/mp4', 'video/quicktime']),
  ('scores',       'scores',       false, 20971520,   array['application/pdf']);

create policy "Students upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('performances', 'scores')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Needed so an interrupted upload can resume (tus re-checks the object).
create policy "Students read own files" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('performances', 'scores')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- The assigned instructor may watch the video and read the score.
create policy "Assigned instructor reads submission files" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('performances', 'scores')
    and exists (
      select 1 from public.critique_requests r
      where r.instructor_id = (select auth.uid())
        and name in (r.video_path, r.score_path)
    )
  );

-- ---------------------------------------------------------------------------
-- Submitting: the only way to create a request
-- ---------------------------------------------------------------------------

create function public.submit_critique_request(
  p_piece_id         bigint,
  p_movement_id      bigint,
  p_focus_areas      text[],
  p_target_school    text,
  p_audition_date    date,
  p_student_notes    text,
  p_video_path       text,
  p_score_path       text,
  p_duration_seconds numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := auth.uid();
  v_credits integer;
  v_balance integer;
  v_id      uuid;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  if not exists (select 1 from public.profiles where id = v_user and role = 'student') then
    raise exception 'Only student accounts can request critiques' using errcode = '42501';
  end if;

  -- Both files must already be uploaded, by this user, into their own folder.
  if split_part(p_video_path, '/', 1) <> v_user::text
     or split_part(p_score_path, '/', 1) <> v_user::text
     or not exists (select 1 from storage.objects where bucket_id = 'performances' and name = p_video_path)
     or not exists (select 1 from storage.objects where bucket_id = 'scores' and name = p_score_path)
  then
    raise exception 'Upload not found. Please upload the video and score again.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.critique_requests where video_path = p_video_path) then
    raise exception 'This video was already submitted' using errcode = '23505';
  end if;

  -- The duration is read by the browser from the video file. A later
  -- processing step (ffprobe) re-measures it and flags any mismatch.
  if p_duration_seconds is null or p_duration_seconds <= 0 or p_duration_seconds > 3600 then
    raise exception 'Video length must be between 1 second and 60 minutes' using errcode = '22023';
  end if;

  v_credits := ceil(p_duration_seconds / public.seconds_per_credit());

  -- Lock this user's ledger so two submissions at once can't both spend
  -- the same credit.
  perform pg_advisory_xact_lock(hashtext('credits:' || v_user::text));

  select coalesce(sum(delta), 0) into v_balance
  from public.credit_ledger where user_id = v_user;

  if v_balance < v_credits then
    raise exception 'Not enough credits: this video needs %, you have %', v_credits, v_balance
      using errcode = 'P0001';
  end if;

  insert into public.critique_requests (
    student_id, piece_id, movement_id, focus_areas, target_school, audition_date,
    student_notes, video_path, score_path, duration_seconds, credits_charged
  ) values (
    v_user, p_piece_id, p_movement_id, p_focus_areas::public.focus_area[],
    nullif(trim(p_target_school), ''), p_audition_date, nullif(trim(p_student_notes), ''),
    p_video_path, p_score_path, p_duration_seconds, v_credits
  )
  returning id into v_id;

  insert into public.credit_ledger (user_id, delta, reason, critique_request_id)
  values (v_user, -v_credits, 'critique', v_id);

  return v_id;
end;
$$;

revoke execute on function public.submit_critique_request from public, anon;
grant execute on function public.submit_critique_request to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.credit_ledger enable row level security;
alter table public.critique_requests enable row level security;

-- Read-only from the app: rows are written by submit_critique_request() or
-- by an admin granting credits.
create policy "Users read own ledger" on public.credit_ledger
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "Admins grant credits" on public.credit_ledger
  for insert to authenticated with check ((select public.is_admin()));

create policy "Students and assigned instructors read requests" on public.critique_requests
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or instructor_id = (select auth.uid())
    or (select public.is_admin())
  );

create policy "Admins manage requests" on public.critique_requests
  for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

revoke insert, update, delete on public.credit_ledger, public.critique_requests from anon;
revoke update, delete on public.credit_ledger from authenticated;
revoke insert, delete on public.critique_requests from authenticated;
