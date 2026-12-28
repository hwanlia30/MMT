-- Keeping a teacher no longer costs tokens. Past 'continue' rows stay in
-- credit_ledger as history (the reason is still allowed), but nothing new
-- charges for it.

create or replace function public.continue_with_teacher(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_instructor uuid;
begin
  select r.instructor_id into v_instructor
  from public.critique_requests r join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and s.student_id = v_user and r.status in ('delivered', 'rated')
  for update of r;
  if v_instructor is null then
    raise exception 'You can choose to keep a teacher once their critique is delivered' using errcode = 'P0001';
  end if;

  insert into public.matches (student_id, instructor_id, request_id)
  values (v_user, v_instructor, p_request_id)
  on conflict do nothing;
  update public.critique_requests set student_choice = 'keep', chosen_at = now()
  where id = p_request_id and student_choice is distinct from 'keep';
end;
$$;

drop function public.keep_learning_tokens(uuid);
drop function public.keep_learning_critiques();
