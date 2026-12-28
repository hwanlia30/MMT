-- In-app chat between a student and a teacher they continue with.
--   conversations   one per student-teacher pair, made when they match
--   messages        text, video (max 15 min), voice clips, photos, and
--                   paid-critique cards
--   user_blocks     a blocked person can no longer send messages
--   storage 'chat'  private files at {conversation_id}/{file}; only people
--                   who can see the conversation can read them
-- can_see_conversation() is the single place that decides who reads a chat
-- (a linked parent is added there later).

-- ---------------------------------------------------------------------------
create table public.conversations (
  id                 uuid primary key default gen_random_uuid(),
  student_id         uuid not null references public.profiles (id) on delete cascade,
  instructor_id      uuid not null references public.profiles (id) on delete cascade,
  created_at         timestamptz not null default now(),
  last_message_at    timestamptz,
  student_read_at    timestamptz not null default now(),
  instructor_read_at timestamptz not null default now(),
  unique (student_id, instructor_id)
);
alter table public.conversations enable row level security;
revoke all on public.conversations from anon;
revoke insert, update, delete, truncate on public.conversations from authenticated;

create function public.can_see_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (select auth.uid()) in (c.student_id, c.instructor_id)
  );
$$;

create policy "People in the chat read it" on public.conversations
  for select to authenticated using ((select public.can_see_conversation(id)));

-- ---------------------------------------------------------------------------
create table public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon;
revoke update, truncate on public.user_blocks from authenticated;
create policy "See blocks that involve you" on public.user_blocks
  for select to authenticated using ((select auth.uid()) in (blocker_id, blocked_id));
create policy "Block someone" on public.user_blocks
  for insert to authenticated with check (blocker_id = (select auth.uid()));
create policy "Unblock someone" on public.user_blocks
  for delete to authenticated using (blocker_id = (select auth.uid()));

-- Only the two people in the chat send, and only while neither blocked the other.
create function public.can_send_in_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (select auth.uid()) in (c.student_id, c.instructor_id)
      and not exists (
        select 1 from public.user_blocks b
        where (b.blocker_id = c.student_id and b.blocked_id = c.instructor_id)
           or (b.blocker_id = c.instructor_id and b.blocked_id = c.student_id)
      )
  );
$$;

-- ---------------------------------------------------------------------------
create table public.messages (
  id               bigint generated always as identity primary key,
  conversation_id  uuid not null references public.conversations (id) on delete cascade,
  sender_id        uuid not null references public.profiles (id) on delete cascade,
  kind             text not null default 'text'
                   check (kind in ('text', 'video', 'audio', 'image', 'critique_offer', 'critique')),
  body             text check (char_length(body) <= 4000),
  file_path        text check (char_length(file_path) <= 300),
  duration_seconds numeric(7, 2) check (duration_seconds > 0 and duration_seconds <= 900),
  request_id       uuid references public.critique_requests (id) on delete set null,
  created_at       timestamptz not null default now(),
  check (kind <> 'text' or char_length(trim(body)) >= 1),
  check ((kind in ('video', 'audio', 'image')) = (file_path is not null)),
  check (kind <> 'video' or duration_seconds is not null)
);
create index on public.messages (conversation_id, id);
alter table public.messages enable row level security;
revoke all on public.messages from anon;
revoke update, delete, truncate on public.messages from authenticated;

create policy "People in the chat read messages" on public.messages
  for select to authenticated using ((select public.can_see_conversation(conversation_id)));
-- Files must sit in the chat's own folder; paid-critique cards ('critique')
-- are only added by the database when a request is sent.
create policy "People in the chat send messages" on public.messages
  for insert to authenticated with check (
    sender_id = (select auth.uid())
    and (select public.can_send_in_conversation(conversation_id))
    and kind in ('text', 'video', 'audio', 'image', 'critique_offer')
    and request_id is null
    and (file_path is null or file_path like conversation_id::text || '/%')
    and (kind <> 'critique_offer' or exists (
      select 1 from public.conversations c where c.id = conversation_id and c.instructor_id = (select auth.uid())
    ))
  );

-- A new message moves the chat up and counts as read by its sender.
create function public.on_message_sent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations c set
    last_message_at = new.created_at,
    student_read_at = case when new.sender_id = c.student_id then new.created_at else c.student_read_at end,
    instructor_read_at = case when new.sender_id = c.instructor_id then new.created_at else c.instructor_read_at end
  where c.id = new.conversation_id;
  return new;
end;
$$;
create trigger messages_sent after insert on public.messages
  for each row execute function public.on_message_sent();

-- ---------------------------------------------------------------------------
-- Matching (either way of continuing) opens the chat.
create function public.on_match_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.conversations (student_id, instructor_id)
  values (new.student_id, new.instructor_id)
  on conflict do nothing;
  return new;
end;
$$;
create trigger matches_open_chat after insert on public.matches
  for each row execute function public.on_match_created();

insert into public.conversations (student_id, instructor_id)
select student_id, instructor_id from public.matches
on conflict do nothing;

-- A critique request to someone you chat with shows up in the chat.
create function public.on_request_for_chat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_conv    uuid;
begin
  if new.instructor_id is null then
    return new;
  end if;
  select s.student_id into v_student from public.submissions s where s.id = new.submission_id;
  select c.id into v_conv from public.conversations c
  where c.student_id = v_student and c.instructor_id = new.instructor_id;
  if v_conv is not null then
    insert into public.messages (conversation_id, sender_id, kind, request_id)
    values (v_conv, v_student, 'critique', new.id);
  end if;
  return new;
end;
$$;
create trigger critique_requests_to_chat after insert on public.critique_requests
  for each row execute function public.on_request_for_chat();

-- ---------------------------------------------------------------------------
create function public.mark_conversation_read(p_conversation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversations set
    student_read_at = case when student_id = (select auth.uid()) then now() else student_read_at end,
    instructor_read_at = case when instructor_id = (select auth.uid()) then now() else instructor_read_at end
  where id = p_conversation_id and (select auth.uid()) in (student_id, instructor_id);
$$;

create function public.unread_message_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.messages m
  join public.conversations c on c.id = m.conversation_id
  where m.sender_id <> (select auth.uid())
    and ((c.student_id = (select auth.uid()) and m.created_at > c.student_read_at)
      or (c.instructor_id = (select auth.uid()) and m.created_at > c.instructor_read_at));
$$;

-- The chats someone can see, newest first, with the other person's name.
create function public.list_conversations()
returns table (id uuid, student_id uuid, student_name text, instructor_id uuid, instructor_name text,
               last_message_at timestamptz, last_kind text, last_body text, unread integer, blocked boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.student_id, sp.display_name, c.instructor_id, ip.display_name, c.last_message_at,
         lm.kind, left(lm.body, 120),
         (select count(*)::integer from public.messages m
          where m.conversation_id = c.id and m.sender_id <> (select auth.uid())
            and m.created_at > case when c.student_id = (select auth.uid()) then c.student_read_at
                                    when c.instructor_id = (select auth.uid()) then c.instructor_read_at
                                    else 'infinity'::timestamptz end),
         exists (select 1 from public.user_blocks b
                 where (b.blocker_id = c.student_id and b.blocked_id = c.instructor_id)
                    or (b.blocker_id = c.instructor_id and b.blocked_id = c.student_id))
  from public.conversations c
  join public.profiles sp on sp.id = c.student_id
  join public.profiles ip on ip.id = c.instructor_id
  left join lateral (
    select m.kind, m.body from public.messages m where m.conversation_id = c.id order by m.id desc limit 1
  ) lm on true
  where public.can_see_conversation(c.id)
  order by coalesce(c.last_message_at, c.created_at) desc;
$$;

revoke execute on function public.can_see_conversation(uuid), public.can_send_in_conversation(uuid),
  public.mark_conversation_read(uuid), public.unread_message_count(), public.list_conversations() from public, anon;
grant execute on function public.can_see_conversation(uuid), public.can_send_in_conversation(uuid),
  public.mark_conversation_read(uuid), public.unread_message_count(), public.list_conversations() to authenticated;
revoke execute on function public.on_message_sent(), public.on_match_created(), public.on_request_for_chat() from public, anon, authenticated;

-- Messages can be reported.
alter type public.report_target add value if not exists 'message';

-- ---------------------------------------------------------------------------
-- Private chat files. 500 MB covers a 15-minute phone video; the app checks
-- smaller limits for voice clips and photos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 524288000, array[
  'video/mp4', 'video/quicktime', 'video/webm',
  'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/wav',
  'image/jpeg', 'image/png', 'image/webp', 'image/heic'
]);

-- The first folder of a chat file is its conversation id.
create function public.chat_folder(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return (storage.foldername(p_name))[1]::uuid;
exception when others then
  return null;
end;
$$;

create policy "People in the chat read its files" on storage.objects
  for select to authenticated
  using (bucket_id = 'chat' and (select public.can_see_conversation(public.chat_folder(name))));
create policy "People in the chat upload files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'chat' and owner_id = (select auth.uid())::text
    and (select public.can_send_in_conversation(public.chat_folder(name))));
-- Resumable uploads retry with upsert, which needs update on your own file.
create policy "Uploaders finish their own chat files" on storage.objects
  for update to authenticated
  using (bucket_id = 'chat' and owner_id = (select auth.uid())::text)
  with check (bucket_id = 'chat' and owner_id = (select auth.uid())::text
    and (select public.can_send_in_conversation(public.chat_folder(name))));
