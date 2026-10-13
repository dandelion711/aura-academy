// Exercise the real commit/projection path for both creator roles in isolated PostgreSQL.
import { emptyState, execute, addDays } from "../src/lib/course-platform/domain.ts";
import {
  newCohortSetup,
  buildCohortSetupCommands,
  setupStudent,
} from "../src/lib/course-platform/cohort-setup.ts";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const admin = "ab100000-0000-4000-8000-000000000001";
const teacher = "ab100000-0000-4000-8000-000000000002";
const student = "ab100000-0000-4000-8000-000000000003";
const now = new Date().toISOString();
const today = now.slice(0, 10);
const q = (v) => `'${String(v).replaceAll("'", "''")}'`;
const json = (v) => `${q(JSON.stringify(v))}::jsonb`;
let state = emptyState();
let sql = `begin; select no_plan();
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('${admin}','feature-admin@example.invalid',now(),'{"role":"admin"}','{"full_name":"Feature Admin"}'),
('${teacher}','feature-teacher@example.invalid',now(),'{"role":"teacher"}','{"full_name":"Feature Teacher"}'),
('${student}','feature-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Feature Student"}');\n`;
for (const role of ["admin", "teacher"])
  for (let mask = 0; mask < 16; mask++) {
    const id = role === "admin" ? admin : teacher;
    const draft = newCohortSetup("UTC", now);
    Object.assign(draft, {
      name: `Feature ${role} ${mask}`,
      languageCode: "ENG",
      amount: "100",
      start: addDays(today, 1),
      end: addDays(today, 20),
      learningFeatures: {
        classwork: !!(mask & 1),
        homework: !!(mask & 2),
        attendance: !!(mask & 4),
        exams: !!(mask & 8),
      },
    });
    Object.assign(draft.timetables[0], {
      subject: "Feature Speaking",
      days: [1],
      teachers: [teacher],
    });
    draft.students = [setupStudent({ id: student, name: "Feature Student" }, now)];
    const revision = state.revision;
    const commands = buildCohortSetupCommands(draft, now, role === "teacher" ? teacher : undefined);
    state = execute(state, commands, { id, role, active: true }, now, revision);
    sql += `select set_config('request.jwt.claim.sub','${id}',true);
select is(public.course_platform_commit('${id}',${revision},${json(state)}),${state.revision}::bigint,${q(`${role} saves combination ${mask}`)});
select is((select learning_features from public.classes where id=private.course_platform_uuid('${draft.id}')),${json(draft.learningFeatures)},${q(`${role} projects choices ${mask}`)});
select is((select data->'learningFeatures' from private.course_platform_records where kind='courses' and id='${draft.id}'),${json(draft.learningFeatures)},${q(`${role} persists choices ${mask}`)});
`;
  }
const forged = structuredClone(state);
forged.courses[0].learningFeatures.exams = !forged.courses[0].learningFeatures.exams;
sql += `select set_config('request.jwt.claim.sub','${admin}',true);
select throws_ok(${q(`select public.course_platform_commit('${admin}',${state.revision},${json(forged)})`)},'P0001','Cohort scoring options are fixed at creation','Commit refuses changed creation settings');
select is((select count(*) from public.classes),32::bigint,'All cohorts persist separately');
select ok(not has_function_privilege('authenticated','public.course_platform_commit(uuid,bigint,jsonb)','execute'),'Client cannot bypass the reviewed command engine');
rollback;`;
const dir = mkdtempSync(join(tmpdir(), "aura-learning-features-"));
try {
  const path = join(dir, "matrix.sql");
  writeFileSync(path, sql);
  const result = spawnSync(process.execPath, ["scripts/test-database.mjs", path], {
    stdio: "inherit",
  });
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
