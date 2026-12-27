-- Teachers set their own prices, by recording length (Dec 27 interviews).
--
--   * Three lengths: up to 5, 10 and 15 minutes. Each teacher sets what the
--     student pays for each, within fixed ranges (enforced here and in the form).
--   * 1 token = 100 won, so a 29,000-won critique uses 290 tokens.
--   * The price is chosen from the recording's length and saved on the request,
--     so later price changes don't change what was paid.
--   * Keeping a teacher costs keep_learning_critiques() times that teacher's
--     price for the same length (it was a fixed 3 tokens).
--   * VirtuosoConnect's 30% fee is applied in the app (src/lib/pricing.ts),
--     not stored here.

create table public.teacher_prices (
  instructor_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  price_5       integer not null,
  price_10      integer not null,
  price_15      integer not null,
  updated_at    timestamptz not null default now(),
  -- Keep in step with PRICE_TIERS in src/lib/pricing.ts.
  constraint price_5_range  check (price_5  between 12000 and 26000 and price_5  % 100 = 0),
  constraint price_10_range check (price_10 between 20000 and 43000 and price_10 % 100 = 0),
  constraint price_15_range check (price_15 between 28000 and 60000 and price_15 % 100 = 0)
);

alter table public.teacher_prices enable row level security;

create policy "Signed-in users read prices" on public.teacher_prices
  for select to authenticated using (true);
create policy "Teachers set their own prices" on public.teacher_prices
  for insert to authenticated
  with check (instructor_id = (select auth.uid()) and (select public.is_instructor()));
create policy "Teachers change their own prices" on public.teacher_prices
  for update to authenticated
  using (instructor_id = (select auth.uid()) and (select public.is_instructor()))
  with check (instructor_id = (select auth.uid()));

revoke all on public.teacher_prices from anon;
revoke delete, truncate on public.teacher_prices from authenticated;
grant select, insert, update (price_5, price_10, price_15, updated_at) on public.teacher_prices to authenticated;

-- The price length for a recording: up to 5, 10 or 15 minutes.
create function public.price_length(p_seconds numeric)
returns smallint
language sql
immutable
as $$
  select case when p_seconds <= 300 then 5 when p_seconds <= 600 then 10 else 15 end::smallint;
$$;

-- What a student pays this teacher for a recording of this length (won), or
-- null when the teacher hasn't set prices yet.
create function public.teacher_price(p_instructor_id uuid, p_seconds numeric)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case public.price_length(p_seconds) when 5 then price_5 when 10 then price_10 else price_15 end
  from public.teacher_prices where instructor_id = p_instructor_id;
$$;

create function public.won_per_token()
returns integer
language sql
immutable
as $$ select 100 $$;

-- Keep in step with KEEP_LEARNING_CRITIQUES in src/lib/pricing.ts.
create function public.keep_learning_critiques()
returns integer
language sql
immutable
as $$ select 3 $$;

-- What each request cost (saved when it is sent).
alter table public.critique_requests
  add column length_minutes smallint check (length_minutes in (5, 10, 15)),
  add column price_won integer check (price_won > 0);

-- ---------------------------------------------------------------------------
-- Sending a request: one teacher, priced by the recording's length
-- ---------------------------------------------------------------------------

create or replace function public.submit_critique_request(
  p_kind             text,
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
  p_instructor_ids   uuid[]      -- exactly one teacher
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_teacher    uuid;
  v_price      integer;
  v_tokens     integer;
  v_submission uuid;
  v_request    uuid;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and role = 'student' and not suspended) then
    raise exception 'Only active student accounts can request critiques' using errcode = '42501';
  end if;
  if p_kind <> 'plan' then
    raise exception 'Free trials are no longer offered' using errcode = 'P0001';
  end if;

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

  if cardinality(coalesce(p_instructor_ids, '{}')) <> 1 then
    raise exception 'Choose one teacher' using errcode = '22023';
  end if;
  v_teacher := p_instructor_ids[1];
  if not public.instructor_teaches(v_teacher, p_instrument_id) then
    raise exception 'This teacher does not teach this instrument' using errcode = '22023';
  end if;

  v_price := public.teacher_price(v_teacher, p_duration_seconds);
  if v_price is null then
    raise exception 'This teacher has not set their prices yet' using errcode = 'P0001';
  end if;
  v_tokens := v_price / public.won_per_token();

  perform pg_advisory_xact_lock(hashtext('credits:' || v_user::text));
  if (select coalesce(sum(delta), 0) from public.credit_ledger where user_id = v_user) < v_tokens then
    raise exception 'This critique uses % tokens. Please ask the VirtuosoConnect team for more tokens.', v_tokens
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
    'plan', coalesce(p_is_anonymous, true)
  )
  returning id into v_submission;

  insert into public.critique_requests (submission_id, instructor_id, status, assigned_at, due_at, length_minutes, price_won)
  values (v_submission, v_teacher, 'assigned', now(),
          public.add_business_days(now(), public.sla_business_days()),
          public.price_length(p_duration_seconds), v_price)
  returning id into v_request;

  insert into public.credit_ledger (user_id, delta, reason, request_id)
  values (v_user, -v_tokens, 'consume', v_request);

  return v_submission;
end;
$$;

-- Withdrawing gives back exactly the tokens the request used.
create or replace function public.withdraw_critique_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid := auth.uid();
  v_status public.request_status;
  v_used   integer;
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
    raise exception 'The teacher has already started this critique, so it can no longer be withdrawn'
      using errcode = 'P0001';
  end if;

  update public.critique_requests set status = 'cancelled' where id = p_request_id;
  select -coalesce(sum(delta), 0) into v_used
  from public.credit_ledger where request_id = p_request_id and reason in ('consume', 'restore');
  if v_used > 0 then
    insert into public.credit_ledger (user_id, delta, reason, request_id)
    values (v_user, v_used, 'restore', p_request_id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Keeping a teacher: keep_learning_critiques() x their price for this length
-- ---------------------------------------------------------------------------

-- Tokens it costs to keep learning with the teacher of this request (null if
-- the teacher has no prices). Readable by the student who owns the request.
create function public.keep_learning_tokens(p_request_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select public.keep_learning_critiques()
         * public.teacher_price(r.instructor_id, s.duration_seconds) / public.won_per_token()
  from public.critique_requests r join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and (s.student_id = (select auth.uid()) or (select public.is_admin()));
$$;

create or replace function public.continue_with_teacher(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_instructor uuid;
  v_cost       integer;
begin
  select r.instructor_id into v_instructor
  from public.critique_requests r join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and s.student_id = v_user and r.status in ('delivered', 'rated')
  for update of r;
  if v_instructor is null then
    raise exception 'You can choose to keep a teacher once their critique is delivered' using errcode = 'P0001';
  end if;

  if exists (select 1 from public.matches where student_id = v_user and instructor_id = v_instructor) then
    update public.critique_requests set student_choice = 'keep', chosen_at = now()
    where id = p_request_id and student_choice is distinct from 'keep';
    return;
  end if;

  v_cost := public.keep_learning_tokens(p_request_id);
  if v_cost is null then
    raise exception 'This teacher has not set their prices yet' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('credits:' || v_user::text));
  if (select coalesce(sum(delta), 0) from public.credit_ledger where user_id = v_user) < v_cost then
    raise exception 'Keeping this teacher uses % tokens. Please ask the VirtuosoConnect team for more tokens.', v_cost
      using errcode = 'P0001';
  end if;

  insert into public.matches (student_id, instructor_id, request_id)
  values (v_user, v_instructor, p_request_id);
  insert into public.credit_ledger (user_id, delta, reason, request_id)
  values (v_user, -v_cost, 'continue', p_request_id);
  update public.critique_requests set student_choice = 'keep', chosen_at = now() where id = p_request_id;
end;
$$;

drop function public.continue_cost();

revoke execute on function public.keep_learning_tokens(uuid), public.teacher_price(uuid, numeric) from public, anon;
grant execute on function public.keep_learning_tokens(uuid), public.teacher_price(uuid, numeric) to authenticated;
