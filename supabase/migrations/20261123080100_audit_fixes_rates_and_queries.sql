-- Audit fixes:
-- 1. Store official exchange rates (USD -> RUP) in Postgres and refresh every 24h on the backend.
-- 2. Detect course-platform references before account deletion so history is never orphaned.
-- 3. Query scoped course assessments directly with indexes instead of scanning every page.
-- 4. Replace row-by-row PL/pgSQL upsert loops in course_platform_commit with set-based SQL.

create table private.exchange_rates (
  base text not null check (base ~ '^[A-Z]{3}$'),
  quote text not null check (quote ~ '^[A-Z]{3}$'),
  rate numeric not null check (rate > 0),
  rate_date date not null,
  fetched_at timestamptz not null default now(),
  source text not null default '',
  primary key (base, quote)
);
alter table private.exchange_rates enable row level security;
revoke all on private.exchange_rates from public, anon, authenticated;
grant select, insert, update on private.exchange_rates to service_role;

create function public.get_exchange_rate(p_base text, p_quote text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'date', to_char(r.rate_date, 'YYYY-MM-DD'),
    'base', r.base,
    'quote', r.quote,
    'rate', r.rate::double precision,
    'fetched_at', r.fetched_at
  )
  from private.exchange_rates r
  where r.base = upper(trim(p_base)) and r.quote = upper(trim(p_quote));
$$;
revoke all on function public.get_exchange_rate(text, text) from public, anon, authenticated;
grant execute on function public.get_exchange_rate(text, text) to service_role;

create function public.upsert_exchange_rate(
  p_base text,
  p_quote text,
  p_rate numeric,
  p_date date,
  p_source text default ''
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_base text := upper(trim(coalesce(p_base, '')));
  v_quote text := upper(trim(coalesce(p_quote, '')));
  v_row private.exchange_rates%rowtype;
begin
  if v_base !~ '^[A-Z]{3}$' or v_quote !~ '^[A-Z]{3}$' or p_rate is null or p_rate <= 0 or p_date is null then
    raise exception 'Invalid exchange rate';
  end if;
  insert into private.exchange_rates(base, quote, rate, rate_date, fetched_at, source)
  values (v_base, v_quote, p_rate, p_date, now(), left(coalesce(p_source, ''), 200))
  on conflict (base, quote) do update set
    rate = excluded.rate,
    rate_date = excluded.rate_date,
    fetched_at = excluded.fetched_at,
    source = excluded.source
  returning * into v_row;
  return jsonb_build_object(
    'date', to_char(v_row.rate_date, 'YYYY-MM-DD'),
    'base', v_row.base,
    'quote', v_row.quote,
    'rate', v_row.rate::double precision,
    'fetched_at', v_row.fetched_at
  );
end $$;
revoke all on function public.upsert_exchange_rate(text, text, numeric, date, text) from public, anon, authenticated;
grant execute on function public.upsert_exchange_rate(text, text, numeric, date, text) to service_role;

create function public.verify_course_maintenance_token(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from private.course_maintenance where token = p_token);
$$;
revoke all on function public.verify_course_maintenance_token(text) from public, anon, authenticated;
grant execute on function public.verify_course_maintenance_token(text) to service_role;

-- Checks both indexed columns and JSON arrays so deleting an account can never orphan course records.
create function public.user_has_course_records(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user is not null and (
    exists(select 1 from private.course_platform_records r where r.student_id = p_user or r.teacher_id = p_user)
    or exists(
      select 1 from private.course_platform_records r
      where r.kind in ('sessions', 'plans') and r.data->'teachers' ? p_user::text
    )
    or exists(
      select 1 from private.course_platform_records r
      where r.kind = 'courses' and r.data->'managerIds' ? p_user::text
    )
    or exists(
      select 1 from private.course_platform_records r
      where r.kind = 'events'
        and exists(select 1 from jsonb_array_elements(coalesce(r.data->'legs', '[]'::jsonb)) leg where leg->>'studentId' = p_user::text)
    )
  );
$$;
revoke all on function public.user_has_course_records(uuid) from public, anon, authenticated;
grant execute on function public.user_has_course_records(uuid) to service_role;

-- Direct indexed lookup for scoped course assessments, preserving existing access and evaluation gates.
create or replace function private.portal_course_assessments(p_class_ids uuid[], p_preview_student uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
  actor_role text := private.certificate_role();
  result jsonb;
begin
  if p_preview_student is null then
    if actor is null or actor_role is distinct from 'student' then
      raise exception 'Active student account required';
    end if;
    if p_class_ids is null or cardinality(p_class_ids) = 0 then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(record order by class_id, student_id), '[]'::jsonb) into result from (
      select a.class_id, a.student_id,
        (to_jsonb(a) - 'updated_at' - 'midterm_evaluation_waiver_confirmed') || jsonb_build_object(
          'class_name', (select name from public.classes c where c.id = a.class_id),
          'midterm_score', case when m.unlocked then a.midterm_score else null end,
          'midterm_url', case when m.unlocked then a.midterm_url else '' end,
          'final_score', case when f.unlocked then a.final_score else null end,
          'final_url', case when f.unlocked then a.final_url else '' end,
          'feedback', case when m.unlocked and f.unlocked then a.feedback else '' end,
          'midterm_available', a.midterm_score is not null or a.midterm_url <> '',
          'final_available', a.final_score is not null or a.final_url <> '',
          'midterm_evaluation_completed', exists(select 1 from private.teacher_evaluation_receipts e where e.class_id = a.class_id and e.student_id = a.student_id and e.component = 'midterm'),
          'final_evaluation_completed', exists(select 1 from private.teacher_evaluation_receipts e where e.class_id = a.class_id and e.student_id = a.student_id and e.component = 'final')
        ) as record
      from public.course_assessments a
      cross join lateral (select private.exam_evaluation_unlocked(a.class_id, a.student_id, 'midterm') as unlocked) m
      cross join lateral (select private.exam_evaluation_unlocked(a.class_id, a.student_id, 'final') as unlocked) f
      where a.student_id = actor and a.class_id = any(p_class_ids)
    ) records;
    return result;
  else
    if actor is null or actor_role is null or actor_role not in ('teacher', 'admin') then
      raise exception 'Staff access required';
    end if;
    if p_class_ids is null or cardinality(p_class_ids) = 0 then return '[]'::jsonb; end if;
    select coalesce(jsonb_agg(record order by class_id, student_id), '[]'::jsonb) into result from (
      select a.class_id, a.student_id,
        to_jsonb(a) || jsonb_build_object(
          'midterm_evaluation_completed', exists(select 1 from private.teacher_evaluation_receipts e where e.class_id = a.class_id and e.student_id = a.student_id and e.component = 'midterm'),
          'final_evaluation_completed', exists(select 1 from private.teacher_evaluation_receipts e where e.class_id = a.class_id and e.student_id = a.student_id and e.component = 'final')
        ) as record
      from public.course_assessments a
      where a.class_id = any(p_class_ids) and a.student_id = p_preview_student
    ) records;
    return result;
  end if;
end $$;
revoke all on function private.portal_course_assessments(uuid[], uuid) from public, anon;
grant execute on function private.portal_course_assessments(uuid[], uuid) to authenticated;

create or replace function public.portal_course_assessments(p_class_ids uuid[], p_preview_student uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.portal_course_assessments(p_class_ids, p_preview_student)
$$;
revoke all on function public.portal_course_assessments(uuid[], uuid) from public, anon, authenticated;
grant execute on function public.portal_course_assessments(uuid[], uuid) to authenticated;

-- Replace the row-by-row PL/pgSQL upsert loop in course_platform_commit with a set-based INSERT.
do $$
declare definition text;
  old_loop text := $old$    for row_data in select value from jsonb_array_elements(p_state->k) loop
      insert into private.course_platform_records(kind,id,course_id,student_id,teacher_id,data)
      values(k,row_data->>'id',coalesce(row_data->>'courseId',case when k='courses' then row_data->>'id' end),nullif(row_data->>'studentId','')::uuid,nullif(row_data->>'teacherId','')::uuid,row_data)
      on conflict(kind,id) do update set course_id=excluded.course_id,student_id=excluded.student_id,teacher_id=excluded.teacher_id,data=excluded.data
      where course_platform_records.data is distinct from excluded.data and not (course_platform_records.kind='outbox' and course_platform_records.data->>'status'<>'pending' and excluded.data->>'status'='pending');
    end loop;$old$;
  new_upsert text := $new$    insert into private.course_platform_records(kind,id,course_id,student_id,teacher_id,data)
    select k,d->>'id',coalesce(d->>'courseId',case when k='courses' then d->>'id' end),nullif(d->>'studentId','')::uuid,nullif(d->>'teacherId','')::uuid,d
    from jsonb_array_elements(p_state->k) d
    on conflict(kind,id) do update set course_id=excluded.course_id,student_id=excluded.student_id,teacher_id=excluded.teacher_id,data=excluded.data
    where course_platform_records.data is distinct from excluded.data and not (course_platform_records.kind='outbox' and course_platform_records.data->>'status'<>'pending' and excluded.data->>'status'='pending');$new$;
begin
  select pg_get_functiondef('public.course_platform_commit(uuid,bigint,jsonb)'::regprocedure) into definition;
  if strpos(definition, old_loop) = 0 then
    raise exception 'Course commit loop changed; review migration';
  end if;
  execute replace(definition, old_loop, new_upsert);
end $$;

-- Platform integration
create or replace function private.request_rup_rate_refresh() returns void
language plpgsql security definer set search_path = '' as $$
declare settings private.course_maintenance;
begin
  select * into settings from private.course_maintenance;
  if settings.url is null then return; end if;
  perform net.http_post(
    url := settings.url || '/functions/v1/course-maintenance',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-course-job-token', settings.token),
    body := '{"action":"rup-rate"}'::jsonb,
    timeout_milliseconds := 15000
  );
end $$;
revoke all on function private.request_rup_rate_refresh() from public, anon, authenticated;
select cron.schedule('aura-rup-rate-daily', '10 0 * * *', 'select private.request_rup_rate_refresh()');
