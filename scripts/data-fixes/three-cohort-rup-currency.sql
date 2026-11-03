-- One-time, explicitly requested currency-label correction, 3 November 2026.
-- Run as database owner against the reviewed production snapshot (revision 388).
-- This is not an exchange, a tuition edit, or a reusable cohort-management action.
-- RUB and RUP both use two decimal places: every stored amount stays identical.
-- The DO statement is atomic; any failed assertion rolls back every write.
do $$
declare
  correction_id constant text := 'three-cohort-rup-currency-2026-11-03';
  target_names constant text[] := array[
    '汉语教程D班第一册下2026',
    '汉语教程E班2026',
    '汉语教程TerepaAnastasija第一册上'
  ];
  cohort_ids text[];
  student_ids uuid[];
  current_revision bigint;
  engine_before jsonb;
  accounts_before jsonb;
  original jsonb;
  expected jsonb;
  previous_flag text;
  term_count integer;
  charge_count integer;
  receipt_count integer;
  account_count integer;
begin
  select revision into current_revision
    from private.course_platform_revision where singleton for update;
  if exists(select 1 from private.course_platform_records where kind='audit' and id=correction_id) then
    return;
  end if;
  if current_revision is distinct from 388 then
    raise exception 'Snapshot changed: expected revision 388, found %. Review before retrying.', current_revision;
  end if;
  lock table private.course_platform_records in share row exclusive mode;
  select array_agg(id order by id) into cohort_ids
    from private.course_platform_records where kind='courses' and data->>'name'=any(target_names);
  if cardinality(cohort_ids) is distinct from 3 or (
    select count(distinct data->>'name') from private.course_platform_records
    where kind='courses' and id=any(cohort_ids)
  )<>3 then
    raise exception 'Each requested cohort name must match exactly once';
  end if;
  select array_agg(distinct student_id order by student_id) into student_ids
    from private.course_platform_records where kind='enrollments' and course_id=any(cohort_ids);
  if cardinality(student_ids) is distinct from 9 then
    raise exception 'Student membership changed; expected nine students';
  end if;
  -- Stop rather than relabel a shared receipt, another cohort, or legacy money.
  if exists(select 1 from private.course_platform_records where student_id=any(student_ids)
      and course_id is not null and course_id<>all(cohort_ids))
    or exists(select 1 from private.course_platform_records r
      cross join lateral jsonb_array_elements(r.data->'legs') l
      where r.kind='events' and l->>'studentId'=any(student_ids::text[])
        and (l->>'courseId' is null or l->>'courseId'<>all(cohort_ids)))
    or exists(select 1 from private.course_platform_records r
      cross join lateral jsonb_array_elements(r.data->'legs') l
      where r.kind='events' and exists(select 1 from jsonb_array_elements(r.data->'legs') x
        where x->>'courseId'=any(cohort_ids))
        and (l->>'courseId' is null or l->>'courseId'<>all(cohort_ids)))
    or exists(select 1 from public.class_enrollments e join public.classes c on c.id=e.class_id
      where e.student_id=any(student_ids)
        and (c.course_platform_id is null or c.course_platform_id<>all(cohort_ids)))
    or exists(select 1 from public.payments where student_id=any(student_ids))
    or exists(select 1 from public.cohort_student_billing where student_id=any(student_ids))
    or exists(select 1 from public.student_lesson_charges where student_id=any(student_ids))
    or exists(select 1 from private.deprecated_cohort_batches where course_ids && cohort_ids)
    or exists(select 1 from private.course_platform_records where kind='drafts') then
    raise exception 'Unexpected shared, legacy, deprecated, or draft records; review the migration scope';
  end if;
  if exists(select 1 from private.course_platform_records where course_id=any(cohort_ids)
      and kind in('rates','earnings'))
    or exists(select 1 from private.course_platform_records where course_id=any(cohort_ids)
      and kind in('terms','obligations') and data->>'currency' is distinct from 'RUB')
    or exists(select 1 from private.course_platform_records where course_id=any(cohort_ids)
      and kind='obligations' and data->>'override' is not null)
    or exists(select 1 from private.course_platform_records r where kind='events'
      and exists(select 1 from jsonb_array_elements(r.data->'legs') l where l->>'courseId'=any(cohort_ids))
      and (r.data->>'kind' is distinct from 'receipt' or r.data->>'currency' is distinct from 'RUB'
        or exists(select 1 from jsonb_array_elements(r.data->'legs') l
          where l->>'currency' is distinct from 'RUB')))
    or exists(select 1 from public.billing_accounts where student_id=any(student_ids)
      and (currency is distinct from 'USD' or price_per_lesson is distinct from 0
        or default_lesson_price is distinct from 0 or discounted_lesson_price is distinct from 0)) then
    raise exception 'Financial shape changed; only reviewed RUB student records and unused USD defaults are supported';
  end if;
  perform 1 from public.billing_accounts where student_id=any(student_ids) for update;
  select jsonb_agg(to_jsonb(r) order by kind,id) into engine_before from private.course_platform_records r;
  select jsonb_agg(to_jsonb(b) order by student_id) into accounts_before
    from public.billing_accounts b where student_id=any(student_ids);

  update private.course_platform_records set data=jsonb_set(data,'{currency}','"RUP"')
    where kind='terms' and course_id=any(cohort_ids);
  get diagnostics term_count=row_count;
  update private.course_platform_records set data=jsonb_set(data,'{currency}','"RUP"')
    where kind='obligations' and course_id=any(cohort_ids);
  get diagnostics charge_count=row_count;
  update private.course_platform_records r set data=jsonb_set(
      jsonb_set(r.data,'{currency}','"RUP"'),'{legs}',
      (select jsonb_agg(jsonb_set(l,'{currency}','"RUP"') order by ordinal)
        from jsonb_array_elements(r.data->'legs') with ordinality legs(l,ordinal)))
    where r.kind='events' and exists(select 1 from jsonb_array_elements(r.data->'legs') l
      where l->>'courseId'=any(cohort_ids));
  get diagnostics receipt_count=row_count;
  -- These zero-price legacy defaults have no payments, charges, or other cohorts.
  -- Suppress only the legacy recalculation trigger, preserving paid-through dates.
  previous_flag:=current_setting('aura.course_projection',true);
  perform set_config('aura.course_projection','on',true);
  update public.billing_accounts set currency='RUP' where student_id=any(student_ids);
  get diagnostics account_count=row_count;
  perform set_config('aura.course_projection',coalesce(previous_flag,''),true);
  if (term_count,charge_count,receipt_count,account_count) is distinct from (26,310,15,9) then
    raise exception 'Unexpected affected counts: terms %, charges %, receipts %, student defaults %',
      term_count,charge_count,receipt_count,account_count;
  end if;

  -- Compare every original engine row, including amounts, dates, IDs and audit.
  -- Only the exact currency paths above may differ. Nothing may be added/deleted.
  if (select count(*) from private.course_platform_records)<>jsonb_array_length(engine_before) then
    raise exception 'Engine record count changed';
  end if;
  for original in select value from jsonb_array_elements(engine_before) loop
    expected:=original->'data';
    if original->>'kind' in('terms','obligations') and original->>'course_id'=any(cohort_ids) then
      expected:=jsonb_set(expected,'{currency}','"RUP"');
    elsif original->>'kind'='events' and exists(select 1 from jsonb_array_elements(expected->'legs') l
      where l->>'courseId'=any(cohort_ids)) then
      expected:=jsonb_set(jsonb_set(expected,'{currency}','"RUP"'),'{legs}',
        (select jsonb_agg(jsonb_set(l,'{currency}','"RUP"') order by ordinal)
          from jsonb_array_elements(expected->'legs') with ordinality legs(l,ordinal)));
    end if;
    if (select to_jsonb(r) from private.course_platform_records r
        where kind=original->>'kind' and id=original->>'id')
      is distinct from (original||jsonb_build_object('data',expected)) then
      raise exception 'Unexpected non-currency change to % / %',original->>'kind',original->>'id';
    end if;
  end loop;
  for original in select value from jsonb_array_elements(accounts_before) loop
    if (select to_jsonb(b) from public.billing_accounts b where student_id=(original->>'student_id')::uuid)
      is distinct from jsonb_set(original,'{currency}','"RUP"') then
      raise exception 'Unexpected student default change';
    end if;
  end loop;

  insert into private.course_platform_records(kind,id,data) values('audit',correction_id,
    jsonb_build_object('id',correction_id,'actor','maintenance:codex','at',now(),'command',
      jsonb_build_object('id',correction_id,'type','maintenance.currency_relabel',
        'reason','User-requested RUB to RUP label correction for three named cohorts and their nine students. No conversion or amount changes.',
        'data',jsonb_build_object('cohortIds',cohort_ids,'cohortNames',target_names,'studentIds',student_ids,
          'fromCurrency','RUB','toCurrency','RUP','previousRevision',current_revision,
          'terms',term_count,'charges',charge_count,'receipts',receipt_count,'studentDefaults',account_count,
          'previousCurrencies',(select jsonb_agg(jsonb_build_object('kind',r->>'kind','id',r->>'id',
            'currency',r->'data'->>'currency') order by r->>'kind',r->>'id')
            from jsonb_array_elements(engine_before) r
            where r->>'kind' in('terms','obligations') and r->>'course_id'=any(cohort_ids)
              or r->>'kind'='events' and exists(select 1 from jsonb_array_elements(r->'data'->'legs') l
                where l->>'courseId'=any(cohort_ids))),
          'previousStudentDefaults',(select jsonb_agg(jsonb_build_object('studentId',b->>'student_id',
            'currency',b->>'currency')) from jsonb_array_elements(accounts_before) b),
          'verified','Every existing engine field and student default field is identical except the explicitly changed currency paths.'
        ))));
  update private.course_platform_revision set revision=revision+1 where singleton;
end $$;
