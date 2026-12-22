-- Tokens and "keep learning with one teacher" (Dec 22).
--
--   * No free trial any more: every request is a paid critique (1 token).
--     Earlier trial submissions stay as they are.
--   * After a delivered critique the student says whether they want to keep
--     learning with that teacher:
--       keep   -> costs continue_cost() tokens and records a match
--       switch -> recorded; trying another teacher is a new critique, so it
--                 costs a token again

-- ---------------------------------------------------------------------------
-- No new free trials
-- ---------------------------------------------------------------------------

create function public.refuse_new_trials()
returns trigger
language plpgsql
as $$
begin
  if new.kind = 'trial' then
    raise exception 'Free trials are no longer offered. A critique uses 1 token.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger submissions_no_new_trials before insert on public.submissions
  for each row execute function public.refuse_new_trials();

-- ---------------------------------------------------------------------------
-- Token ledger: a reason for keeping a teacher
-- ---------------------------------------------------------------------------

alter table public.credit_ledger drop constraint credit_ledger_reason_check;
alter table public.credit_ledger
  add constraint credit_ledger_reason_check
  check (reason in ('grant', 'revoke', 'consume', 'restore', 'continue'));

-- Tokens it costs to keep learning with a teacher after trying them.
-- Keep in step with KEEP_LEARNING_TOKENS in src/lib/critiques.ts.
create function public.continue_cost()
returns integer
language sql
immutable
as $$ select 3 $$;

-- ---------------------------------------------------------------------------
-- The student's choice after trying a teacher
-- ---------------------------------------------------------------------------

alter table public.critique_requests
  add column student_choice text check (student_choice in ('keep', 'switch')),
  add column chosen_at timestamptz;

-- "Keep learning with this teacher": pays continue_cost() tokens, records the
-- match (the teacher then sees the student's name and email) and the choice.
create or replace function public.continue_with_teacher(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_instructor uuid;
  v_cost       integer := public.continue_cost();
begin
  select r.instructor_id into v_instructor
  from public.critique_requests r join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and s.student_id = v_user and r.status in ('delivered', 'rated')
  for update of r;
  if v_instructor is null then
    raise exception 'You can choose to keep a teacher once their critique is delivered' using errcode = 'P0001';
  end if;

  -- Already learning with this teacher: nothing more to pay.
  if exists (select 1 from public.matches where student_id = v_user and instructor_id = v_instructor) then
    update public.critique_requests set student_choice = 'keep', chosen_at = now()
    where id = p_request_id and student_choice is distinct from 'keep';
    return;
  end if;

  perform pg_advisory_xact_lock(hashtext('credits:' || v_user::text));
  if (select coalesce(sum(delta), 0) from public.credit_ledger where user_id = v_user) < v_cost then
    raise exception 'Keeping a teacher uses % tokens. Please ask the VirtuosoConnect team for more tokens.', v_cost
      using errcode = 'P0001';
  end if;

  insert into public.matches (student_id, instructor_id, request_id)
  values (v_user, v_instructor, p_request_id);
  insert into public.credit_ledger (user_id, delta, reason, request_id)
  values (v_user, -v_cost, 'continue', p_request_id);
  update public.critique_requests set student_choice = 'keep', chosen_at = now() where id = p_request_id;
end;
$$;

-- "Not for me": records the choice. Nothing is charged here; a critique from
-- another teacher is a new request and uses a token.
create function public.decline_teacher(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.critique_requests r set student_choice = 'switch', chosen_at = now()
  from public.submissions s
  where r.id = p_request_id and s.id = r.submission_id and s.student_id = (select auth.uid())
    and r.status in ('delivered', 'rated') and r.student_choice is null;
  if not found then
    raise exception 'This choice cannot be made (already chosen, or the critique is not delivered yet)'
      using errcode = 'P0001';
  end if;
end;
$$;

revoke execute on function public.decline_teacher(uuid), public.refuse_new_trials() from public, anon;
grant execute on function public.decline_teacher(uuid) to authenticated;
