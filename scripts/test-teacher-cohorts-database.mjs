// Isolated PostgreSQL integration. No hosted users or production data are changed.
import { emptyState, execute, addDays } from "../src/lib/course-platform/domain.ts";
import {
  buildCohortSetupCommands,
  newCohortSetup,
  setupStudent,
} from "../src/lib/course-platform/cohort-setup.ts";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const admin = "fb000000-0000-4000-8000-000000000001";
const teacher = "fb000000-0000-4000-8000-000000000002";
const student = "fb000000-0000-4000-8000-000000000003";
const other = "fb000000-0000-4000-8000-000000000004";
const now = new Date().toISOString(),
  today = now.slice(0, 10);
const actor = { id: teacher, role: "teacher", active: true };
const draft = newCohortSetup("UTC", now);
Object.assign(draft, {
  id: "teacher-db",
  name: "Teacher database cohort",
  languageCode: "ENG",
  amount: "100",
  start: addDays(today, -14),
  end: addDays(today, 30),
});
draft.timetables[0] = {
  ...draft.timetables[0],
  id: "speaking",
  subject: "Speaking",
  days: [1, 3],
  teachers: [teacher],
};
draft.students = [setupStudent({ id: student, name: "Student" }, now)];
draft.students[0].amount = "80";
draft.students[0].paid = "150";
draft.students[0].paymentDate = today;
draft.students[0].reference = "INITIAL-1";
draft.rates[teacher] = { amount: "50", currency: "AED", basis: "hour" };
const commands = buildCohortSetupCommands(draft, now, teacher);
const created = execute(emptyState(), commands, actor, now, 0);
const extraInitialManager = structuredClone(created);
extraInitialManager.courses[0].managerIds.push(other);
const missingInitialManager = structuredClone(created);
missingInitialManager.courses[0].managerIds = [];
const rename = {
  id: "rename-db",
  type: "course.edit",
  courseId: draft.id,
  data: { name: "Renamed teacher cohort" },
  reason: "Rename cohort",
};
const renamed = execute(created, [rename], actor, now, 1);
const end = {
  id: "end-db",
  type: "enrollment.end",
  courseId: draft.id,
  data: { id: created.enrollments[0].id, until: addDays(today, 15) },
  reason: "Student leaving",
};
const ended = execute(renamed, [end], actor, now, 2);
const q = (value) => "'" + value.replaceAll("'", "''") + "'";
const json = (value) => q(JSON.stringify(value)) + "::jsonb";
const badCommit = (
  state,
  description,
  expected = "Active administrator access required for this action",
  who = teacher,
  revision = 1,
) =>
  `select throws_ok(${q(`select public.course_platform_commit('${who}',${revision},${json(state)})`)},'P0001',${q(expected)},${q(description)});`;
const spoof = structuredClone(renamed);
spoof.courses[0].createdBy = other;
const forbidden = structuredClone(renamed);
forbidden.audit.at(-1).command = { ...rename, type: "tuition.set", data: { amount: 0 } };
const forgedActor = structuredClone(renamed);
forgedActor.audit.at(-1).actor = other;
const paused = structuredClone(renamed);
const freshDraft = newCohortSetup("UTC", now);
Object.assign(freshDraft, {
  id: "teacher-empty-draft",
  name: "Empty draft",
  languageCode: "ENG",
  amount: "100",
  status: "draft",
  timetables: [],
});
const emptyDraftState = execute(
  ended,
  buildCohortSetupCommands(freshDraft, now, teacher),
  actor,
  now,
  3,
);
const assignedDraft = newCohortSetup("UTC", now);
Object.assign(assignedDraft, {
  id: "teacher-assigned-draft",
  name: "Assigned draft",
  languageCode: "ENG",
  amount: "100",
  start: addDays(today, 2),
  end: addDays(today, 30),
  status: "draft",
});
assignedDraft.timetables[0] = {
  ...assignedDraft.timetables[0],
  id: "assigned-subject",
  subject: "Writing",
  days: [2],
};
const assignedCommands = buildCohortSetupCommands(assignedDraft, now, teacher);
assignedCommands.find((c) => c.type === "plan.set").data.paused = true;
assignedCommands.push({
  id: "assign-manager-db",
  type: "course.managers",
  courseId: assignedDraft.id,
  data: { teacherIds: [teacher, other] },
  reason: "Grant management separately",
});
const assignedState = execute(
  emptyDraftState,
  assignedCommands,
  { id: admin, role: "admin", active: true },
  now,
  4,
);
const assignedEdit = {
  ...rename,
  id: "assigned-rename",
  courseId: assignedDraft.id,
  data: { name: "Renamed assigned draft" },
};
const assignedRenamed = execute(assignedState, [assignedEdit], actor, now, 5);
const directReceipt = {
  id: "teacher-direct-receipt",
  type: "receipt.record",
  courseId: draft.id,
  data: {
    studentId: student,
    amount: 2500,
    currency: "AED",
    date: today,
    reference: "Cash received directly",
    status: "settled",
  },
  reason: "Student paid teacher directly",
};
const directPaid = execute(assignedRenamed, [directReceipt], actor, now, 6);
const folder = mkdtempSync(join(tmpdir(), "aura-teacher-cohorts-"));
try {
  const file = join(folder, "teacher-cohorts.sql");
  writeFileSync(
    file,
    `begin; select no_plan();
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
('${admin}','teacher-db-admin@example.invalid','{"role":"admin"}','{}'),
('${teacher}','teacher-db-teacher@example.invalid','{"role":"teacher"}','{}'),
('${student}','teacher-db-student@example.invalid','{"role":"student"}','{}'),
('${other}','teacher-db-other@example.invalid','{"role":"teacher"}','{}');
update public.profiles set status='active' where id::text like 'fb000000-%';
${badCommit(extraInitialManager, "Teacher cannot assign another manager during creation", "Administrator access required to assign cohort managers", teacher, 0)}
${badCommit(missingInitialManager, "Teacher creation must retain automatic self-assignment", "Administrator access required to assign cohort managers", teacher, 0)}
select is(public.course_platform_commit('${teacher}',0,${json(created)}),1::bigint,'Teacher creates a cohort, timetable and enrollments atomically');
select is((select data->>'createdBy' from private.course_platform_records where kind='courses' and id='teacher-db'),'${teacher}','Authoritative creator persists');
select ok(exists(select 1 from public.class_teachers where class_id=private.course_platform_uuid('teacher-db') and teacher_id='${teacher}'),'Teacher receives relational cohort membership');
select ok(exists(select 1 from public.class_enrollments where class_id=private.course_platform_uuid('teacher-db') and student_id='${student}'),'Student enrollment projects into teaching tools');
select is((select count(*)::integer from private.course_platform_records where kind='terms'),2,'Initial standard and discounted tuition persist');
select is((select count(*)::integer from private.course_platform_records where kind='events'),1,'Initial receipt persists');
select is((select count(*)::integer from private.course_platform_records where kind='rates'),1,'Initial teacher rate persists');
select is((select data->>'basis' from private.course_platform_records where kind='rates'),'share','Automatic tuition share persists');
select is((select (data->>'amount')::integer from private.course_platform_records where kind='rates'),10000,'Teacher receives 100 percent of tuition');
select ok(not exists(select 1 from private.course_platform_records where kind='earnings' and (data->>'amount')::integer<>8000),'Teacher earnings match the discounted student price');
${badCommit(renamed, "Unassigned teacher cannot manage another cohort", undefined, other)}
select is((select data->'managerIds' from private.course_platform_records where kind='courses' and id='teacher-db'),jsonb_build_array('${teacher}'::text),'Teacher creator is automatically assigned as a manager');
select ok(private.teacher_cohort_command_allowed('${teacher}',${json(rename)},'[]'::jsonb),'Automatically assigned creator may edit immediately');
${badCommit(forbidden, "Teacher cannot submit financial operations")}
${badCommit(forgedActor, "Teacher cannot forge the audit actor")}
${badCommit(spoof, "Creator provenance is immutable", "Cohort creator cannot be changed")}
update public.profiles set status='paused' where id='${teacher}';
${badCommit(paused, "Paused teacher cannot manage a cohort")}
update public.profiles set status='active' where id='${teacher}';
select is(public.course_platform_commit('${teacher}',1,${json(renamed)}),2::bigint,'Teacher creator can rename the cohort immediately');
select is(public.course_platform_commit('${teacher}',2,${json(ended)}),3::bigint,'Teacher can end an enrollment with a dated change');
select is((select data->>'from' from private.course_platform_records where kind='enrollments' and course_id='teacher-db'),${q(draft.start)},'Joining history remains intact');
select is((select data->>'until' from private.course_platform_records where kind='enrollments' and course_id='teacher-db'),${q(addDays(today, 15))},'Leaving date persists');
select is(public.course_platform_commit('${teacher}',3,${json(emptyDraftState)}),4::bigint,'Teacher can create an empty draft');
select ok(not exists(select 1 from public.class_teachers where class_id=private.course_platform_uuid('teacher-empty-draft') and teacher_id='${teacher}'),'Creating a draft does not invent teaching membership');
select ok(not has_function_privilege('authenticated','public.course_platform_commit(uuid,bigint,jsonb)','execute'),'Browser cannot bypass the authenticated command engine');
select ok(not has_function_privilege('anon','public.course_platform_snapshot()','execute'),'Anonymous callers cannot read the private state');
select ok(not has_function_privilege('authenticated','private.teacher_cohort_command_allowed(uuid,jsonb,jsonb)','execute'),'Private membership guard cannot be called from the browser');
select ok(not private.teacher_cohort_command_allowed('${other}',${json(rename)},'[]'::jsonb),'Private guard rejects an unrelated teacher');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json({ ...rename, data: { subjects: [] } })},'[]'::jsonb),'Private guard rejects subject catalog changes');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json({ ...rename, type: "course.status", data: { status: "archived" } })},'[]'::jsonb),'Private guard rejects archival');
select is(public.course_platform_commit('${admin}',4,${json(assignedState)}),5::bigint,'Admin assigns a teacher through a future timetable');
select ok(exists(select 1 from public.class_teachers where class_id=private.course_platform_uuid('teacher-assigned-draft') and teacher_id='${teacher}'),'Admin assignment projects membership without lessons');
select ok(not exists(select 1 from private.course_platform_records where kind='sessions' and course_id='teacher-assigned-draft'),'Assigned draft has no generated lessons');
select ok(not exists(select 1 from public.class_teachers where class_id=private.course_platform_uuid('teacher-assigned-draft') and teacher_id='${other}'),'Management-only assignment does not grant teaching membership');
select ok(private.teacher_cohort_command_allowed('${other}',${json(assignedEdit)},'[]'::jsonb),'Management-only teacher may edit cohort details');
savepoint teaching_only;
update private.course_platform_records set data=jsonb_set(data,'{managerIds}','[]'::jsonb) where kind='courses' and id='teacher-assigned-draft';
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json(assignedEdit)},'[]'::jsonb),'Teaching membership alone cannot manage a cohort');
rollback to teaching_only;
select is(public.course_platform_commit('${teacher}',5,${json(assignedRenamed)}),6::bigint,'Explicitly assigned manager can manage the admin-created draft');
select ok(private.teacher_cohort_command_allowed('${teacher}',${json(directReceipt)},'[]'::jsonb),'Manager can record a direct settled receipt');
select ok(not private.teacher_cohort_command_allowed('${other}',${json(directReceipt)},'[]'::jsonb),'Unrelated teacher cannot record a receipt');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json({ ...directReceipt, data: { ...directReceipt.data, studentId: other } })},'[]'::jsonb),'Receipt requires an enrolled student');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json({ ...directReceipt, data: { ...directReceipt.data, status: "pending" } })},'[]'::jsonb),'Teacher cannot record a pending receipt');
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json({ ...directReceipt, data: { ...directReceipt.data, legs: [] } })},'[]'::jsonb),'Teacher cannot spoof payment allocations');
savepoint direct_teaching;
update private.course_platform_records set data=jsonb_set(data,'{managerIds}','[]'::jsonb) where kind='courses' and id='teacher-db';
select ok(private.teacher_cohort_command_allowed('${teacher}',${json(directReceipt)},'[]'::jsonb),'Current teaching assignment can record direct payments without management');
update private.course_platform_records set data=jsonb_set(data,'{status}','"archived"'::jsonb) where kind='courses' and id='teacher-db';
select ok(not private.teacher_cohort_command_allowed('${teacher}',${json(directReceipt)},'[]'::jsonb),'Archived cohort cannot receive a teacher receipt');
rollback to direct_teaching;
select is(public.course_platform_commit('${teacher}',6,${json(directPaid)}),7::bigint,'Teacher direct payment persists through the authoritative commit');
select is((select data->>'amount' from private.course_platform_records where kind='events' and id='teacher-direct-receipt'),'2500','Received amount persists');
select is((select data->>'actor' from private.course_platform_records where kind='audit' and id='teacher-direct-receipt'),'${teacher}','Receipt recorder is auditable');
select * from finish(); rollback;`,
  );
  const result = spawnSync(process.execPath, ["scripts/test-database.mjs", file], {
    stdio: "inherit",
  });
  if (result.status !== 0) process.exitCode = result.status ?? 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
