// Diagnostic reproductions for the September 2026 review, NOT desired-behavior tests.
// Runs against disposable PGlite only. Never connects to the hosted database.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const currency = readFileSync("supabase/tests/student_currency_change_test.sql", "utf8");
const schedule = readFileSync("supabase/tests/schedule_changes_test.sql", "utf8");
const currencyRepro = currency.replace("select plan(13);", "select no_plan();").replace(
  "select * from finish();",
  () => `
select is((select charge from public.student_lesson_coverage where lesson_id='e3000000-0000-4000-8000-000000000001'),5::numeric,'REPRO: historical USD debt remains');
select throws_ok($$insert into public.payments(student_id,class_id,amount,currency,description) values
('e1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001',5,'USD','Settle old USD debt')$$,
'P0001','Payment currency must match this cohort billing currency','REPRO: old-currency debt cannot receive a matching receipt');
-- An ordinary lesson edit invokes the same refresh as timetable edits.
update public.lessons set title=title||' reviewed' where id='e3000000-0000-4000-8000-000000000005';
select is((select count(*) from public.student_lesson_charges where starts_at>'2090-01-01' and currency='GBP'),3::bigint,'REPRO: editing a lesson expands next-two currency scope to all three unlocked lessons');
select * from finish();`,
);

const scheduleRepro =
  schedule.split("-- Use the public preview/save contract")[0] +
  `
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.set_cohort_dates('d2000000-0000-4000-8000-000000000001','2099-01-01','2099-01-31');
create temporary table request(change jsonb, token text);
insert into request(change) values (jsonb_build_object('kind','create','class_id','d2000000-0000-4000-8000-000000000001',
  'class_subject_id','d4000000-0000-4000-8000-000000000001','teaching_assignment_id','d5000000-0000-4000-8000-000000000001',
  'day_of_week',3,'starts_at','17:00','duration_minutes',60,'timezone','Asia/Dubai',
  'effective_from','2099-01-01','effective_until',null,'repeat_weeks',1,'paused',false,'historical',false,'reason','Initial Wednesday plan'));
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,gen_random_uuid(),token) from request;
select is((select count(*) from public.lessons),4::bigint,'Baseline: four Wednesday lessons');
create temporary table original as select id,occurrence_on from public.lessons;
update request set change=change||'{"kind":"change","day_of_week":1,"effective_from":"2099-01-07","reason":"Switch to Mondays from Wednesday January 7"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select ok((select exists(select 1 from jsonb_array_elements(public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->'rows') r
  where (r->>'starts_at')::timestamptz < '2099-01-07 00:00+04'::timestamptz) from request),'REPRO: preview moves an occurrence before the selected effective date');
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,gen_random_uuid(),token) from request;
select is((select starts_at from public.lessons where occurrence_on='2099-01-07'),'2099-01-05 13:00Z'::timestamptz,'REPRO: from January 7 saves a lesson on January 5');
select is((select count(*) from public.lessons l join original o using(id)),4::bigint,'Existing occurrence IDs are preserved');

-- After changing Wednesday to Monday, a later time edit uses original Wednesdays.
update request set change=change||'{"starts_at":"19:00","effective_from":"2099-01-13","reason":"Later time from Tuesday January 13"}'::jsonb;
update request set token=public.preview_schedule_change('d6000000-0000-4000-8000-000000000001',change)->>'token';
select public.save_schedule_change('d6000000-0000-4000-8000-000000000001',change,gen_random_uuid(),token) from request;
select is((select starts_at from public.lessons where occurrence_on='2099-01-14'),'2099-01-12 15:00Z'::timestamptz,'REPRO: later edit from Tuesday also changes the preceding actual Monday');
reset role;
select private.sync_cohort_schedule('d2000000-0000-4000-8000-000000000001');
select is((select starts_at from public.lessons where occurrence_on='2099-01-07'),'2099-01-05 13:00Z'::timestamptz,'REPRO: out-of-range move persists after regeneration');
select * from finish();
rollback;
`;

const draftRepro =
  currency.split("-- A second refresh")[0].replace("select plan(13);", "select no_plan();") +
  `
update public.classes set status='draft' where id='e2000000-0000-4000-8000-000000000001';
reset role;
select private.refresh_student_billing('e1000000-0000-4000-8000-000000000002');
select is((select count(*) from public.student_lesson_coverage where coverage_status='unpaid'),5::bigint,'REPRO: a draft cohort retains five billable lessons');
set local role authenticated;
insert into public.payments(student_id,class_id,amount,currency,description) values
('e1000000-0000-4000-8000-000000000002','e2000000-0000-4000-8000-000000000001',25,'USD','All five lessons paid');
select is((select count(*) from public.student_lesson_coverage where coverage_status='paid'),5::bigint,'Baseline: all five lessons are fully paid');
reset role;
select private.generate_payment_reminders('2099-01-30 10:00+04','e1000000-0000-4000-8000-000000000002');
select is((select count(*) from public.notifications where kind='payment' and resolved_at is null),1::bigint,'REPRO: fully paid draft cohort gets a payment reminder without any uncovered lesson');
select * from finish();
rollback;
`;

const directory = mkdtempSync(join(tmpdir(), "aura-cohort-review-"));
try {
  const files = Object.entries({
    currency: currencyRepro,
    schedule: scheduleRepro,
    draft: draftRepro,
  }).map(([name, sql]) => {
    const file = join(directory, name + ".sql");
    writeFileSync(file, sql);
    return file;
  });
  console.log(
    "These assertions confirm current defects; passing does not mean the defects are fixed.",
  );
  const result = spawnSync(process.execPath, ["scripts/test-database.mjs", ...files], {
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
