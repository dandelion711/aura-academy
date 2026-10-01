-- Keep the maintenance entry point compatible with older deployed workers.
-- Course changes are silent, including jobs queued by a stale client.
create or replace function private.deliver_course_updates() returns integer
language plpgsql security definer set search_path='' as $$
begin
  perform 1 from private.course_platform_revision for update;
  update private.course_platform_records
  set data=jsonb_set(data,'{status}','"superseded"'::jsonb)
  where kind='outbox' and data->>'status'='pending';
  return 0;
end $$;
revoke all on function private.deliver_course_updates() from public,anon,authenticated;

select private.deliver_course_updates();

-- Use the generated event identity so ordinary announcements are preserved,
-- even if an author chose the same title.
delete from public.notifications
where kind='announcement' and event_key like 'course-update/%';
