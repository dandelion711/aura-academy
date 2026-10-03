-- Older deployed clients can still submit course-update outbox records.
-- Retire them at write time so they never need a delivery scheduler.
create function private.retire_course_update_job() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.data:=jsonb_set(new.data,'{status}','"superseded"'::jsonb);
  return new;
end $$;
revoke all on function private.retire_course_update_job() from public,anon,authenticated;

create trigger retire_course_update_job
before insert or update of kind,data on private.course_platform_records
for each row when (new.kind='outbox' and new.data->>'status'='pending')
execute function private.retire_course_update_job();

select private.deliver_course_updates();

-- Platform integration
select cron.unschedule(jobid) from cron.job
where jobname='aura-course-updates' or command ilike '%private.deliver_course_updates%';
