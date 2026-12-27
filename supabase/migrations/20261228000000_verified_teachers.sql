-- Verified teachers.
--
-- A teacher asks to be verified by naming one rule they meet, with proof:
--   degree   a music degree (bachelor's or higher): school, degree, year
--   soloist  performed as a soloist with a well-known orchestra: orchestra, date, link
--   member   current member of a well-known orchestra: orchestra, position, link
-- A document can replace the link. Documents are readable only by admins and
-- are deleted once a decision is made. Only admins can approve, reject or remove
-- a badge (all through the functions below; nobody can write the table
-- directly). A badge lasts one year. We never store ID card numbers: an admin
-- only records the date they checked the teacher's identity.

-- ---------------------------------------------------------------------------
-- Well-known orchestras, edited by admins
create table public.orchestras (
  id         smallint generated always as identity primary key,
  name       text not null check (char_length(trim(name)) between 1 and 200),
  city       text check (char_length(city) <= 100),
  country    text check (char_length(country) <= 100),
  created_at timestamptz not null default now(),
  unique (name)
);
alter table public.orchestras enable row level security;
create policy "Anyone can read orchestras" on public.orchestras
  for select to anon, authenticated using (true);
create policy "Admins edit orchestras" on public.orchestras
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke truncate on public.orchestras from anon, authenticated;

insert into public.orchestras (name, city, country) values
  ('Seoul Philharmonic Orchestra', 'Seoul', 'South Korea'),
  ('KBS Symphony Orchestra', 'Seoul', 'South Korea'),
  ('Korean Symphony Orchestra', 'Seoul', 'South Korea'),
  ('Gyeonggi Philharmonic Orchestra', 'Suwon', 'South Korea'),
  ('Busan Philharmonic Orchestra', 'Busan', 'South Korea'),
  ('Daejeon Philharmonic Orchestra', 'Daejeon', 'South Korea'),
  ('Bucheon Philharmonic Orchestra', 'Bucheon', 'South Korea'),
  ('Prime Philharmonic Orchestra', 'Seoul', 'South Korea');

-- ---------------------------------------------------------------------------
-- Requests and their outcome
create table public.verification_requests (
  id                    uuid primary key default gen_random_uuid(),
  instructor_id         uuid not null references public.profiles (id) on delete cascade,
  rule                  text not null check (rule in ('degree', 'soloist', 'member')),
  -- degree:  {school, degree, year}
  -- soloist: {orchestra_id | orchestra_other, date, link}
  -- member:  {orchestra_id | orchestra_other, position, link}
  proof                 jsonb not null check (jsonb_typeof(proof) = 'object' and pg_column_size(proof) < 4000),
  -- storage path in the verification-docs bucket; cleared when the file is deleted
  document_path         text,
  status                text not null default 'pending'
                          check (status in ('pending', 'approved', 'rejected', 'removed')),
  created_at            timestamptz not null default now(),
  decided_at            timestamptz,
  decided_by            uuid references public.profiles (id) on delete set null,
  reject_reason         text check (char_length(reject_reason) <= 1000),
  identity_checked_on   date,
  child_safety_checked_on date,
  approved_at           timestamptz,
  expires_at            timestamptz,
  reminder_sent_at      timestamptz,
  removed_at            timestamptz,
  removed_reason        text check (char_length(removed_reason) <= 1000),
  check (status <> 'rejected' or nullif(trim(reject_reason), '') is not null),
  check (status <> 'approved' or (approved_at is not null and expires_at is not null and identity_checked_on is not null)),
  check (status <> 'removed' or nullif(trim(removed_reason), '') is not null)
);
create index on public.verification_requests (instructor_id, created_at desc);
create index on public.verification_requests (status);
-- at most one open request per teacher
create unique index verification_one_pending on public.verification_requests (instructor_id)
  where status = 'pending';

alter table public.verification_requests enable row level security;
create policy "Teachers see their own requests; admins see all" on public.verification_requests
  for select to authenticated
  using (instructor_id = (select auth.uid()) or (select public.is_admin()));
-- No insert/update/delete policies: writes go through the functions below.
revoke insert, update, delete, truncate on public.verification_requests from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Proof documents: private bucket, teachers upload to their own folder, only
-- admins can read or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('verification-docs', 'verification-docs', false, 10485760,
   array['application/pdf', 'image/jpeg', 'image/png']);

create policy "Teachers upload verification documents to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'verification-docs'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'instructor')
  );
create policy "Admins read verification documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'verification-docs' and (select public.is_admin()));
create policy "Admins delete verification documents" on storage.objects
  for delete to authenticated
  using (bucket_id = 'verification-docs' and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- What a teacher still needs before they can ask (shown on their Profile page)
create function public.verification_readiness()
returns table (performance_videos integer, has_sample_critique boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    ((select count(*) from public.teacher_links l where l.instructor_id = (select auth.uid()))
     + (select count(*) from public.library_videos v
        where v.instructor_id = (select auth.uid()) and v.status = 'published' and not v.hidden_by_admin))::integer,
    coalesce((select nullif(trim(p.sample_critique), '') is not null from public.profiles p where p.id = (select auth.uid())), false);
$$;
revoke execute on function public.verification_readiness() from public, anon;
grant execute on function public.verification_readiness() to authenticated;

create function public.request_verification(p_rule text, p_proof jsonb, p_document_path text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  ready record;
  clean jsonb;
  orch smallint;
  other text;
  link text;
  new_id uuid;
begin
  if not exists (select 1 from public.profiles where id = me and role = 'instructor' and not suspended) then
    raise exception 'Only teachers can ask to be verified.';
  end if;
  select * into ready from public.verification_readiness();
  if ready.performance_videos < 1 then
    raise exception 'Add at least one performance video first.';
  end if;
  if not ready.has_sample_critique then
    raise exception 'Add a sample critique first.';
  end if;
  if exists (select 1 from public.verification_requests where instructor_id = me and status = 'pending') then
    raise exception 'You already have a request waiting for review.';
  end if;
  if exists (select 1 from public.verification_requests
             where instructor_id = me and status = 'approved' and expires_at > now() + interval '31 days') then
    raise exception 'You are already verified. You can renew in the last month before it expires.';
  end if;

  if p_document_path is not null then
    if split_part(p_document_path, '/', 1) <> me::text
       or not exists (select 1 from storage.objects where bucket_id = 'verification-docs' and name = p_document_path) then
      raise exception 'The document upload was not found. Please upload it again.';
    end if;
  end if;

  if p_rule = 'degree' then
    if nullif(trim(p_proof->>'school'), '') is null or nullif(trim(p_proof->>'degree'), '') is null then
      raise exception 'Enter the school and the degree.';
    end if;
    if (p_proof->>'year') !~ '^\d{4}$' or (p_proof->>'year')::int not between 1940 and extract(year from now())::int + 1 then
      raise exception 'Enter the year you graduated.';
    end if;
    clean := jsonb_build_object('school', left(trim(p_proof->>'school'), 200),
                                'degree', left(trim(p_proof->>'degree'), 200),
                                'year', (p_proof->>'year')::int);
  elsif p_rule in ('soloist', 'member') then
    orch := nullif(p_proof->>'orchestra_id', '')::smallint;
    other := nullif(trim(p_proof->>'orchestra_other'), '');
    if orch is null and other is null then
      raise exception 'Choose the orchestra.';
    end if;
    if orch is not null and not exists (select 1 from public.orchestras where id = orch) then
      raise exception 'Choose the orchestra.';
    end if;
    link := nullif(trim(p_proof->>'link'), '');
    if link is not null and link !~ '^https://[^\s/]+\.[^\s]+$' then
      raise exception 'Links must start with https://';
    end if;
    if link is null and p_document_path is null then
      raise exception 'Add a link or upload a document as proof.';
    end if;
    if p_rule = 'soloist' then
      if (p_proof->>'date') !~ '^\d{4}-\d{2}-\d{2}$' or (p_proof->>'date')::date > current_date then
        raise exception 'Enter the date of the performance.';
      end if;
      clean := jsonb_build_object('date', (p_proof->>'date')::date);
    else
      if nullif(trim(p_proof->>'position'), '') is null then
        raise exception 'Enter your position in the orchestra.';
      end if;
      clean := jsonb_build_object('position', left(trim(p_proof->>'position'), 200));
    end if;
    clean := clean || jsonb_strip_nulls(jsonb_build_object(
      'orchestra_id', case when other is null then orch end,
      'orchestra_other', left(other, 200),
      'link', left(link, 500)));
  else
    raise exception 'Choose which rule you meet.';
  end if;

  insert into public.verification_requests (instructor_id, rule, proof, document_path)
  values (me, p_rule, clean, p_document_path)
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.request_verification(text, jsonb, text) from public, anon;
grant execute on function public.request_verification(text, jsonb, text) to authenticated;

-- Approve or reject. Returns the document path (if any) so the caller can
-- delete the file; the path is cleared here.
create function public.decide_verification(
  p_id uuid,
  p_approve boolean,
  p_reason text default null,
  p_identity_checked_on date default null,
  p_child_safety_checked_on date default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.verification_requests;
begin
  if not (select public.is_admin()) then
    raise exception 'Only admins can decide verification requests.';
  end if;
  select * into req from public.verification_requests where id = p_id for update;
  if req.id is null or req.status <> 'pending' then
    raise exception 'This request has already been decided.';
  end if;
  if p_approve then
    if p_identity_checked_on is null then
      raise exception 'Check the teacher''s identity before approving.';
    end if;
    -- a renewal replaces the earlier badge
    update public.verification_requests
       set status = 'removed', removed_at = now(), removed_reason = 'Renewed'
     where instructor_id = req.instructor_id and status = 'approved';
    update public.verification_requests
       set status = 'approved', decided_at = now(), decided_by = (select auth.uid()),
           identity_checked_on = p_identity_checked_on,
           child_safety_checked_on = p_child_safety_checked_on,
           approved_at = now(), expires_at = now() + interval '1 year',
           document_path = null
     where id = p_id;
  else
    if nullif(trim(p_reason), '') is null then
      raise exception 'Give a reason for rejecting.';
    end if;
    update public.verification_requests
       set status = 'rejected', decided_at = now(), decided_by = (select auth.uid()),
           reject_reason = left(trim(p_reason), 1000), document_path = null
     where id = p_id;
  end if;
  perform public.log_admin(case when p_approve then 'verification_approved' else 'verification_rejected' end,
                           req.instructor_id::text, jsonb_build_object('request', p_id, 'reason', p_reason));
  return req.document_path;
end;
$$;
revoke execute on function public.decide_verification(uuid, boolean, text, date, date) from public, anon;
grant execute on function public.decide_verification(uuid, boolean, text, date, date) to authenticated;

create function public.remove_verification(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'Only admins can remove a badge.';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Give a reason for removing the badge.';
  end if;
  update public.verification_requests
     set status = 'removed', removed_at = now(), removed_reason = left(trim(p_reason), 1000)
   where id = p_id and status = 'approved'
  returning instructor_id into who;
  if who is null then
    raise exception 'This badge is not active.';
  end if;
  perform public.log_admin('verification_removed', who::text, jsonb_build_object('request', p_id, 'reason', p_reason));
end;
$$;
revoke execute on function public.remove_verification(uuid, text) from public, anon;
grant execute on function public.remove_verification(uuid, text) to authenticated;

-- Public badges: active (approved, not expired) ones only, without the proof.
create function public.teacher_badges()
returns table (instructor_id uuid, verified_year integer, rule text, child_safety_checked boolean, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.instructor_id,
         extract(year from r.approved_at at time zone 'Asia/Seoul')::integer,
         r.rule,
         r.child_safety_checked_on is not null,
         r.expires_at
  from public.verification_requests r
  join public.profiles p on p.id = r.instructor_id
  where r.status = 'approved' and r.expires_at > now() and p.role = 'instructor' and not p.suspended;
$$;
revoke execute on function public.teacher_badges() from public;
grant execute on function public.teacher_badges() to anon, authenticated;
