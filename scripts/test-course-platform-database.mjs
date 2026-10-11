import { emptyState, execute } from "../src/lib/course-platform/domain.ts";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const admin = "f1000000-0000-4000-8000-000000000001",
  student = "f1000000-0000-4000-8000-000000000002",
  teacher = "f1000000-0000-4000-8000-000000000003",
  lateStudent = "f1000000-0000-4000-8000-000000000004";
let n = 0;
const command = (type, data = {}, courseId = "integration") => ({
  id: `db-${++n}`,
  type,
  data,
  courseId,
  reason: "Database integration test",
});
const commands = [
  command("course.create", {
    id: "integration",
    name: "Integration cohort",
    start: "2026-10-01",
    end: "2026-10-31",
    subjects: [{ id: "math", name: "Integration mathematics" }],
  }),
  command("plan.set", {
    subjectId: "math",
    from: "2026-10-01",
    days: [1],
    time: "12:00",
    minutes: 60,
    teachers: [teacher],
  }),
  command("enrollment.set", { studentId: student, from: "2026-10-01" }),
  command("enrollment.set", { studentId: lateStudent, from: "2026-10-15", until: "2026-10-27" }),
  command("tuition.set", { from: "2026-10-01", amount: 10000, currency: "AED" }),
  command("rate.set", { teacherId: teacher, from: "2026-10-01", amount: 5000, currency: "AED" }),
  command("course.status", { status: "active" }),
  command("receipt.record", {
    studentId: student,
    amount: 15000,
    currency: "AED",
    date: "2026-09-01",
  }),
];
commands[0].courseId = undefined;
const state = execute(
  emptyState(),
  commands,
  { id: admin, role: "admin", active: true },
  "2026-09-01T00:00:00.000Z",
  0,
);
const discountedState = execute(
  state,
  [
    command("tuition.set", {
      from: "2026-10-01",
      studentId: student,
      discountedAmount: 8960,
      currency: "AED",
    }),
  ],
  { id: admin, role: "admin", active: true },
  "2026-09-01T00:00:00.000Z",
  state.revision,
);
const monthlyState = execute(
  state,
  [
    command("tuition.convert", {
      from: "2026-10-01",
      ids: state.obligations.filter((o) => o.active).map((o) => o.id),
      basis: "month",
      amount: 10000,
      currency: "AED",
      releaseCommitments: true,
    }),
  ],
  { id: admin, role: "admin", active: true },
  "2026-09-01T00:00:00.000Z",
  state.revision,
);
const attendanceState = execute(
  monthlyState,
  [command("session.attendance", { id: state.sessions[0].id, studentId: student, status: "late" })],
  { id: teacher, role: "teacher", active: true },
  "2026-09-01T00:00:00.000Z",
  monthlyState.revision,
);
const replacedState = execute(
  attendanceState,
  // Attendance completes the first lesson; replacement needs a still-planned lesson.
  [command("session.cancel_replace", { id: state.sessions[1].id })],
  { id: teacher, role: "teacher", active: true },
  "2026-09-01T00:00:00.000Z",
  attendanceState.revision,
);
const cancelledState = execute(
  state,
  [command("session.cancel", { id: state.sessions[0].id })],
  { id: teacher, role: "teacher", active: true },
  "2026-09-01T00:00:00.000Z",
  state.revision,
);
const movedState = execute(
  state,
  [command("session.reschedule", { id: state.sessions[0].id, date: "2026-10-06", time: "14:30" })],
  { id: teacher, role: "teacher", active: true },
  "2026-09-01T00:00:00.000Z",
  state.revision,
);
const sqlString = (x) => `'${String(x).replaceAll("'", "''")}'`;
const changedBeginningState = execute(
  state,
  [command("course.edit", { start: "2026-08-31", historical: true })],
  { id: admin, role: "admin", active: true },
  "2026-09-01T00:00:00.000Z",
  state.revision,
);
const newOpening = changedBeginningState.sessions.find((l) => l.date === "2026-08-31");
const json = sqlString(JSON.stringify(state));
const bad = structuredClone(state);
bad.revision = 2;
bad.events[0].amount++;
const broken = structuredClone(state);
broken.revision = 2;
broken.courses[0].name = null;
const temp = mkdtempSync(join(tmpdir(), "aura-course-db-"));
const path = join(temp, "integration.sql");
writeFileSync(
  path,
  `begin;
select no_plan();
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
('${admin}','course-admin@example.invalid','{"role":"admin"}','{"full_name":"Course admin"}'),
('${student}','course-student@example.invalid','{"role":"student"}','{"full_name":"Course student"}'),
('${teacher}','course-teacher@example.invalid','{"role":"teacher"}','{"full_name":"Course teacher"}'),
('${lateStudent}','course-late@example.invalid','{"role":"student"}','{"full_name":"Late student"}');
update public.profiles set status='active' where id in ('${admin}','${student}','${teacher}','${lateStudent}');
select is(public.course_platform_commit('${admin}',0,${json}::jsonb),1::bigint,'Actual engine state commits atomically');
select is((public.course_platform_snapshot()->>'revision')::integer,1,'Reload returns saved revision');
select is((select count(*)::integer from public.lessons l join public.classes c on c.id=l.class_id where c.course_platform_id='integration'),4,'Projection exposes all four physical lessons');
select is(public.course_portal_identities(array['integration'])->>'integration',private.course_platform_uuid('integration')::text,'Portal mapping matches relational cohort identity');
select is(public.course_portal_identities(array[]::text[]),'{}'::jsonb,'Empty portal mapping is supported');
select ok(not has_function_privilege('authenticated','public.course_portal_identities(text[])','execute'),'Client cannot bypass filtered identity mapping');
select ok(has_function_privilege('service_role','public.course_portal_identities(text[])','execute'),'Authenticated edge service can resolve identities');
select is((select count(*)::integer from public.lesson_homework h join public.lessons l on l.id=h.lesson_id join public.classes c on c.id=l.class_id where c.course_platform_id='integration' and h.student_id='${student}'),4,'Homework links remain connected');
select is((select count(*)::integer from public.student_lesson_charges where student_id='${student}'),0,'Projection does not create duplicate legacy billing');
select is((select count(*)::integer from public.lesson_homework where student_id='${lateStudent}'),2,'Each learner homework follows their own enrollment dates');
savepoint discounted_price;
select is(public.course_platform_commit('${admin}',1,${sqlString(JSON.stringify(discountedState))}::jsonb),2::bigint,'Exact student pricing commits atomically');
select is((select (t->>'amount')::integer from jsonb_array_elements(public.course_platform_snapshot()->'terms') t where t->>'studentId'='${student}'),10000,'Reload retains the full cohort price');
select is((select (t->>'discountedAmount')::integer from jsonb_array_elements(public.course_platform_snapshot()->'terms') t where t->>'studentId'='${student}'),8960,'Reload retains the exact student price instead of a percentage');
select is((select min((data->>'amount')::integer) from private.course_platform_records where kind='obligations' and data->>'studentId'='${student}' and data->>'date'>='2026-10-19' and data->>'active'='true'),8960,'Unfunded purchases bill the exact student price');
rollback to savepoint discounted_price;
savepoint beginning_change;
select is(public.course_platform_commit('${admin}',1,${sqlString(JSON.stringify(changedBeginningState))}::jsonb),2::bigint,'Beginning-date correction commits all rules atomically');
select is((select starts_on::text from public.classes where course_platform_id='integration'),'2026-08-31','Relational cohort beginning follows the correction');
select is((select enrolled_at::date::text from public.class_enrollments where class_id=private.course_platform_uuid('integration') and student_id='${student}'),'2026-08-31','Relational opening enrollment follows the correction');
select is((select enrolled_at::date::text from public.class_enrollments where class_id=private.course_platform_uuid('integration') and student_id='${lateStudent}'),'2026-10-15','Explicit late join retains its date');
select ok(not exists(select 1 from private.course_platform_records where course_id='integration' and kind in ('plans','terms','rates') and data->>'from'<>'2026-08-31'),'Opening timetable, tuition and teacher-rate dates survive reload');
select is((select data->>'anchor' from private.course_platform_records where kind='plans' and course_id='integration'),'2026-08-31','Recurrence anchor follows the beginning');
select is((select status::text from public.lessons where id=private.course_platform_uuid('${newOpening.id}')),'scheduled','New historical lesson projects as scheduled, without claiming delivery');
select is((select count(*)::integer from public.lesson_homework where lesson_id=private.course_platform_uuid('${newOpening.id}') and student_id='${student}'),1,'New historical lesson receives its student homework record');
select is((select count(*)::integer from private.course_platform_records where kind='obligations' and data->'sessionIds' ? '${newOpening.id}' and data->>'active'='true'),1,'New historical lesson receives tuition');
select is((select count(*)::integer from private.course_platform_records where kind='earnings' and data->>'sessionId'='${newOpening.id}'),1,'New historical lesson receives teacher compensation');
select is(public.course_platform_snapshot()->'events',${json}::jsonb->'events','Beginning changes retain settled receipts exactly');
rollback to savepoint beginning_change;
select private.refresh_student_billing('${student}');
select is((select count(*)::integer from public.student_lesson_charges where student_id='${student}'),0,'Legacy cron cannot create a second ledger');
select throws_ok(${sqlString(`select public.course_platform_commit('${admin}',0,${json}::jsonb)`)},'P0001','The course or financial data changed. Refresh the preview; your draft is retained','Stale commit fails under database lock');
select throws_ok(${sqlString(`select public.course_platform_commit('${admin}',1,${sqlString(JSON.stringify(bad))}::jsonb)`)},'P0001','Settled financial and audit events are immutable','Database retains original settled event');
select is((public.course_platform_snapshot()->>'revision')::integer,1,'Failed commit leaves revision unchanged');
select throws_ok(${sqlString(`select public.course_platform_commit('${admin}',1,${sqlString(JSON.stringify(broken))}::jsonb)`)},'23502','null value in column "name" of relation "classes" violates not-null constraint','Projection failure rolls back authoritative changes');
select is(public.course_platform_snapshot()->'courses'->0->>'name','Integration cohort','Failed projection retains authoritative cohort');
select public.course_platform_draft('${admin}','draft',1,'[]');
select is((public.course_platform_snapshot()->>'revision')::integer,1,'Draft does not change published revision');
select is((select count(*)::integer from private.course_platform_records where kind='drafts'),1,'Draft persists independently');
select public.course_platform_draft('${admin}','draft',1,'[]',true);
select is((select count(*)::integer from private.course_platform_records where kind='drafts'),0,'Draft deletion removes the saved draft');
select is((public.course_platform_snapshot()->>'revision')::integer,1,'Draft deletion does not change published revision');
select set_config('request.jwt.claim.sub','${admin}',true);
set local role authenticated;
select throws_ok('select public.course_platform_snapshot()','42501','permission denied for function course_platform_snapshot','Client cannot read the private unfiltered snapshot');
select throws_ok('select * from private.course_platform_records','42501','permission denied for table course_platform_records','Client cannot bypass filtered edge access');
select throws_ok('update public.classes set name=''Bypass'' where course_platform_id=''integration''','P0001','Edit this cohort through the course workspace so its timetable and finances stay synchronized','Old editor cannot bypass command review');
reset role;
select throws_ok('delete from public.profiles where id=''${student}''','P0001','This account has course history. Deactivate it instead.','Student financial history prevents account deletion');
savepoint teacher_change;
select is(public.course_platform_commit('${teacher}',1,${sqlString(JSON.stringify(cancelledState))}::jsonb),2::bigint,'Teacher complete cancellation commits atomically');
select is((select status::text from public.lessons where id=private.course_platform_uuid('${state.sessions[0].id}')),'cancelled','Complete cancellation projects original record');
select is((select count(*) from public.lessons where class_id=private.course_platform_uuid('integration')),4::bigint,'Complete cancellation projects no replacement');
rollback to savepoint teacher_change;
select is(public.course_platform_commit('${teacher}',1,${sqlString(JSON.stringify(movedState))}::jsonb),2::bigint,'Teacher date change commits atomically');
select is((select starts_at from public.lessons where id=private.course_platform_uuid('${state.sessions[0].id}')),'2026-10-06 10:30Z'::timestamptz,'Date change projects cohort timezone correctly');
select is((select count(*) from public.lessons where class_id=private.course_platform_uuid('integration')),4::bigint,'Date change retains all four identities');
rollback to savepoint teacher_change;
select is(public.course_platform_commit('${admin}',1,${sqlString(JSON.stringify(monthlyState))}::jsonb),2::bigint,'Monthly conversion commits through the same transaction');
select is((select count(*)::integer from private.course_platform_records where kind='obligations' and data->>'basis'='month' and (data->>'active')::boolean),2,'Monthly subscriptions persist independently for both learners');
select is(public.course_platform_commit('${teacher}',2,${sqlString(JSON.stringify(attendanceState))}::jsonb),3::bigint,'Teacher can commit engine attendance');
select is((select status::text from public.attendance where lesson_id=private.course_platform_uuid('${state.sessions[0].id}') and student_id='${student}'),'late','Late status projects into existing teaching tools');
select is(public.course_platform_commit('${teacher}',3,${sqlString(JSON.stringify(replacedState))}::jsonb),4::bigint,'Teacher can commit a constrained automatic replacement');
select is((select status::text from public.lessons where id=private.course_platform_uuid('${state.sessions[1].id}')),'cancelled','Cancellation is projected in the same transaction');
select is((select count(*)::integer from public.student_lesson_charges where student_id='${student}'),0,'Teacher writes do not revive the legacy ledger');
select is((select data->'billingPeriod'->>'until' from private.course_platform_records where kind='obligations' and data->>'basis'='month' limit 1),'2026-11-01','Monthly period survives database reload');
rollback;
`,
);
try {
  const result = spawnSync(process.execPath, ["scripts/test-database.mjs", path], {
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
