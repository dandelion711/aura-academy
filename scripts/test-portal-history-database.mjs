// Isolated PostgreSQL checks for the migration's real queries and RLS behavior.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const teacher = "00000000-0000-4000-8000-000000000001";
const student = "00000000-0000-4000-8000-000000000002";
try {
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated;
    create table public.profiles(id uuid, status text, role text);
    insert into public.profiles values('${teacher}','active','teacher'),('${student}','active','student');
    create table public.classes(id uuid primary key, status text, name text default 'Class', level text default '');
    insert into public.classes(id,status) values('${teacher}','active'),('${student}','finished');
    create table public.history_homework(lesson_id uuid, class_id uuid, class_name text, class_subject_id uuid, subject_name text, starts_at timestamptz, student_id uuid, student_name text, status text);
    insert into public.history_homework values('${teacher}','${teacher}','Current','${teacher}','Subject',now(),'${student}','Student','completed'),('${student}','${student}','Finished','${student}','Subject',now(),'${student}','Student','completed');
    alter table public.history_homework enable row level security;
    create policy visible on public.history_homework for select to authenticated using(auth.uid()='${teacher}');
    create view public.lesson_homework_register with (security_invoker=true) as select * from public.history_homework;
    grant select on public.profiles, public.classes, public.history_homework, public.lesson_homework_register to authenticated;
    create table public.class_enrollments(class_id uuid, student_id uuid);
    insert into public.class_enrollments values('${teacher}','${student}'),('${student}','${student}');
    create table public.cohort_report_versions(class_id uuid,class_name text,student_id uuid);
    create table public.certificates(class_id uuid,student_id uuid);
    grant select on public.class_enrollments,public.cohort_report_versions,public.certificates to authenticated;
    create function public.student_course_assessments(p_offset integer) returns jsonb language sql as $$
      select '[{"class_id":"${teacher}","midterm_score":50},{"class_id":"${student}","midterm_score":null,"midterm_evaluation_required":true}]'::jsonb
    $$;
    create function public.staff_course_assessments(p_offset integer) returns jsonb language plpgsql as $$
    begin
      if not exists(select 1 from public.profiles where id=auth.uid() and role in ('teacher','admin')) then raise exception 'Staff required'; end if;
      return public.student_course_assessments(p_offset);
    end $$;
    -- Models the existing exam endpoint's authorization boundary. The wrapper
    -- must preserve its output and rejection, rather than reading private rows.
    create function public.live_exam_api(p_action text) returns jsonb language plpgsql as $$
    begin
      if auth.uid() is null then raise exception 'Active account required'; end if;
      return '[{"id":"open","status":"open","events":[{"code":"CURRENT"}]},{"id":"old","status":"ended","events":[{"code":"HISTORY"}]}]'::jsonb;
    end $$;
    revoke all on function public.live_exam_api(text) from public;
    grant execute on function public.live_exam_api(text) to authenticated;
  `);
  await db.exec(
    readFileSync("supabase/migrations/20261102034746_portal_history_read_scope.sql", "utf8"),
  );
  await db.exec(`set role authenticated; set request.jwt.claim.sub='${teacher}';`);
  const scalar = async (sql) => (await db.query(sql)).rows[0].value;
  const current = await scalar("select public.staff_homework_history(false) as value");
  const history = await scalar("select public.staff_homework_history(true) as value");
  assert.deepEqual(
    current.map((r) => r.class_name),
    ["Current"],
  );
  assert.deepEqual(history.map((r) => r.class_name).sort(), ["Current", "Finished"]);
  const exams = await scalar("select public.portal_live_exam_list(false) as value");
  assert.deepEqual(exams, [{ id: "open", status: "open", events: [] }]);
  const examHistory = await scalar("select public.portal_live_exam_list(true) as value");
  assert.equal(examHistory.length, 2);
  assert.ok(examHistory.some((exam) => exam.events.some((event) => event.code === "HISTORY")));
  const directory = await scalar(
    `select public.portal_student_history_directory('${student}') as value`,
  );
  assert.equal(directory.length, 2);
  await db.exec(`set request.jwt.claim.sub='${student}';`);
  const assessment = await scalar(
    `select public.portal_course_assessments(array['${student}'::uuid]) as value`,
  );
  assert.deepEqual(assessment, [
    { class_id: student, midterm_score: null, midterm_evaluation_required: true },
  ]);
  await assert.rejects(
    scalar(`select public.portal_student_history_directory('${teacher}') as value`),
    /active authorized account/,
  );
  await assert.rejects(
    scalar(
      `select public.portal_course_assessments(array['${student}'::uuid],'${teacher}') as value`,
    ),
    /Staff required/,
  );
  await assert.rejects(
    scalar("select public.staff_homework_history(true) as value"),
    /active staff account/,
  );
  await db.exec(
    "reset role; update public.profiles set role='teacher' where role='student'; set role authenticated;",
  );
  assert.deepEqual(
    await scalar("select public.staff_homework_history(true) as value"),
    [],
    "history cannot bypass source RLS",
  );
  await db.exec("reset role; set role anon;");
  await assert.rejects(
    scalar("select public.staff_homework_history(true) as value"),
    /permission denied/,
  );
  await assert.rejects(
    scalar("select public.portal_live_exam_list(true) as value"),
    /permission denied/,
  );
  console.log(
    "Portal history SQL passed: current/history split, source RLS, active staff checks, exam logs and anonymous denials.",
  );
} finally {
  await db.close();
}
