// Real course-engine snapshots round-trip through isolated PostgreSQL and projections.
import { emptyState, execute, addDays } from "../src/lib/course-platform/domain.ts";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const admin = "fc000000-0000-4000-8000-000000000001";
const teacher = "fc000000-0000-4000-8000-000000000002";
const student = "fc000000-0000-4000-8000-000000000003";
const unrelated = "fc000000-0000-4000-8000-000000000004";
const now = new Date().toISOString();
const today = now.slice(0, 10),
  start = addDays(today, -40),
  end = addDays(today, -2);
const before = `${addDays(start, -1)}T00:00:00Z`;
let n = 0;
const command = (type, data = {}) => ({
  id: `finished-db-${++n}`,
  type,
  data,
  courseId: type === "course.create" ? undefined : "finished-db",
  reason: "Finished cohort integration",
});
const actor = { id: admin, role: "admin", active: true };
const initial = execute(
  emptyState(),
  [
    command("course.create", {
      id: "finished-db",
      name: "Finish and wrap up",
      start,
      end,
      timezone: "UTC",
      subjects: [{ id: "english", name: "Finished English" }],
    }),
    command("plan.set", {
      subjectId: "english",
      from: start,
      until: end,
      days: [1],
      time: "12:00",
      minutes: 60,
      teachers: [teacher],
    }),
    command("enrollment.set", { studentId: student, from: start, until: end }),
    command("tuition.set", { from: start, amount: 10000, currency: "AED" }),
    command("rate.set", { teacherId: teacher, from: start, amount: 5000, currency: "AED" }),
    command("course.status", { status: "active" }),
    command("receipt.record", {
      studentId: student,
      amount: 15000,
      currency: "AED",
      date: before.slice(0, 10),
    }),
  ],
  actor,
  before,
  0,
);
initial.sessions[0].status = "delivered";
const protectedIds = new Set([initial.sessions[1].id]);
const invalidDeletion = structuredClone(initial);
invalidDeletion.revision++;
invalidDeletion.sessions.pop();
const finished = execute(
  initial,
  [command("course.status", { status: "finished" })],
  actor,
  now,
  initial.revision,
  protectedIds,
);
const receipt = command("receipt.record", {
  studentId: student,
  amount: 2500,
  currency: "AED",
  date: today,
  status: "settled",
  reference: "Final payment",
});
const paid = execute(
  finished,
  [receipt],
  { id: teacher, role: "teacher", active: true },
  now,
  finished.revision,
);
const reopened = execute(
  paid,
  [command("course.status", { status: "active" })],
  actor,
  now,
  paid.revision,
);
const monthlyId = "finish-monthly-db";
const monthlyCommands = [
  command("course.create", {
    id: monthlyId,
    name: "Monthly cleanup",
    start: today,
    timezone: "UTC",
  }),
  command("enrollment.set", { studentId: student, from: today }),
  command("tuition.set", { from: today, amount: 10000, currency: "AED", basis: "month" }),
  command("course.status", { status: "active" }),
].map((c) => ({ ...c, courseId: c.type === "course.create" ? undefined : monthlyId }));
const monthly = execute(reopened, monthlyCommands, actor, now, reopened.revision);
const monthlyFinished = execute(
  monthly,
  [{ ...command("course.status", { status: "finished" }), courseId: monthlyId }],
  actor,
  now,
  monthly.revision,
);
const json = (value) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;
const directory = mkdtempSync(join(tmpdir(), "aura-finished-db-"));
const file = join(directory, "finished.sql");
writeFileSync(
  file,
  `begin;
select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('${admin}','finished-admin@example.invalid',now(),'{"role":"admin"}','{}'),
('${teacher}','finished-teacher@example.invalid',now(),'{"role":"teacher"}','{}'),
('${student}','finished-student@example.invalid',now(),'{"role":"student"}','{}'),
('${unrelated}','finished-other@example.invalid',now(),'{"role":"teacher"}','{}');
update public.profiles set status='active' where id in ('${admin}','${teacher}','${student}','${unrelated}');
select set_config('request.jwt.claim.sub','${admin}',true);
select is(public.course_platform_commit('${admin}',0,${json(initial)}),1::bigint,'Active snapshot persists');
select throws_ok('select public.course_platform_commit(''${admin}'',1,${json(invalidDeletion).replaceAll("'", "''")})','P0001','Historical records cannot be deleted','Removing history without a finish remains prohibited');
update public.lesson_homework set updated_by='${teacher}',note='Recorded work' where lesson_id=private.course_platform_uuid('${initial.sessions[1].id}');
select is(cardinality(public.course_finish_protected_lessons(array['finished-db'])),2,'Learning evidence lookup protects delivery and marked homework');
savepoint homework_race;
update public.lesson_homework set updated_by='${teacher}',note='New work after review' where lesson_id=private.course_platform_uuid('${initial.sessions[2].id}');
select throws_ok('select public.course_platform_commit(''${admin}'',1,${json(finished).replaceAll("'", "''")})','P0001','Lesson history changed. Review the finished cohort cleanup again','A new homework marking invalidates cleanup atomically');
rollback to homework_race;
savepoint financial_race;
update private.course_platform_records set data=jsonb_set(data,'{invoice}','"Final agreed invoice"'::jsonb) where kind='obligations' and data->'sessionIds' ? '${initial.sessions[2].id}';
select throws_ok('select public.course_platform_commit(''${admin}'',1,${json(finished).replaceAll("'", "''")})','P0001','Lesson history changed. Review the finished cohort cleanup again','Invoiced charges cannot be pruned');
rollback to financial_race;
update private.course_platform_records set data=jsonb_set(data,'{paid}','100'::jsonb) where kind='earnings' and data->>'sessionId'='${initial.sessions[2].id}';
select throws_ok('select public.course_platform_commit(''${admin}'',1,${json(finished).replaceAll("'", "''")})','P0001','Lesson history changed. Review the finished cohort cleanup again','Teacher payouts cannot be pruned');
rollback to financial_race;
update private.course_platform_revision set closed_through='${initial.sessions[2].date}'::date;
select throws_ok('select public.course_platform_commit(''${admin}'',1,${json(finished).replaceAll("'", "''")})','P0001','Lesson history changed. Review the finished cohort cleanup again','Closed-period charges cannot be pruned');
rollback to financial_race;
select is(public.course_platform_commit('${admin}',1,${json(finished)}),2::bigint,'Finished snapshot persists');
select is((select count(*)::integer from private.course_platform_records where kind='sessions'),${finished.sessions.length},'Unused private source sessions are erased');
select is((select count(*)::integer from private.course_platform_records where kind='earnings'),${finished.earnings.length},'Unused payroll forecasts are removed without dangling references');
select ok(not has_function_privilege('authenticated','public.course_finish_protected_lessons(text[])','execute'),'Protected-history lookup is restricted to the backend');
select ok(not exists(select 1 from private.course_platform_records r where r.kind='obligations' and exists(select 1 from jsonb_array_elements_text(r.data->'sessionIds') as links(session_id) where not exists(select 1 from private.course_platform_records l where l.kind='sessions' and l.id=links.session_id))),'Remaining charges have no dangling lesson links');
select is((select count(*)::integer from public.lessons where class_id=private.course_platform_uuid('finished-db')),${finished.sessions.length},'Relational placeholders are deleted together with source records');
set constraints check_finished_cohort_lessons immediate;
select is((select status::text from public.classes where course_platform_id='finished-db'),'finished','Relational cohort carries finished status');
select ok(not (select is_active from public.classes where course_platform_id='finished-db'),'Finished cohort is inactive in legacy active queries');
select is((select data->>'status' from private.course_platform_records where kind='courses' and id='finished-db'),'finished','Reload preserves finished lifecycle');
select is((select count(*)::integer from public.lessons where class_id=private.course_platform_uuid('finished-db')),${finished.sessions.length},'Lesson history survives finishing');
select is((select count(*)::integer from public.lesson_homework where student_id='${student}'),${finished.sessions.length},'Homework history survives finishing');
select is((select data->>'amount' from private.course_platform_records where kind='events' limit 1),'15000','Original receipt survives finishing');
select set_config('request.jwt.claim.sub','${student}',true);
set local role authenticated;
select is((select count(*)::integer from public.lessons l join public.classes c on c.id=l.class_id where c.course_platform_id='finished-db'),${finished.sessions.length},'Student RLS retains access to finished lesson history');
select is((select count(*)::integer from public.lesson_homework where student_id='${student}'),${finished.sessions.length},'Student RLS retains finished homework');
reset role;
select set_config('request.jwt.claim.sub','${admin}',true);
select ok(private.teacher_cohort_command_allowed('${teacher}',${json(receipt)},'[]'::jsonb),'Former teacher may collect final payment after dated teaching ends');
select ok(not private.teacher_cohort_command_allowed('${unrelated}',${json(receipt)},'[]'::jsonb),'Unrelated teacher cannot collect payment');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json(command("plan.set", {}))},'[]'::jsonb),'Finished timetable edits remain blocked');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json(command("course.status", { status: "finished" }))},'[]'::jsonb),'Teachers cannot change cohort lifecycle');
select is(public.course_platform_commit('${teacher}',2,${json(paid)}),3::bigint,'Final teacher receipt commits authoritatively');
select is((select count(*)::integer from private.course_platform_records where kind='events'),2,'Both receipts remain available');
select throws_ok('insert into public.lessons(class_id,title,starts_at,duration_minutes) values(private.course_platform_uuid(''finished-db''),''Unexpected teaching'',now()+interval ''1 day'',60)',
'P0001','Use the course workspace to edit this managed cohort','Managed cohort rejects direct future lesson writes');
select is(public.course_platform_commit('${admin}',3,${json(reopened)}),4::bigint,'Explicit reopening persists');
select ok((select is_active from public.classes where course_platform_id='finished-db'),'Reopening restores active flag');
select is((select count(*)::integer from private.course_platform_records where kind='events'),2,'Reopening preserves receipts');
select is(public.course_platform_commit('${admin}',4,${json(monthly)}),5::bigint,'Monthly cohort without lessons persists forecasts');
select is(public.course_platform_commit('${admin}',5,${json(monthlyFinished)}),6::bigint,'Finishing removes uncommitted monthly forecasts even without lesson removals');
select is((select count(*)::integer from private.course_platform_records where kind='obligations' and course_id='${monthlyId}'),1,'Only the current monthly agreement is retained');
-- Legacy cohorts receive the same status and future-lesson protections.
insert into public.classes(id,name,status,level) values('fc100000-0000-4000-8000-000000000001','Legacy finalization','active','B1');
insert into public.lessons(class_id,title,starts_at,duration_minutes) values('fc100000-0000-4000-8000-000000000001','Upcoming legacy lesson',now()+interval '1 day',60);
update public.classes set status='finished' where id='fc100000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.lessons where class_id='fc100000-0000-4000-8000-000000000001'),0,'Legacy finishing clears unused upcoming lessons automatically');
update public.classes set status='finished' where id='fc100000-0000-4000-8000-000000000001';
select ok(not (select is_active from public.classes where id='fc100000-0000-4000-8000-000000000001'),'Legacy finish synchronizes active flag');
select throws_ok('insert into public.lessons(class_id,title,starts_at,duration_minutes) values(''fc100000-0000-4000-8000-000000000001'',''Unexpected teaching'',now()+interval ''1 day'',60)',
'P0001','Reopen this finished cohort before adding students or scheduling lessons','Legacy finished cohort rejects future lessons');
select * from finish();
rollback;`,
);
try {
  process.exitCode =
    spawnSync(process.execPath, ["scripts/test-database.mjs", file], { stdio: "inherit" }).status ??
    1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
