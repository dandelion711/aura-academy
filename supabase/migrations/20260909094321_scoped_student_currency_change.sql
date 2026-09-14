create function public.save_scoped_cohort_student_billing(
  p_class uuid,
  p_student uuid,
  p_default numeric,
  p_discounted numeric,
  p_currency text,
  p_scope text,
  p_lesson_count integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.cohort_student_billing;
  target_lessons uuid[] := array[]::uuid[];
  changed_lessons integer := 0;
  coverage_date date;
begin
  if private.current_user_role() is distinct from 'admin' then
    raise exception 'Only administrators can change cohort billing';
  end if;
  if p_default is null or p_default <= 0
    or p_discounted is null or p_discounted < 0 or p_discounted > p_default
    or p_currency is null or length(btrim(p_currency)) = 0 then
    raise exception 'Enter valid cohort lesson prices and currency';
  end if;
  if p_scope not in ('future', 'next_lessons') then
    raise exception 'Choose how the currency change should apply';
  end if;
  if p_scope = 'next_lessons' and (p_lesson_count is null or p_lesson_count <= 0) then
    raise exception 'Enter a positive number of lessons';
  end if;

  perform 1 from public.billing_accounts where student_id = p_student for update;
  select * into b from public.cohort_student_billing
  where student_id = p_student and class_id = p_class
  for update;
  if not found then
    raise exception 'Student is not enrolled in this cohort';
  end if;

  -- Synchronize the ledger and lock past/funded snapshots before selecting scope.
  perform private.refresh_student_billing(p_student);

  if lower(trim(b.currency)) = lower(trim(p_currency)) then
    update public.cohort_student_billing
    set default_lesson_price = p_default,
        discounted_lesson_price = p_discounted,
        currency = btrim(p_currency),
        inherits_legacy = false,
        updated_at = now()
    where student_id = p_student and class_id = p_class;
    perform private.refresh_student_billing(p_student);
    return jsonb_build_object('lessons_updated', 0, 'payments_updated', 0);
  end if;

  perform 1 from public.payments
  where student_id = p_student and class_id = p_class
  for update;
  perform 1 from public.student_lesson_charges
  where student_id = p_student and class_id = p_class
  for update;

  if p_scope = 'next_lessons' then
    select coalesce(array_agg(lesson_id order by starts_at, lesson_id), array[]::uuid[])
    into target_lessons
    from (
      select c.lesson_id, c.starts_at
      from public.student_lesson_charges c
      where c.student_id = p_student and c.class_id = p_class
        and c.starts_at > now() and not c.price_locked
        and not c.cancelled and not c.excused
      order by c.starts_at, c.lesson_id
      limit p_lesson_count
    ) selected;
  end if;

  update public.cohort_student_billing
  set default_lesson_price = p_default,
      discounted_lesson_price = p_discounted,
      currency = btrim(p_currency),
      inherits_legacy = false,
      updated_at = now()
  where student_id = p_student and class_id = p_class;

  update public.student_lesson_charges c
  set lesson_price = p_discounted,
      currency = btrim(p_currency)
  where c.student_id = p_student and c.class_id = p_class
    and c.starts_at > now() and not c.price_locked
    and not c.cancelled and not c.excused
    and (p_scope = 'future' or c.lesson_id = any(target_lessons))
    and (c.lesson_price is distinct from p_discounted
      or lower(trim(c.currency)) <> lower(trim(p_currency)));
  get diagnostics changed_lessons = row_count;

  -- Recalculate coverage without broadening a next-lessons selection.
  update public.cohort_student_billing cb
  set paid_through = greatest(cb.opening_paid_through, (
      select max((v.starts_at at time zone 'Asia/Dubai')::date)
      from public.student_lesson_coverage v
      where v.student_id = p_student and v.class_id = cb.class_id
        and v.coverage_status = 'paid'
        and not exists (
          select 1 from public.student_lesson_coverage u
          where u.student_id = p_student and u.class_id = cb.class_id
            and u.coverage_status in ('unpaid', 'partial', 'price_not_set')
            and (u.starts_at at time zone 'Asia/Dubai')::date
              <= (v.starts_at at time zone 'Asia/Dubai')::date
        )
  )), updated_at = now()
  where cb.student_id = p_student;

  select case when count(*) = count(cb.paid_through) then min(cb.paid_through) end
  into coverage_date
  from public.cohort_student_billing cb
  join public.class_enrollments e using(class_id, student_id)
  where cb.student_id = p_student
    and ((e.status = 'active' and e.left_at is null) or not exists (
      select 1 from public.class_enrollments active_e
      where active_e.student_id = p_student
        and active_e.status = 'active' and active_e.left_at is null
    ));
  update public.billing_accounts
  set paid_through = coverage_date, updated_at = now()
  where student_id = p_student and paid_through is distinct from coverage_date;

  return jsonb_build_object(
    'lessons_updated', changed_lessons,
    'payments_updated', 0
  );
end
$$;

revoke all on function public.save_scoped_cohort_student_billing(uuid, uuid, numeric, numeric, text, text, integer)
from public, anon;
grant execute on function public.save_scoped_cohort_student_billing(uuid, uuid, numeric, numeric, text, text, integer)
to authenticated;

-- Existing clients retain the safe future-lessons behavior.
create or replace function public.save_cohort_student_billing(
  p_class uuid,
  p_student uuid,
  p_default numeric,
  p_discounted numeric,
  p_currency text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.save_scoped_cohort_student_billing(
    p_class, p_student, p_default, p_discounted, p_currency, 'future', null
  );
end
$$;

revoke all on function public.save_cohort_student_billing(uuid, uuid, numeric, numeric, text)
from public, anon;
grant execute on function public.save_cohort_student_billing(uuid, uuid, numeric, numeric, text)
to authenticated;
