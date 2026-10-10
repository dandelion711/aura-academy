import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const dir = mkdtempSync(join(tmpdir(), "aura-test-student-"));
try {
  const file = join(dir, "seed-check.sql");
  const accounts = `insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
('fa000000-0000-4000-8000-000000000001','test.student@aura.academy',now(),'{"role":"student"}','{"full_name":"Test Student"}'),
('fa000000-0000-4000-8000-000000000002','yaroslav.dolzhenkov@icloud.com',now(),'{"role":"teacher"}','{"full_name":"Test Instructor"}'),
('fa000000-0000-4000-8000-000000000003','admin@aura.university',now(),'{"role":"admin"}','{"full_name":"Test Administrator"}'),
('fa000000-0000-4000-8000-000000000004','unrelated-student@example.invalid',now(),'{"role":"student"}','{"full_name":"Unrelated student"}');
insert into public.classes(id,name,level,status) values('fa000000-0000-4000-8000-000000000005','Unrelated course','B2','active');
insert into public.class_enrollments(class_id,student_id) values('fa000000-0000-4000-8000-000000000005','fa000000-0000-4000-8000-000000000004');
insert into public.course_assessments(class_id,student_id,midterm_score,midterm_evaluation_required,midterm_evaluation_waiver_confirmed) values('fa000000-0000-4000-8000-000000000005','fa000000-0000-4000-8000-000000000004',91,false,true);\n`;
  writeFileSync(
    file,
    accounts +
      readFileSync("supabase/fixtures/testing/test-student-setup.sql", "utf8") +
      readFileSync("supabase/fixtures/testing/test-student-assertions.sql", "utf8"),
  );
  process.exitCode =
    spawnSync(process.execPath, ["scripts/test-database.mjs", file], { stdio: "inherit" }).status ??
    1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
