// Generate a rollback-only SQL benchmark from the actual engine's bulk fixture.
import { state, review } from "./benchmark-course-platform.mjs";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
const students = Array.from({ length: 200 }, () => randomUUID()),
  teacher = randomUUID(),
  admin = randomUUID();
const actual = (s) =>
  JSON.parse(
    JSON.stringify(s)
      .replace(/student-(\d+)/g, (_, i) => students[Number(i)])
      .replaceAll('"teacher"', JSON.stringify(teacher))
      .replaceAll('"admin"', JSON.stringify(admin)),
  );
const q = (s) => `'${s.replaceAll("'", "''")}'`;
function packed(s) {
  s = actual(s);
  const obligations = s.obligations.filter((o) => o.studentId === students[0]);
  s.obligations = [];
  return { state: s, obligations };
}
const a = packed(state),
  b = packed(review.next);
const identities = [
  { id: admin, role: "admin" },
  { id: teacher, role: "teacher" },
  ...students.map((id) => ({ id, role: "student" })),
];
const sql = `begin;
do $$ declare s jsonb; template jsonb; student text; row jsonb; r bigint; started timestamptz; insert_ms numeric; update_ms numeric; snap_ms numeric; begin
 if exists(select 1 from private.course_platform_records) then raise exception 'Benchmark requires empty test workspace'; end if;
 insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data,email_confirmed_at)
 select (v->>'id')::uuid,'benchmark-'||(v->>'id')||'@example.invalid',jsonb_build_object('role',v->>'role'),'{"full_name":"Rollback benchmark"}'::jsonb,now() from jsonb_array_elements(${q(JSON.stringify(identities))}::jsonb) v;
 update public.profiles set status='active' where id in (select (v->>'id')::uuid from jsonb_array_elements(${q(JSON.stringify(identities))}::jsonb) v);
 select revision into r from private.course_platform_revision;
 s:=${q(JSON.stringify(a.state))}::jsonb; template:=${q(JSON.stringify(a.obligations))}::jsonb;
 select jsonb_set(s,'{obligations}',jsonb_agg(replace(o::text,${q(students[0])},v#>>'{}')::jsonb)) into s from jsonb_array_elements(template) o cross join jsonb_array_elements(${q(JSON.stringify(students))}::jsonb) v;
 s:=jsonb_set(s,'{revision}',to_jsonb(r+1));started:=clock_timestamp();perform public.course_platform_commit('${admin}',r,s);insert_ms:=extract(epoch from clock_timestamp()-started)*1000;
 s:=${q(JSON.stringify(b.state))}::jsonb; template:=${q(JSON.stringify(b.obligations))}::jsonb;
 select jsonb_set(s,'{obligations}',jsonb_agg(replace(o::text,${q(students[0])},v#>>'{}')::jsonb)) into s from jsonb_array_elements(template) o cross join jsonb_array_elements(${q(JSON.stringify(students))}::jsonb) v;
 s:=jsonb_set(s,'{revision}',to_jsonb(r+2));started:=clock_timestamp();perform public.course_platform_commit('${admin}',r+1,s);update_ms:=extract(epoch from clock_timestamp()-started)*1000;
 started:=clock_timestamp();s:=public.course_platform_snapshot();snap_ms:=extract(epoch from clock_timestamp()-started)*1000;
 if jsonb_array_length(s->'obligations')<>8000 or (select count(*) from public.lesson_homework)<>8000 then raise exception 'Bulk projection count mismatch';end if;
 perform set_config('aura.benchmark_results',jsonb_build_object('students',200,'lessons',40,'obligations',8000,'initialCommitMs',round(insert_ms),'combinedEditCommitMs',round(update_ms),'snapshotMs',round(snap_ms),'rolledBack',true)::text,true);
end $$;
select current_setting('aura.benchmark_results')::jsonb as benchmark;
rollback;`;
writeFileSync("/tmp/aura-course-benchmark.sql", sql);
console.log("Prepared rollback-only database benchmark SQL.");
