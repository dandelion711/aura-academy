-- Percentages are read-only labels calculated from the actual stored prices.
-- Preserve prices and booked charges; change only the rounding of the label.
alter table public.billing_accounts drop column discount_percent;
alter table public.billing_accounts add column discount_percent numeric(5,2)
generated always as (
  case when default_lesson_price <= 0 then 0
  else least(100, greatest(0, round((default_lesson_price - discounted_lesson_price) * 100 / default_lesson_price))) end
) stored;

alter table public.cohort_student_billing drop column discount_percent;
alter table public.cohort_student_billing add column discount_percent numeric(5,2)
generated always as (
  case when default_lesson_price <= 0 then 0
  else least(100, greatest(0, round((default_lesson_price - discounted_lesson_price) * 100 / default_lesson_price))) end
) stored;
