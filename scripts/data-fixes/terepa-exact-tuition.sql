-- Requested correction: Terepa Anastasija, RUB 300 standard / RUB 245 per lesson.
-- Starts 11 October 2026. Existing committed charges and receipts are preserved.
-- Uses an exact legacy-compatible amount so deployed older engines also charge 245.
do $$
declare
  old_id constant text := '668fe8ae-eb98-4f7d-bae0-3b01b88388b0/tuition/39e4f72d-a354-45e4-afaf-6654bede8ddc';
  new_id constant text := 'terepa-exact-price-2026-10-11';
  learner constant uuid := '39e4f72d-a354-45e4-afaf-6654bede8ddc';
  class_id constant text := '668fe8ae-eb98-4f7d-bae0-3b01b88388b0';
  effective constant text := '2026-10-11';
  old_term jsonb;
  new_term jsonb;
  changed integer;
begin
  perform 1 from private.course_platform_revision where singleton for update;
  if exists(select 1 from private.course_platform_records where kind='audit' and id=new_id) then
    return;
  end if;
  if exists(select 1 from private.course_platform_revision where singleton and closed_through >= effective::date) then
    raise exception 'Correction date is in a closed accounting period';
  end if;
  select data into old_term from private.course_platform_records
    where kind='terms' and id=old_id and student_id=learner for update;
  if old_term is null or not old_term @> jsonb_build_object(
    'courseId',class_id,'currency','RUB','amount',30000,'percentOff',1833,
    'fixedOff',0,'basis','lesson','until',null
  ) or old_term ? 'discountedAmount' then
    raise exception 'Agreement changed; review the current price before retrying';
  end if;
  new_term := old_term || jsonb_build_object(
    'id',new_id,'from',effective,'amount',24500,'percentOff',0,'fixedOff',0
  );
  update private.course_platform_records
    set data = data || jsonb_build_object('until',effective)
    where kind='terms' and id=old_id;
  insert into private.course_platform_records(kind,id,course_id,student_id,data)
    values('terms',new_id,class_id,learner,new_term);
  update private.course_platform_records
    set data = data || jsonb_build_object('amount',24500,'termId',new_id)
    where kind='obligations' and student_id=learner and course_id=class_id
      and data->>'termId'=old_id and data->>'date'>=effective
      and data->>'committed'='false' and data->>'amount'='24501'
      and data->>'override' is null and data->>'invoice' is null;
  get diagnostics changed = row_count;
  insert into private.course_platform_records(kind,id,course_id,student_id,data)
    values('audit',new_id,class_id,learner,jsonb_build_object(
      'id',new_id,'actor','maintenance:codex','at',now(),
      'command',jsonb_build_object(
        'id',new_id,'type','tuition.set','courseId',class_id,
        'reason','User-requested exact RUB 245 lesson price; replace the rounded percentage agreement prospectively.',
        'data',jsonb_build_object('studentId',learner,'from',effective,'amount',24500,'currency','RUB','basis','lesson'),
        'previousTerm',old_term,'updatedUncommittedCharges',changed
      )
    ));
  update private.course_platform_revision set revision=revision+1 where singleton;
end $$;
