-- Missed deadlines and email bookkeeping.
--
-- When a teacher misses the 5-business-day deadline, the request is cancelled,
-- the student's tokens come back, and the student can send the same recording
-- to another teacher (a new request, charged at that teacher's price).
-- The scheduled jobs (src/lib/jobs.ts) run process_missed_deadlines() with the
-- server's secret key and send the emails; the columns below record what has
-- been sent so nothing is sent twice.

alter table public.critique_requests
  add column missed_at        timestamptz,
  add column due_soon_sent_at timestamptz,
  -- the request this one replaced after a missed deadline
  add column replaces_id      uuid references public.critique_requests (id) on delete set null;

create index on public.critique_requests (due_at) where status in ('assigned', 'in_progress');

-- Cancel overdue requests and refund them. Returns what was cancelled, for the
-- emails. Only the server (service role) can run it.
create function public.process_missed_deadlines()
returns table (missed_request uuid, missed_student uuid, missed_teacher uuid, refunded integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_used integer;
begin
  for r in
    select cr.id, s.student_id, cr.instructor_id
    from public.critique_requests cr
    join public.submissions s on s.id = cr.submission_id
    where cr.status in ('assigned', 'in_progress') and cr.due_at < now()
    for update of cr skip locked
  loop
    update public.critique_requests set status = 'cancelled', missed_at = now() where id = r.id;
    select -coalesce(sum(delta), 0) into v_used
    from public.credit_ledger cl where cl.request_id = r.id and cl.reason in ('consume', 'restore');
    if v_used > 0 then
      insert into public.credit_ledger (user_id, delta, reason, request_id, note)
      values (r.student_id, v_used, 'restore', r.id, 'Missed deadline');
    end if;
    missed_request := r.id;
    missed_student := r.student_id;
    missed_teacher := r.instructor_id;
    refunded := greatest(v_used, 0);
    return next;
  end loop;
end;
$$;
revoke execute on function public.process_missed_deadlines() from public, anon, authenticated;
grant execute on function public.process_missed_deadlines() to service_role;

-- The student sends the recording of a missed request to another teacher.
create function public.resend_to_teacher(p_request_id uuid, p_instructor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user    uuid := (select auth.uid());
  v_old     record;
  v_price   integer;
  v_tokens  integer;
  v_request uuid;
begin
  select cr.id, cr.missed_at, cr.submission_id, s.student_id, s.instrument_id, s.duration_seconds
    into v_old
  from public.critique_requests cr
  join public.submissions s on s.id = cr.submission_id
  where cr.id = p_request_id
  for update of cr;

  if v_old.id is null or v_old.student_id is distinct from v_user then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and role = 'student' and not suspended) then
    raise exception 'Only active student accounts can request critiques' using errcode = '42501';
  end if;
  if v_old.missed_at is null then
    raise exception 'Only a request whose deadline was missed can be sent to another teacher.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.critique_requests where replaces_id = p_request_id) then
    raise exception 'This recording has already been sent to another teacher.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.critique_requests where submission_id = v_old.submission_id and instructor_id = p_instructor_id) then
    raise exception 'Choose a different teacher.' using errcode = 'P0001';
  end if;
  if not public.instructor_teaches(p_instructor_id, v_old.instrument_id) then
    raise exception 'This teacher does not teach this instrument' using errcode = '22023';
  end if;

  v_price := public.teacher_price(p_instructor_id, v_old.duration_seconds);
  if v_price is null then
    raise exception 'This teacher has not set their prices yet' using errcode = 'P0001';
  end if;
  v_tokens := v_price / public.won_per_token();

  perform pg_advisory_xact_lock(hashtext('credits:' || v_user::text));
  if (select coalesce(sum(delta), 0) from public.credit_ledger where user_id = v_user) < v_tokens then
    raise exception 'This critique uses % tokens. Please ask the VirtuosoConnect team for more tokens.', v_tokens
      using errcode = 'P0001';
  end if;

  insert into public.critique_requests
    (submission_id, instructor_id, status, assigned_at, due_at, length_minutes, price_won, replaces_id)
  values (v_old.submission_id, p_instructor_id, 'assigned', now(),
          public.add_business_days(now(), public.sla_business_days()),
          public.price_length(v_old.duration_seconds), v_price, p_request_id)
  returning id into v_request;

  insert into public.credit_ledger (user_id, delta, reason, request_id)
  values (v_user, -v_tokens, 'consume', v_request);

  return v_request;
end;
$$;
revoke execute on function public.resend_to_teacher(uuid, uuid) from public, anon;
grant execute on function public.resend_to_teacher(uuid, uuid) to authenticated;
