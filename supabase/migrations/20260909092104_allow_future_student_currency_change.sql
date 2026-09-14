-- Historical lesson charges are immutable snapshots, so changing the cohort's
-- billing currency does not need to relabel them. Only recorded receipts make
-- a currency change ambiguous: those receipts must continue funding charges
-- in their original currency.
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
declare
  b public.cohort_student_billing;
begin
  if private.current_user_role() is distinct from 'admin' then
    raise exception 'Only administrators can change cohort billing';
  end if;
  if p_default is null or p_default <= 0
    or p_discounted is null or p_discounted < 0 or p_discounted > p_default
    or p_currency is null or length(btrim(p_currency)) = 0 then
    raise exception 'Enter valid cohort lesson prices and currency';
  end if;

  perform 1 from public.billing_accounts where student_id = p_student for update;
  select * into b from public.cohort_student_billing
  where student_id = p_student and class_id = p_class
  for update;
  if not found then
    raise exception 'Student is not enrolled in this cohort';
  end if;

  if lower(trim(b.currency)) <> lower(trim(p_currency))
    and exists (
      select 1 from public.payments
      where student_id = p_student and class_id = p_class
    ) then
    raise exception 'Cannot change cohort currency after payments have been recorded';
  end if;

  update public.cohort_student_billing
  set default_lesson_price = p_default,
      discounted_lesson_price = p_discounted,
      currency = btrim(p_currency),
      inherits_legacy = false,
      updated_at = now()
  where student_id = p_student and class_id = p_class;

  perform private.refresh_student_billing(p_student);
end
$$;

revoke all on function public.save_cohort_student_billing(uuid, uuid, numeric, numeric, text)
from public, anon;
grant execute on function public.save_cohort_student_billing(uuid, uuid, numeric, numeric, text)
to authenticated;
