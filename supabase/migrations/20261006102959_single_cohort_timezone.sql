-- A cohort is the only scheduling timezone. Convert legacy wall-clock rules,
-- preserving booked UTC instants, lesson identities, attendance and financial history.
do $$
declare c record; p record; l record; entry record; original jsonb; converted jsonb;
  reference_day date; source_monday date; target_monday date; wall timestamp;
  date_shift integer; week_number integer; weekday integer; days jsonb;
  local_day date; anchor_day date; changed boolean:=false;
begin
  perform 1 from private.course_platform_revision for update;
  lock table private.course_platform_records in share row exclusive mode;
  create temporary table cohort_zone_conversion (
    course_id text, series text, original jsonb, converted jsonb, date_shift integer
  ) on commit drop;
  for c in select r.id,r.data from private.course_platform_records r where r.kind='courses'
    and exists(select 1 from private.course_platform_records x where x.course_id=r.id
      and (x.kind in ('plans','sessions') and x.data->>'timezone' is distinct from r.data->>'timezone'
        or x.kind='plans' and x.data ? 'displayTimezone')) loop
    for p in select id,data from private.course_platform_records where kind='plans' and course_id=c.id loop
      original:=p.data;
      converted:=(original-'displayTimezone')||jsonb_build_object('timezone',c.data->>'timezone');
      date_shift:=0;
      if original->>'timezone' is distinct from c.data->>'timezone' then
        reference_day:=(original->>'from')::date;
        source_monday:=date_trunc('week',(original->>'anchor')::date)::date;
        for i in 0..coalesce((original->>'every')::integer,1)*7+7 loop
          weekday:=extract(dow from reference_day)::integer;
          week_number:=floor((reference_day-source_monday)::numeric/7)::integer;
          exit when original->'days' @> to_jsonb(array[weekday])
            and mod(mod(week_number,(original->>'every')::integer)+(original->>'every')::integer,(original->>'every')::integer)=0;
          reference_day:=reference_day+1;
        end loop;
        wall:=((reference_day::text||'T'||(original->>'time'))::timestamp at time zone (original->>'timezone')) at time zone (c.data->>'timezone');
        date_shift:=wall::date-reference_day;
        if (original->>'every')::integer>1 and (select count(distinct floor((mod(value::integer+6,7)+date_shift)::numeric/7)) from jsonb_array_elements_text(original->'days'))>1 then
          raise exception 'This timezone change moves weekdays into different repeat weeks. Split this timetable into separate weekday rules before changing the cohort timezone.';
        end if;
        select jsonb_agg(mod(mod(value::integer+date_shift,7)+7,7)) into days
          from jsonb_array_elements_text(original->'days');
        target_monday:=date_trunc('week',wall)::date;
        converted:=converted||jsonb_build_object(
          'time',to_char(wall,'HH24:MI'),'days',days,
          'from',((original->>'from')::date+date_shift)::text,
          'until',case when original->>'until' is null then null else ((original->>'until')::date+date_shift)::text end,
          'anchor',((original->>'anchor')::date+(target_monday-date_trunc('week',reference_day)::date))::text);
      end if;
      insert into cohort_zone_conversion values(c.id,original->>'series',original,converted,date_shift);
      update private.course_platform_records set data=converted where kind='plans' and id=p.id and data is distinct from converted;
    end loop;
    for l in select id,data from private.course_platform_records where kind='sessions' and course_id=c.id loop
      wall:=(l.data->>'startsAt')::timestamptz at time zone (c.data->>'timezone');
      local_day:=wall::date;
      anchor_day:=coalesce(l.data->>'anchorDate',l.data->>'date')::date;
      converted:=l.data||jsonb_build_object('timezone',c.data->>'timezone','date',local_day::text);
      select * into entry from cohort_zone_conversion x where x.course_id=c.id and x.series=l.data->>'series'
        and anchor_day>=(x.original->>'from')::date and (x.original->>'until' is null or anchor_day<(x.original->>'until')::date)
        order by coalesce((x.original->>'temporary')::boolean,false) desc limit 1;
      if found then
        anchor_day:=anchor_day+entry.date_shift;
        converted:=converted||jsonb_build_object('anchorDate',anchor_day::text);
        if local_day<>anchor_day or to_char(wall,'HH24:MI')<>entry.converted->>'time'
          or local_day<(c.data->>'start')::date or local_day>(c.data->>'end')::date then
          converted:=converted||jsonb_build_object('exception',true);
        end if;
      end if;
      update private.course_platform_records set data=converted where kind='sessions' and id=l.id and data is distinct from converted;
    end loop;
    changed:=true;
  end loop;
  if changed then
    -- Invalidate previews/drafts prepared using the former rule timezones.
    update private.course_platform_revision set revision=revision+1;
  end if;
end $$;

-- Keep all existing authorization, history protections and projection hooks.
-- Reject a stale service version or forged state before it can persist overrides.
create function private.assert_cohort_timezones(p_state jsonb) returns void
language plpgsql set search_path='' as $$
begin
  if exists (
    select 1 from (
      select value as data,true as is_plan from jsonb_array_elements(p_state->'plans')
      union all select value,false from jsonb_array_elements(p_state->'sessions')
    ) r left join jsonb_array_elements(p_state->'courses') c on c->>'id'=r.data->>'courseId'
    where c is null or c->>'timezone' is null or r.data->>'timezone' is distinct from c->>'timezone'
      or r.is_plan and r.data ? 'displayTimezone'
  ) then raise exception 'Timetables and lessons must use the cohort timezone. Refresh the editor.'; end if;
end $$;
revoke all on function private.assert_cohort_timezones(jsonb) from public,anon,authenticated;
do $$ declare definition text; begin
  select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
  definition:=regexp_replace(definition,'\mBEGIN\M',E'BEGIN\n  perform private.assert_cohort_timezones(p_state);','i');
  execute definition;
end $$;
