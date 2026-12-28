-- Reported chat messages: admins can read a message someone reported (and
-- nothing else in the chat). "Content removed" deletes the message;
-- "account suspended" suspends its sender.

create policy "Admins read reported messages" on public.messages
  for select to authenticated using (
    (select public.is_admin()) and exists (
      select 1 from public.reports r where r.target_type::text = 'message' and r.target_id = messages.id::text
    )
  );

CREATE OR REPLACE FUNCTION public.resolve_report(p_id bigint, p_outcome text, p_escalated boolean, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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

  if p_outcome = 'content_removed' and v_report.target_type::text = 'message' then
    delete from public.messages where id::text = v_report.target_id;
  elsif p_outcome = 'content_removed' and v_report.target_type = 'library_video' then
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
      else (select m.sender_id from public.messages m
            where v_report.target_type::text = 'message' and m.id::text = v_report.target_id)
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
$function$;
