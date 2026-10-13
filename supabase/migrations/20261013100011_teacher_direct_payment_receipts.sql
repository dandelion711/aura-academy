-- Permit settled direct receipts without granting any other financial action.
do $$
declare definition text;
begin
  select pg_get_functiondef('private.teacher_cohort_command_allowed(uuid,jsonb,jsonb)'::regprocedure) into definition;
  if strpos(definition,'  if not coalesce(allowed,false) then return false; end if;')=0 then
    raise exception 'Teacher command guard changed; review migration';
  end if;
  definition:=replace(definition,'  if not coalesce(allowed,false) then return false; end if;', $guard$
  if operation='receipt.record' and not fresh then
    today:=to_char(now() at time zone (c->>'timezone'),'YYYY-MM-DD');
    return c is not null and c->>'status'<>'archived'
      and (coalesce(allowed,false) or (c->>'status'<>'draft' and (
        exists(select 1 from private.course_platform_records r where r.kind='plans' and r.course_id=cid
          and r.data->'teachers' ? p_actor::text and not coalesce((r.data->>'paused')::boolean,false)
          and (r.data->>'until' is null or r.data->>'until'>today))
        or exists(select 1 from private.course_platform_records r where r.kind='sessions' and r.course_id=cid
          and r.data->'teachers' ? p_actor::text and r.data->>'date'>=today and r.data->>'status'<>'cancelled'))))
      and private.teacher_command_fields(d,array['studentId','amount','currency','date','reference','payer','status'])
      and d->>'status'='settled' and length(btrim(coalesce(d->>'reference','')))>0
      and exists(select 1 from private.course_platform_records r where r.kind='enrollments' and r.course_id=cid and r.data->>'studentId'=d->>'studentId');
  end if;
  if not coalesce(allowed,false) then return false; end if;$guard$);
  execute definition;
end $$;
revoke all on function private.teacher_cohort_command_allowed(uuid,jsonb,jsonb) from public,anon,authenticated;
