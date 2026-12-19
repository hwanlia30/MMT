-- VirtuosoConnect: pilot features from the Dec 20 PRD
--
--   * teacher profiles (instruments, background, sample critique, ratings)
--   * critique requests with a goal and a required special request,
--     anonymous by default (the teacher sees a student code, not a name)
--   * trial requests: one recording sent free to 2-3 teachers
--   * student review: rating, and "continue with this teacher" (a match)
--   * video library: teacher performances with phrasing notes and chapters,
--     reviewed by an admin before students see them
--   * reports: anyone reports a problem, an admin records the outcome
--   * an admin action log

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column instrument_ids  smallint[] not null default '{}',
  add column background      text check (char_length(background) <= 2000),
  add column sample_critique text check (char_length(sample_critique) <= 3000),
  -- PRD §2: which kind of student (used to read pilot results per group)
  add column musician_type   text check (musician_type in ('beginner', 'extracurricular', 'major')),
  add column suspended       boolean not null default false;

-- Everyone edits their own profile details, never their role or suspension.
grant update (display_name, instrument_ids, background, sample_critique, musician_type)
  on public.profiles to authenticated;

create function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and not suspended);
$$;

-- ---------------------------------------------------------------------------
-- Admin action log (PRD NFR-5: every admin action is logged)
-- ---------------------------------------------------------------------------

create table public.admin_log (
  id         bigint generated always as identity primary key,
  admin_id   uuid references public.profiles (id) on delete set null,
  action     text not null,
  target     text,
  detail     jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_log enable row level security;
create policy "Admins read the log" on public.admin_log
  for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.admin_log from anon, authenticated;

create function public.log_admin(p_action text, p_target text, p_detail jsonb default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_log (admin_id, action, target, detail)
  values ((select auth.uid()), p_action, p_target, p_detail);
$$;
revoke execute on function public.log_admin(text, text, jsonb) from public, anon, authenticated;

-- Credit grants are made directly on the ledger by admins; log them too.
create function public.log_credit_grant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reason in ('grant', 'revoke') then
    perform public.log_admin('credits.' || new.reason, new.user_id::text,
      jsonb_build_object('delta', new.delta, 'note', new.note));
  end if;
  return new;
end;
$$;

create trigger credit_ledger_log after insert on public.credit_ledger
  for each row execute function public.log_credit_grant();

-- ---------------------------------------------------------------------------
-- Submissions: goal, special request, kind, anonymity
-- ---------------------------------------------------------------------------

alter table public.submissions rename column question to special_request;
update public.submissions set special_request = '(no request given)'
  where special_request is null or trim(special_request) = '';
alter table public.submissions
  alter column special_request set not null,
  add constraint submissions_special_request_required check (char_length(trim(special_request)) >= 1),
  add column goal text not null default 'general'
    check (goal in ('audition', 'festival', 'competition', 'general')),
  -- 'plan': a learner-plan critique (uses a credit); 'trial': free, sent to 2-3 teachers
  add column kind text not null default 'plan' check (kind in ('plan', 'trial')),
  -- PRD: privacy by default
  add column is_anonymous boolean not null default true,
  alter column target_schools drop not null,
  alter column audition_date drop not null,
  drop constraint submissions_target_schools_check,
  add constraint submissions_target_schools_check check (char_length(target_schools) <= 300);

-- ---------------------------------------------------------------------------
-- Critique requests: several per submission (trials), student code
-- ---------------------------------------------------------------------------

alter table public.critique_requests
  drop constraint critique_requests_submission_id_key,
  add constraint critique_requests_one_per_instructor unique (submission_id, instructor_id),
  add column student_code text;

create function public.new_student_code()
returns text
language sql
volatile
as $$ select 'S-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)) $$;

update public.critique_requests set student_code = public.new_student_code() where student_code is null;
alter table public.critique_requests
  alter column student_code set not null,
  alter column student_code set default public.new_student_code();

create index on public.critique_requests (submission_id);

-- Can this user be sent a request for this instrument?
create function public.instructor_teaches(p_instructor_id uuid, p_instrument_id smallint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = p_instructor_id and role = 'instructor' and not suspended
      and p_instrument_id = any (instrument_ids)
  );
$$;

-- ---------------------------------------------------------------------------
-- Submitting (replaces the earlier version)
-- ---------------------------------------------------------------------------

drop function public.submit_critique_request(
  smallint, bigint, bigint, text, text, date, text[], text, text, text, numeric, uuid);

create function public.submit_critique_request(
  p_kind             text,       -- 'plan' or 'trial'
  p_instrument_id    smallint,
  p_piece_id         bigint,
  p_movement_id      bigint,
  p_piece_text       text,
  p_goal             text,
  p_special_request  text,
  p_target_schools   text,
  p_audition_date    date,
  p_focus_tags       text[],
  p_video_path       text,
  p_score_path       text,
  p_duration_seconds numeric,
  p_is_anonymous     boolean,
  p_instructor_ids   uuid[]      -- plan: none ("any available") or one; trial: 2 or 3
)
returns uuid                     -- the submission id
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_ids        uuid[] := coalesce(p_instructor_ids, '{}');
  v_count      integer := cardinality(coalesce(p_instructor_ids, '{}'));
  v_submission uuid;
  v_first      uuid;
  v_id         uuid;
  v_request    uuid;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and role = 'student' and not suspended) then
    raise exception 'Only active student accounts can request critiques' using errcode = '42501';
  end if;
  if p_kind not in ('plan', 'trial') then
    raise exception 'Unknown request type' using errcode = '22023';
  end if;

  -- The files must have been uploaded by this student (storage records the uploader).
  if not exists (select 1 from storage.objects
                 where bucket_id = 'performances' and name = p_video_path and owner_id = v_user::text)
     or (p_score_path is not null and not exists (
           select 1 from storage.objects
           where bucket_id = 'scores' and name = p_score_path and owner_id = v_user::text))
  then
    raise exception 'Upload not found. Please upload the files again.' using errcode = 'P0002';
  end if;

  if p_duration_seconds is null or p_duration_seconds <= 0 or p_duration_seconds > 900 then
    raise exception 'Videos can be at most 15 minutes long' using errcode = '22023';
  end if;

  if (select count(distinct x) from unnest(v_ids) x) <> v_count then
    raise exception 'Choose each teacher only once' using errcode = '22023';
  end if;
  if p_kind = 'plan' and v_count > 1 then
    raise exception 'A critique request goes to one teacher' using errcode = '22023';
  end if;
  if p_kind = 'trial' and v_count not between 2 and 3 then
    raise exception 'A trial goes to two or three teachers' using errcode = '22023';
  end if;
  foreach v_id in array v_ids loop
    if not public.instructor_teaches(v_id, p_instrument_id) then
      raise exception 'One of the chosen teachers does not teach this instrument' using errcode = '22023';
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext('credits:' || v_user::text));

  if p_kind = 'trial' then
    -- One free trial per student (unless every teacher on it was withdrawn).
    if exists (
      select 1 from public.submissions s
      join public.critique_requests r on r.submission_id = s.id
      where s.student_id = v_user and s.kind = 'trial' and r.status <> 'cancelled'
    ) then
      raise exception 'You have already used your free trial' using errcode = 'P0001';
    end if;
  elsif (select coalesce(sum(delta), 0) from public.credit_ledger where user_id = v_user) < 1 then
    raise exception 'You have no critique credits left. Please contact the VirtuosoConnect team.'
      using errcode = 'P0001';
  end if;

  insert into public.submissions (
    student_id, instrument_id, piece_id, movement_id, piece_text, goal, special_request,
    target_schools, audition_date, focus_tags, video_path, score_path, duration_seconds,
    kind, is_anonymous
  ) values (
    v_user, p_instrument_id, p_piece_id, p_movement_id, nullif(trim(p_piece_text), ''), p_goal,
    trim(p_special_request), nullif(trim(p_target_schools), ''), p_audition_date,
    p_focus_tags::public.focus_tag[], p_video_path, p_score_path, p_duration_seconds,
    p_kind, coalesce(p_is_anonymous, true)
  )
  returning id into v_submission;

  if v_count = 0 then
    insert into public.critique_requests (submission_id, status)
    values (v_submission, 'unassigned')
    returning id into v_first;
  else
    foreach v_id in array v_ids loop
      insert into public.critique_requests (submission_id, instructor_id, status, assigned_at, due_at)
      values (v_submission, v_id, 'assigned', now(),
              public.add_business_days(now(), public.sla_business_days()))
      returning id into v_request;
      v_first := coalesce(v_first, v_request);
    end loop;
  end if;

  if p_kind = 'plan' then
    insert into public.credit_ledger (user_id, delta, reason, request_id)
    values (v_user, -1, 'consume', v_first);
  end if;

  return v_submission;
end;
$$;

-- Withdrawing: the credit comes back only for a learner-plan request.
create or replace function public.withdraw_critique_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_status public.request_status;
  v_kind   text;
begin
  select r.status, s.kind into v_status, v_kind
  from public.critique_requests r
  join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and s.student_id = v_user
  for update of r;

  if v_status is null then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if v_status not in ('unassigned', 'assigned') then
    raise exception 'The teacher has already started this critique, so it can no longer be withdrawn'
      using errcode = 'P0001';
  end if;

  update public.critique_requests set status = 'cancelled' where id = p_request_id;
  if v_kind = 'plan' then
    insert into public.credit_ledger (user_id, delta, reason, request_id)
    values (v_user, 1, 'restore', p_request_id);
  end if;
end;
$$;

-- Assigning checks the instrument and is logged.
create or replace function public.assign_critique_request(p_request_id uuid, p_instructor_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instrument smallint;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select s.instrument_id into v_instrument
  from public.critique_requests r join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id;
  if not public.instructor_teaches(p_instructor_id, v_instrument) then
    raise exception 'That teacher does not teach this instrument (set it on their profile)' using errcode = '22023';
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
  perform public.log_admin('request.assign', p_request_id::text, jsonb_build_object('instructor', p_instructor_id));
end;
$$;

create or replace function public.set_user_role(p_user_id uuid, p_role public.user_role)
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
  perform public.log_admin('user.role', p_user_id::text, jsonb_build_object('role', p_role));
end;
$$;

create function public.set_user_suspended(p_user_id uuid, p_suspended boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.profiles set suspended = p_suspended where id = p_user_id;
  perform public.log_admin(case when p_suspended then 'user.suspend' else 'user.unsuspend' end, p_user_id::text);
end;
$$;

-- Suspended instructors can no longer work in the Studio.
create or replace function public.open_critique(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if not public.is_active_user() or not exists (
    select 1 from public.critique_requests
    where id = p_request_id and instructor_id = v_user
      and status in ('assigned', 'in_progress', 'delivered', 'rated')
  ) then
    raise exception 'This request is not assigned to you' using errcode = '42501';
  end if;

  select id into v_id from public.critiques where request_id = p_request_id;
  if v_id is null then
    insert into public.critiques (request_id, instructor_id)
    values (p_request_id, v_user)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Anonymity (PRD: the teacher sees only a student code, instrument, piece,
-- goal and request). Teachers no longer read students' rows at all: they get
-- instructor_requests(), which never returns a student id and includes the
-- name only when the student chose to send with their name. Uploaded files
-- are named at random (not by student id) and owned by their uploader.
-- ---------------------------------------------------------------------------

drop policy "Instructors see their students" on public.profiles;

drop policy "Read own, assigned or all (admin) submissions" on public.submissions;
create policy "Read own or all (admin) submissions" on public.submissions
  for select to authenticated
  using (student_id = (select auth.uid()) or (select public.is_admin()));

create function public.instructor_requests()
returns table (
  request_id uuid, status public.request_status, assigned_at timestamptz, due_at timestamptz,
  created_at timestamptz, student_code text, student_name text, is_anonymous boolean, kind text,
  instrument text, composer text, piece_title text, movement_number smallint, movement_title text,
  piece_text text, goal text, special_request text, focus_tags text[], target_schools text,
  audition_date date, duration_seconds numeric, video_path text, score_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.assigned_at, r.due_at, r.created_at, r.student_code,
         case when s.is_anonymous then null else p.display_name end,
         s.is_anonymous, s.kind, i.name, c.name, pc.title, m.number, m.title, s.piece_text,
         s.goal, s.special_request, s.focus_tags::text[], s.target_schools, s.audition_date,
         s.duration_seconds, s.video_path, s.score_path
  from public.critique_requests r
  join public.submissions s on s.id = r.submission_id
  join public.profiles p on p.id = s.student_id
  join public.instruments i on i.id = s.instrument_id
  left join public.pieces pc on pc.id = s.piece_id
  left join public.composers c on c.id = pc.composer_id
  left join public.movements m on m.id = s.movement_id
  where r.instructor_id = (select auth.uid()) and r.status <> 'cancelled'
  order by r.due_at nulls last;
$$;
revoke execute on function public.instructor_requests() from public, anon;
grant execute on function public.instructor_requests() to authenticated;

-- The assigned teacher (and admins) may still open a submission's video and
-- score: checked by a helper that can see submissions, unlike the teacher.
create function public.can_read_submission_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.submissions s
    where p_name in (s.video_path, s.score_path)
      and (public.is_assigned_instructor(s.id) or public.is_admin())
  );
$$;

drop policy "Assigned instructor reads submission files" on storage.objects;
create policy "Assigned instructor reads submission files" on storage.objects
  for select to authenticated
  using (bucket_id in ('performances', 'scores') and public.can_read_submission_file(name));

-- Students' own files: by uploader, wherever they are stored.
drop policy "Students upload to own folder" on storage.objects;
create policy "Students upload performances and scores" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('performances', 'scores')
    and owner_id = (select auth.uid())::text
    and exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'student' and not suspended)
  );

drop policy "Students read own files" on storage.objects;
create policy "Students read own files" on storage.objects
  for select to authenticated
  using (bucket_id in ('performances', 'scores') and owner_id = (select auth.uid())::text);

drop policy "Students delete own unused files" on storage.objects;
create policy "Students delete own unused files" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('performances', 'scores')
    and owner_id = (select auth.uid())::text
    and not exists (
      select 1 from public.submissions s
      join public.critique_requests r on r.submission_id = s.id
      where name in (s.video_path, s.score_path) and r.status <> 'cancelled'
    )
  );

-- Teacher profiles are a public directory (the library links to them and
-- anyone can preview it). Student profiles stay private.
create policy "Anyone sees teacher profiles" on public.profiles
  for select to anon using (role = 'instructor');

-- ---------------------------------------------------------------------------
-- Ratings
-- ---------------------------------------------------------------------------

create function public.rate_critique(p_request_id uuid, p_rating smallint, p_comment text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Choose 1 to 5 stars' using errcode = '22023';
  end if;
  update public.critiques c
  set rating = p_rating, rating_comment = nullif(trim(p_comment), ''), rated_at = now()
  from public.critique_requests r, public.submissions s
  where c.request_id = p_request_id and r.id = c.request_id and s.id = r.submission_id
    and s.student_id = (select auth.uid()) and c.status = 'delivered' and c.rating is null;
  if not found then
    raise exception 'This critique cannot be rated (already rated, or not delivered yet)' using errcode = 'P0001';
  end if;
  update public.critique_requests set status = 'rated' where id = p_request_id;
end;
$$;

-- Average rating per teacher, for profiles (individual critiques stay private).
create function public.instructor_ratings()
returns table (instructor_id uuid, average numeric, ratings integer, delivered integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.instructor_id, round(avg(c.rating), 1), count(c.rating)::integer, count(*)::integer
  from public.critiques c
  where c.status = 'delivered'
  group by c.instructor_id;
$$;

-- ---------------------------------------------------------------------------
-- Matches: "continue with this teacher"
-- ---------------------------------------------------------------------------

create table public.matches (
  id            bigint generated always as identity primary key,
  student_id    uuid not null references public.profiles (id) on delete cascade,
  instructor_id uuid not null references public.profiles (id) on delete cascade,
  request_id    uuid references public.critique_requests (id) on delete set null,
  created_at    timestamptz not null default now(),
  unique (student_id, instructor_id)
);

alter table public.matches enable row level security;
create policy "Read own matches" on public.matches
  for select to authenticated
  using (student_id = (select auth.uid()) or instructor_id = (select auth.uid()) or (select public.is_admin()));
revoke insert, update, delete on public.matches from anon, authenticated;

-- The student chooses to continue after a delivered critique. Their name and
-- email are then shared with that teacher (the page says so before they confirm).
create function public.continue_with_teacher(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_instructor uuid;
begin
  select r.instructor_id into v_instructor
  from public.critique_requests r join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and s.student_id = (select auth.uid()) and r.status in ('delivered', 'rated');
  if v_instructor is null then
    raise exception 'You can continue with a teacher once their critique is delivered' using errcode = 'P0001';
  end if;
  insert into public.matches (student_id, instructor_id, request_id)
  values ((select auth.uid()), v_instructor, p_request_id)
  on conflict (student_id, instructor_id) do nothing;
end;
$$;

-- Matches with the other person's name and email (an instructor sees the
-- students who chose them; an admin sees all).
create function public.list_matches()
returns table (id bigint, created_at timestamptz, student_name text, student_email text,
               instructor_name text, instructor_email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.created_at, sp.display_name, su.email::text, ip.display_name, iu.email::text
  from public.matches m
  join public.profiles sp on sp.id = m.student_id join auth.users su on su.id = m.student_id
  join public.profiles ip on ip.id = m.instructor_id join auth.users iu on iu.id = m.instructor_id
  where m.student_id = (select auth.uid()) or m.instructor_id = (select auth.uid()) or public.is_admin()
  order by m.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- Video library
-- ---------------------------------------------------------------------------

create type public.library_status as enum ('pending', 'published', 'rejected', 'hidden');

create table public.library_videos (
  id               uuid primary key default gen_random_uuid(),
  instructor_id    uuid not null references public.profiles (id) on delete cascade,
  instrument_id    smallint not null references public.instruments (id),
  piece_id         bigint references public.pieces (id),
  movement_id      bigint,
  piece_text       text check (char_length(piece_text) <= 300),
  title            text not null check (char_length(trim(title)) between 1 and 200),
  -- How the teacher shapes the piece: the point of the library (PRD §5.4)
  explanation      text not null check (char_length(trim(explanation)) between 1 and 5000),
  video_path       text not null unique,
  duration_seconds numeric(7, 2) not null check (duration_seconds > 0 and duration_seconds <= 3600),
  rights_confirmed boolean not null check (rights_confirmed),
  status           public.library_status not null default 'pending',
  -- hidden by an admin (review or report): the teacher cannot show it again
  hidden_by_admin  boolean not null default false,
  review_note      text check (char_length(review_note) <= 1000),
  created_at       timestamptz not null default now(),
  reviewed_at      timestamptz,
  foreign key (movement_id, piece_id) references public.movements (id, piece_id),
  check (piece_id is not null or nullif(trim(piece_text), '') is not null)
);

create index on public.library_videos (status, instrument_id);
create index on public.library_videos (instructor_id);

create table public.library_chapters (
  id       bigint generated always as identity primary key,
  video_id uuid not null references public.library_videos (id) on delete cascade,
  in_ms    integer not null check (in_ms >= 0),
  out_ms   integer not null,
  title    text not null check (char_length(trim(title)) between 1 and 120),
  note     text not null default '' check (char_length(note) <= 1000),
  check (out_ms >= in_ms)
);

create index on public.library_chapters (video_id, in_ms);

alter table public.library_videos enable row level security;
alter table public.library_chapters enable row level security;

-- Anyone can browse what is published (PRD: "anyone can preview the library");
-- teachers see their own uploads; admins see everything.
create policy "Read published, own or all (admin) library videos" on public.library_videos
  for select to anon, authenticated
  using (status = 'published' or instructor_id = (select auth.uid()) or (select public.is_admin()));

create policy "Read chapters of visible videos" on public.library_chapters
  for select to anon, authenticated
  using (exists (select 1 from public.library_videos v where v.id = video_id));

revoke insert, update, delete on public.library_videos, public.library_chapters from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('library', 'library', false, 2147483648, array['video/mp4', 'video/quicktime']);

create policy "Instructors upload library videos to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'library'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'instructor' and not suspended)
  );

-- Signed-in users can play published videos; teachers their own; admins all.
create policy "Read library video files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'library'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select public.is_admin())
      or exists (select 1 from public.library_videos v where v.video_path = name and v.status = 'published')
    )
  );

-- p_chapters: JSON array of {in_ms, out_ms, title, note}
create function public.submit_library_video(
  p_instrument_id    smallint,
  p_piece_id         bigint,
  p_movement_id      bigint,
  p_piece_text       text,
  p_title            text,
  p_explanation      text,
  p_video_path       text,
  p_duration_seconds numeric,
  p_rights_confirmed boolean,
  p_chapters         jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_id   uuid;
begin
  if not exists (select 1 from public.profiles where id = v_user and role = 'instructor' and not suspended) then
    raise exception 'Only teachers can add library videos' using errcode = '42501';
  end if;
  if p_rights_confirmed is not true then
    raise exception 'Please confirm you have the right to share this recording' using errcode = '22023';
  end if;
  if split_part(p_video_path, '/', 1) <> v_user::text
     or not exists (select 1 from storage.objects where bucket_id = 'library' and name = p_video_path) then
    raise exception 'Upload not found. Please upload the video again.' using errcode = 'P0002';
  end if;
  if jsonb_array_length(coalesce(p_chapters, '[]')) > 50 then
    raise exception 'At most 50 chapters' using errcode = '22023';
  end if;

  insert into public.library_videos (
    instructor_id, instrument_id, piece_id, movement_id, piece_text, title, explanation,
    video_path, duration_seconds, rights_confirmed
  ) values (
    v_user, p_instrument_id, p_piece_id, p_movement_id, nullif(trim(p_piece_text), ''), trim(p_title),
    trim(p_explanation), p_video_path, p_duration_seconds, true
  )
  returning id into v_id;

  insert into public.library_chapters (video_id, in_ms, out_ms, title, note)
  select v_id, (c ->> 'in_ms')::integer, (c ->> 'out_ms')::integer, trim(c ->> 'title'), coalesce(c ->> 'note', '')
  from jsonb_array_elements(coalesce(p_chapters, '[]')) c
  where (c ->> 'in_ms')::integer <= p_duration_seconds * 1000;

  return v_id;
end;
$$;

-- Admin: approve or reject a pending video, or hide/republish a published one.
create function public.review_library_video(p_id uuid, p_status public.library_status, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  if p_status = 'pending' then
    raise exception 'Choose published, rejected or hidden' using errcode = '22023';
  end if;
  if p_status = 'rejected' and nullif(trim(p_note), '') is null then
    raise exception 'Give the teacher a reason for rejecting' using errcode = '22023';
  end if;
  update public.library_videos
  set status = p_status, review_note = nullif(trim(p_note), ''), reviewed_at = now(),
      hidden_by_admin = (p_status = 'hidden')
  where id = p_id;
  perform public.log_admin('library.' || p_status, p_id::text, jsonb_build_object('note', p_note));
end;
$$;

-- A teacher hides or re-shows their own published video.
create function public.set_library_video_hidden(p_id uuid, p_hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.library_videos
  set status = case when p_hidden then 'hidden' else 'published' end::public.library_status
  where id = p_id and instructor_id = (select auth.uid())
    and status in ('published', 'hidden') and not hidden_by_admin;
  if not found then
    raise exception 'Only your own published videos can be hidden or shown' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------

create type public.report_target as enum ('critique', 'library_video', 'instructor', 'student');

create table public.reports (
  id          bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  -- critique / student: the request id; library_video: the video id; instructor: the profile id
  target_type public.report_target not null,
  target_id   text not null check (char_length(target_id) <= 64),
  reason      text not null check (char_length(trim(reason)) between 1 and 2000),
  status      text not null default 'open' check (status in ('open', 'resolved')),
  outcome     text check (outcome in ('no_action', 'warning', 'content_removed', 'account_suspended')),
  escalated   boolean not null default false,
  admin_note  text check (char_length(admin_note) <= 2000),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

create index on public.reports (status, created_at);

alter table public.reports enable row level security;
create policy "Read own or all (admin) reports" on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()) or (select public.is_admin()));
create policy "Anyone signed in reports" on public.reports
  for insert to authenticated with check (reporter_id = (select auth.uid()) and status = 'open'
    and outcome is null and not escalated and admin_note is null and resolved_at is null);
revoke update, delete on public.reports from anon, authenticated;

-- Admin records the outcome; removal and suspension take effect here.
create function public.resolve_report(p_id bigint, p_outcome text, p_escalated boolean, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.reports;
  v_user   uuid;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  select * into v_report from public.reports where id = p_id for update;
  if v_report.id is null then
    raise exception 'Report not found' using errcode = 'P0002';
  end if;

  if p_outcome = 'content_removed' and v_report.target_type = 'library_video' then
    update public.library_videos
    set status = 'hidden', hidden_by_admin = true, reviewed_at = now(), review_note = 'Removed after report #' || p_id
    where id::text = v_report.target_id;
  elsif p_outcome = 'account_suspended' then
    v_user := case v_report.target_type
      when 'instructor' then v_report.target_id::uuid
      when 'student' then (select s.student_id from public.critique_requests r
                           join public.submissions s on s.id = r.submission_id
                           where r.id::text = v_report.target_id)
      when 'critique' then (select r.instructor_id from public.critique_requests r
                            where r.id::text = v_report.target_id)
      when 'library_video' then (select v.instructor_id from public.library_videos v
                                 where v.id::text = v_report.target_id)
    end;
    update public.profiles set suspended = true where id = v_user;
  end if;

  update public.reports
  set status = 'resolved', outcome = p_outcome, escalated = coalesce(p_escalated, false),
      admin_note = nullif(trim(p_note), ''), resolved_at = now()
  where id = p_id;
  perform public.log_admin('report.resolve', p_id::text,
    jsonb_build_object('outcome', p_outcome, 'escalated', p_escalated, 'suspended', v_user));
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions for the new functions
-- ---------------------------------------------------------------------------

revoke execute on function
  public.submit_critique_request(text, smallint, bigint, bigint, text, text, text, text, date, text[], text, text, numeric, boolean, uuid[]),
  public.set_user_suspended(uuid, boolean),
  public.rate_critique(uuid, smallint, text),
  public.instructor_ratings(),
  public.continue_with_teacher(uuid),
  public.list_matches(),
  public.submit_library_video(smallint, bigint, bigint, text, text, text, text, numeric, boolean, jsonb),
  public.review_library_video(uuid, public.library_status, text),
  public.set_library_video_hidden(uuid, boolean),
  public.resolve_report(bigint, text, boolean, text)
from public, anon;
grant execute on function
  public.submit_critique_request(text, smallint, bigint, bigint, text, text, text, text, date, text[], text, text, numeric, boolean, uuid[]),
  public.set_user_suspended(uuid, boolean),
  public.rate_critique(uuid, smallint, text),
  public.instructor_ratings(),
  public.continue_with_teacher(uuid),
  public.list_matches(),
  public.submit_library_video(smallint, bigint, bigint, text, text, text, text, numeric, boolean, jsonb),
  public.review_library_video(uuid, public.library_status, text),
  public.set_library_video_hidden(uuid, boolean),
  public.resolve_report(bigint, text, boolean, text)
to authenticated;

-- Average ratings appear on public teacher profiles.
grant execute on function public.instructor_ratings() to anon;

-- The admin's list of people now includes instruments and suspension.
drop function public.admin_list_users();
create function public.admin_list_users()
returns table (id uuid, email text, display_name text, role public.user_role, credits integer,
               created_at timestamptz, instrument_ids smallint[], suspended boolean, musician_type text)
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
           p.created_at, p.instrument_ids, p.suspended, p.musician_type
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.created_at desc;
end;
$$;
revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
