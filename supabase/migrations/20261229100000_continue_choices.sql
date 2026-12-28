-- After a critique the student chooses how to continue:
--   chat     "Continue on VirtuosoConnect": an in-app chat with the teacher
--   outside  "Continue outside the app": the teacher's contact is shared,
--            only if the teacher accepts students outside the app
--   switch   "Try another teacher"
-- Teachers' contact details live in their own table that nobody else can
-- read; offsite_contact() reveals them only after the student chose
-- "outside" with a teacher who accepts it.

-- ---------------------------------------------------------------------------
create table public.teacher_contacts (
  instructor_id   uuid primary key references public.profiles (id) on delete cascade,
  accepts_offsite boolean not null default false,
  contact_kind    text check (contact_kind in ('kakao', 'email', 'phone')),
  contact_value   text check (char_length(trim(contact_value)) between 1 and 200),
  updated_at      timestamptz not null default now(),
  check (not accepts_offsite or (contact_kind is not null and contact_value is not null))
);
alter table public.teacher_contacts enable row level security;
create policy "Teachers read their own contact" on public.teacher_contacts
  for select to authenticated using (instructor_id = (select auth.uid()));
create policy "Teachers add their own contact" on public.teacher_contacts
  for insert to authenticated
  with check (instructor_id = (select auth.uid()) and (select public.is_instructor()));
create policy "Teachers change their own contact" on public.teacher_contacts
  for update to authenticated
  using (instructor_id = (select auth.uid()))
  with check (instructor_id = (select auth.uid()) and (select public.is_instructor()));
revoke all on public.teacher_contacts from anon;
revoke delete, truncate on public.teacher_contacts from authenticated;

-- Whether a teacher takes students outside the app (not their contact).
create function public.teacher_accepts_offsite(p_instructor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select accepts_offsite from public.teacher_contacts where instructor_id = p_instructor_id), false);
$$;
revoke execute on function public.teacher_accepts_offsite(uuid) from public, anon;
grant execute on function public.teacher_accepts_offsite(uuid) to authenticated;

-- ---------------------------------------------------------------------------
alter table public.critique_requests drop constraint critique_requests_student_choice_check;
alter table public.critique_requests add constraint critique_requests_student_choice_check
  check (student_choice in ('keep', 'switch', 'chat', 'outside'));

alter table public.matches
  add column mode text not null default 'chat' check (mode in ('chat', 'outside'));

-- The student's choice. Chat and outside can be changed later (both keep the
-- teacher); "try another teacher" only before choosing.
create function public.choose_how_to_continue(p_request_id uuid, p_choice text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user       uuid := (select auth.uid());
  v_instructor uuid;
  v_current    text;
begin
  select r.instructor_id, r.student_choice into v_instructor, v_current
  from public.critique_requests r join public.submissions s on s.id = r.submission_id
  where r.id = p_request_id and s.student_id = v_user and r.status in ('delivered', 'rated')
  for update of r;
  if v_instructor is null then
    raise exception 'You can choose once the critique is delivered.' using errcode = 'P0001';
  end if;

  if p_choice = 'switch' then
    if v_current is not null and v_current <> 'switch' then
      raise exception 'You already chose to continue with this teacher.' using errcode = 'P0001';
    end if;
  elsif p_choice in ('chat', 'outside') then
    if p_choice = 'outside' and not public.teacher_accepts_offsite(v_instructor) then
      raise exception 'This teacher only continues on VirtuosoConnect.' using errcode = 'P0001';
    end if;
    insert into public.matches (student_id, instructor_id, request_id, mode)
    values (v_user, v_instructor, p_request_id, p_choice)
    on conflict (student_id, instructor_id) do update set mode = excluded.mode;
  else
    raise exception 'Choose how to continue.' using errcode = 'P0001';
  end if;

  update public.critique_requests set student_choice = p_choice, chosen_at = now() where id = p_request_id;
end;
$$;
revoke execute on function public.choose_how_to_continue(uuid, text) from public, anon;
grant execute on function public.choose_how_to_continue(uuid, text) to authenticated;

-- The teacher's contact, for a student who chose "outside" with them while
-- the teacher still accepts it. Nobody else gets it.
create function public.offsite_contact(p_instructor_id uuid)
returns table (contact_kind text, contact_value text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.contact_kind, c.contact_value
  from public.teacher_contacts c
  join public.matches m on m.instructor_id = c.instructor_id
  where c.instructor_id = p_instructor_id and c.accepts_offsite
    and m.student_id = (select auth.uid()) and m.mode = 'outside';
$$;
revoke execute on function public.offsite_contact(uuid) from public, anon;
grant execute on function public.offsite_contact(uuid) to authenticated;

-- The old functions: "keep" is now "chat"; declining is "switch".
create or replace function public.continue_with_teacher(p_request_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select public.choose_how_to_continue(p_request_id, 'chat');
$$;

-- Matches no longer hand out email addresses, except to admins. Students and
-- teachers see names and how they continue.
drop function public.list_matches();
create function public.list_matches()
returns table (id bigint, created_at timestamptz, mode text, student_id uuid, student_name text, student_email text,
               instructor_id uuid, instructor_name text, instructor_email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.created_at, m.mode, m.student_id, sp.display_name,
         case when public.is_admin() then su.email::text end,
         m.instructor_id, ip.display_name,
         case when public.is_admin() then iu.email::text end
  from public.matches m
  join public.profiles sp on sp.id = m.student_id join auth.users su on su.id = m.student_id
  join public.profiles ip on ip.id = m.instructor_id join auth.users iu on iu.id = m.instructor_id
  where m.student_id = (select auth.uid()) or m.instructor_id = (select auth.uid()) or public.is_admin()
  order by m.created_at desc;
$$;
revoke execute on function public.list_matches() from public, anon;
grant execute on function public.list_matches() to authenticated;
