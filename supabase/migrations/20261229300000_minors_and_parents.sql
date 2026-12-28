-- Students under 18.
--   * At sign-up a student says whether they are under 18; if so they give
--     a parent or guardian's email (guardian_links).
--   * The parent creates a 'parent' account with that email. Once their
--     email is confirmed, claim_guardian_links() links them to the child.
--   * A linked parent can read the child's chats (can_see_conversation).
--   * "Continue outside the app" for an under-18 student waits for the
--     parent's approval, and the contact goes to the parent, not the child:
--     the parent sees the teacher's contact and the teacher sees the
--     parent's name and email.

alter type public.user_role add value if not exists 'parent';

alter table public.profiles add column is_minor boolean not null default false;
-- Not updatable by users: column grants on profiles cover only the listed
-- profile fields, and these change through the functions below.

-- ---------------------------------------------------------------------------
create table public.guardian_links (
  student_id     uuid primary key references public.profiles (id) on delete cascade,
  guardian_email text not null check (guardian_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(guardian_email) <= 254),
  parent_id      uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  linked_at      timestamptz
);
create index on public.guardian_links (parent_id);
create index on public.guardian_links (lower(guardian_email));
alter table public.guardian_links enable row level security;
revoke all on public.guardian_links from anon;
revoke insert, update, delete, truncate on public.guardian_links from authenticated;
create policy "Students and their parent read the link" on public.guardian_links
  for select to authenticated using ((select auth.uid()) in (student_id, parent_id) or (select public.is_admin()));

create function public.is_parent_of(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.guardian_links g where g.student_id = p_student_id and g.parent_id = (select auth.uid()));
$$;

-- Parents can read their children's profiles (name, under-18 flag).
create policy "Parents read their children's profiles" on public.profiles
  for select to authenticated using ((select public.is_parent_of(id)));

-- New accounts: students may be under 18 (with a guardian email); parents
-- sign up as 'parent'. Teachers are unchanged.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role  text := case new.raw_user_meta_data ->> 'role'
                    when 'instructor' then 'instructor'
                    when 'parent' then 'parent'
                    else 'student' end;
  v_minor boolean := v_role = 'student' and coalesce((new.raw_user_meta_data ->> 'is_minor')::boolean, false);
  v_email text := lower(trim(new.raw_user_meta_data ->> 'guardian_email'));
begin
  insert into public.profiles (id, role, display_name, is_minor)
  values (new.id, v_role::public.user_role, new.raw_user_meta_data ->> 'display_name', v_minor);
  if v_minor and v_email is not null and v_email <> lower(new.email) then
    insert into public.guardian_links (student_id, guardian_email) values (new.id, v_email);
  end if;
  return new;
end;
$$;

-- A parent with a confirmed email is linked to every child who named that
-- email. Called when a parent opens the app.
create function public.claim_guardian_links()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_count integer;
begin
  select lower(u.email) into v_email
  from auth.users u join public.profiles p on p.id = u.id
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null and p.role::text = 'parent';
  if v_email is null then
    return 0;
  end if;
  update public.guardian_links set parent_id = (select auth.uid()), linked_at = now()
  where lower(guardian_email) = v_email and parent_id is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- An existing student (or one who mistyped) sets their guardian's email.
-- Saying you are under 18 can't be undone here; an admin can change it.
create function public.set_guardian_email(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'student') then
    raise exception 'Only students add a parent or guardian.' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or v_email = (select lower(email) from auth.users where id = (select auth.uid())) then
    raise exception 'Enter your parent or guardian''s email (not your own).' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.guardian_links where student_id = (select auth.uid()) and parent_id is not null) then
    raise exception 'Your parent or guardian is already linked.' using errcode = 'P0001';
  end if;
  update public.profiles set is_minor = true where id = (select auth.uid());
  insert into public.guardian_links (student_id, guardian_email) values ((select auth.uid()), v_email)
  on conflict (student_id) do update set guardian_email = excluded.guardian_email, created_at = now();
end;
$$;

create function public.admin_set_minor(p_user_id uuid, p_minor boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  update public.profiles set is_minor = p_minor where id = p_user_id;
  perform public.log_admin('user.minor', p_user_id::text, jsonb_build_object('is_minor', p_minor));
end;
$$;

-- ---------------------------------------------------------------------------
-- Parents read their children's chats (but don't send).
create or replace function public.can_see_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and ((select auth.uid()) in (c.student_id, c.instructor_id) or public.is_parent_of(c.student_id))
  );
$$;

-- ---------------------------------------------------------------------------
-- "Continue outside the app" for under-18 students needs a parent's yes.
alter table public.matches add column parent_approved_at timestamptz;

create or replace function public.choose_how_to_continue(p_request_id uuid, p_choice text)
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
    -- Asking again (or going back to chat) clears an earlier parent answer.
    insert into public.matches (student_id, instructor_id, request_id, mode)
    values (v_user, v_instructor, p_request_id, p_choice)
    on conflict (student_id, instructor_id) do update
      set mode = excluded.mode,
          parent_approved_at = case when public.matches.mode = excluded.mode then public.matches.parent_approved_at end;
  else
    raise exception 'Choose how to continue.' using errcode = 'P0001';
  end if;

  update public.critique_requests set student_choice = p_choice, chosen_at = now() where id = p_request_id;
end;
$$;

-- The teacher's contact for a student who chose "outside": adults only.
create or replace function public.offsite_contact(p_instructor_id uuid)
returns table (contact_kind text, contact_value text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.contact_kind, c.contact_value
  from public.teacher_contacts c
  join public.matches m on m.instructor_id = c.instructor_id
  join public.profiles p on p.id = m.student_id
  where c.instructor_id = p_instructor_id and c.accepts_offsite
    and m.student_id = (select auth.uid()) and m.mode = 'outside' and not p.is_minor;
$$;

-- For a parent: each child's "outside the app" requests, with the
-- teacher's contact once approved.
create function public.parent_offsite_requests()
returns table (match_id bigint, student_id uuid, student_name text, instructor_id uuid, instructor_name text,
               requested_at timestamptz, approved_at timestamptz, contact_kind text, contact_value text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.student_id, sp.display_name, m.instructor_id, ip.display_name, m.created_at, m.parent_approved_at,
         case when m.parent_approved_at is not null and c.accepts_offsite then c.contact_kind end,
         case when m.parent_approved_at is not null and c.accepts_offsite then c.contact_value end
  from public.matches m
  join public.profiles sp on sp.id = m.student_id
  join public.profiles ip on ip.id = m.instructor_id
  left join public.teacher_contacts c on c.instructor_id = m.instructor_id
  where m.mode = 'outside' and public.is_parent_of(m.student_id)
  order by m.created_at desc;
$$;

create function public.answer_offsite_request(p_match_id bigint, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.matches where id = p_match_id and mode = 'outside' and public.is_parent_of(student_id)) then
    raise exception 'This request was not found.' using errcode = 'P0002';
  end if;
  if p_approve then
    update public.matches set parent_approved_at = now() where id = p_match_id;
  else
    update public.matches set mode = 'chat', parent_approved_at = null where id = p_match_id;
    update public.critique_requests r set student_choice = 'chat'
    from public.matches m where m.id = p_match_id and r.id = m.request_id;
  end if;
end;
$$;

-- For a teacher: how to reach students who continue outside the app. For
-- an under-18 student that is their parent, once the parent approved.
create function public.offsite_students()
returns table (student_id uuid, student_name text, is_minor boolean, approved boolean, parent_name text, parent_email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.student_id, sp.display_name, sp.is_minor, m.parent_approved_at is not null,
         case when sp.is_minor and m.parent_approved_at is not null then pp.display_name end,
         case when sp.is_minor and m.parent_approved_at is not null then pu.email::text end
  from public.matches m
  join public.profiles sp on sp.id = m.student_id
  left join public.guardian_links g on g.student_id = m.student_id
  left join public.profiles pp on pp.id = g.parent_id
  left join auth.users pu on pu.id = g.parent_id
  where m.mode = 'outside' and m.instructor_id = (select auth.uid());
$$;

-- A parent's linked children.
create function public.my_children()
returns table (student_id uuid, display_name text, linked_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select g.student_id, p.display_name, g.linked_at
  from public.guardian_links g join public.profiles p on p.id = g.student_id
  where g.parent_id = (select auth.uid())
  order by g.linked_at;
$$;

revoke execute on function public.is_parent_of(uuid), public.claim_guardian_links(), public.set_guardian_email(text),
  public.admin_set_minor(uuid, boolean), public.parent_offsite_requests(), public.answer_offsite_request(bigint, boolean),
  public.offsite_students(), public.my_children() from public, anon;
grant execute on function public.is_parent_of(uuid), public.claim_guardian_links(), public.set_guardian_email(text),
  public.admin_set_minor(uuid, boolean), public.parent_offsite_requests(), public.answer_offsite_request(bigint, boolean),
  public.offsite_students(), public.my_children() to authenticated;
