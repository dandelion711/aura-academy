// Isolated PostgreSQL tests: hosted Auth and pgTAP assertions are minimal shims.
// Cron, Realtime transport, and true concurrent sessions require hosted validation.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
const db = new PGlite();
try {
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema extensions;
-- Register scheduled jobs without running background work in isolated tests.
create schema cron;
create function cron.schedule(text,text,text) returns bigint language sql as $$select 0::bigint$$;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb,raw_user_meta_data jsonb,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated;`);
  const lateCleanup = process.argv.includes("--late-assignment-cleanup");
  const legacy = process.argv.includes("--with-legacy-assignments") || lateCleanup;
  const upgrade = process.argv.includes("--upgrade");
  const anonymousEvaluationUpgrade = process.argv.includes("--anonymous-evaluation-upgrade");
  const teacherEvaluationUpgrade = process.argv.includes("--teacher-evaluation-upgrade");
  const performanceUpgrade = process.argv.includes("--performance-upgrade");
  const courseNotificationsUpgrade = process.argv.includes("--course-notifications-upgrade");
  const billingUpgrade = process.argv.includes("--billing-upgrade");
  const cohortTimezoneUpgrade = process.argv.includes("--cohort-timezone-upgrade");
  const timezoneUpgrade = process.argv.includes("--timezone-upgrade");
  for (const file of readdirSync("supabase/migrations")
    .filter(
      (f) =>
        f.endsWith(".sql") &&
        !(legacy && f.endsWith("_remove_teaching_assignment_role_and_focus.sql")),
    )
    .sort()) {
    if (anonymousEvaluationUpgrade && file.endsWith("_anonymous_teacher_evaluations.sql")) {
      await db.exec(
        readFileSync("supabase/fixtures/anonymous_evaluation_upgrade_before.sql", "utf8"),
      );
    }
    if (teacherEvaluationUpgrade && file.endsWith("_certificate_teacher_evaluations.sql")) {
      await db.exec(
        readFileSync("supabase/fixtures/teacher_evaluation_upgrade_before.sql", "utf8"),
      );
    }
    if (upgrade && file.endsWith("_dated_schedule_changes.sql")) {
      await db.exec(readFileSync("supabase/fixtures/schedule_upgrade_before.sql", "utf8"));
    }
    if (billingUpgrade && file.endsWith("_cohort_student_billing.sql")) {
      await db.exec(readFileSync("supabase/fixtures/cohort_billing_upgrade_before.sql", "utf8"));
    }
    if (performanceUpgrade && file.endsWith("_cohort_performance_reports.sql")) {
      await db.exec(readFileSync("supabase/fixtures/performance_upgrade_before.sql", "utf8"));
    }
    if (courseNotificationsUpgrade && file.endsWith("_remove_course_update_notifications.sql")) {
      await db.exec(
        readFileSync("supabase/fixtures/course_notifications_upgrade_before.sql", "utf8"),
      );
    }
    if (cohortTimezoneUpgrade && file.endsWith("_single_cohort_timezone.sql")) {
      await db.exec(readFileSync("supabase/fixtures/cohort_timezone_upgrade_before.sql", "utf8"));
    }
    if (timezoneUpgrade && file.endsWith("_timezone_safe_homework_notifications.sql")) {
      await db.exec(readFileSync("supabase/fixtures/timezone_upgrade_before.sql", "utf8"));
    }
    let sql = readFileSync("supabase/migrations/" + file, "utf8")
      .replace(/create extension if not exists pgcrypto[^;]*;/gi, "")
      .split("-- Platform integration")[0];
    try {
      await db.exec(sql);
    } catch (e) {
      console.error("Migration", file, e.message, e.where, e.position);
      process.exitCode = 1;
      throw e;
    }
  }
  if (lateCleanup) {
    await db.exec(
      readFileSync(
        "supabase/migrations/20260908104625_remove_teaching_assignment_role_and_focus.sql",
        "utf8",
      ),
    );
  }
  await db.exec(`create function public.no_plan() returns text language sql as $$select 'start'::text$$;
create function public.ok(value boolean,description text) returns text language plpgsql as $$begin if value is distinct from true then raise exception 'Assertion failed: %',description; end if; return 'ok: '||description; end$$;
create function public.is(actual anycompatible,expected anycompatible,description text) returns text language plpgsql as $$begin if actual is distinct from expected then raise exception 'Assertion failed: % (actual %, expected %)',description,actual,expected; end if; return 'ok: '||description; end$$;
create function public.throws_ok(statement text,expected_state text,expected_message text,description text) returns text language plpgsql as $$declare caught boolean:=false; begin begin execute statement; exception when others then caught:=true; if sqlstate<>expected_state or sqlerrm<>expected_message then raise exception 'Assertion failed: %: % %',description,sqlstate,sqlerrm; end if; end; if not caught then raise exception 'Expected error: %',description; end if; return 'ok: '||description; end$$;
create function public.finish() returns text language sql as $$select 'done'::text$$;`);
  await db.exec(`
create function public.plan(n integer) returns text language sql as $$select 'plan:'||n$$;
create function public.has_table(s text,t text,d text) returns text language sql as $$select public.ok(exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=s and c.relname=t and c.relkind='r'),d)$$;
create function public.has_view(s text,t text,d text) returns text language sql as $$select public.ok(exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=s and c.relname=t and c.relkind='v'),d)$$;
create function public.has_column(s text,t text,col text,d text) returns text language sql as $$select public.ok(exists(select 1 from information_schema.columns where table_schema=s and table_name=t and column_name=col),d)$$;
create function public.col_not_null(s text,t text,col text,d text) returns text language sql as $$select public.ok(exists(select 1 from information_schema.columns where table_schema=s and table_name=t and column_name=col and is_nullable='NO'),d)$$;
create function public.has_function(s text,f text,args text[],d text) returns text language sql as $$select public.ok(to_regprocedure(format('%I.%I(%s)',s,f,array_to_string(args,','))) is not null,d)$$;
create function public.has_trigger(s text,t text,tr text,d text) returns text language sql as $$select public.ok(exists(select 1 from pg_trigger where tgrelid=to_regclass(format('%I.%I',s,t)) and tgname=tr),d)$$;
`);
  const args = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const files = anonymousEvaluationUpgrade
    ? ["supabase/fixtures/anonymous_evaluation_upgrade_after.sql"]
    : teacherEvaluationUpgrade
      ? ["supabase/fixtures/teacher_evaluation_upgrade_after.sql"]
      : cohortTimezoneUpgrade
        ? ["supabase/fixtures/cohort_timezone_upgrade_after.sql"]
        : timezoneUpgrade
          ? ["supabase/fixtures/timezone_upgrade_after.sql"]
          : courseNotificationsUpgrade
            ? ["supabase/fixtures/course_notifications_upgrade_after.sql"]
            : performanceUpgrade
              ? ["supabase/fixtures/performance_upgrade_after.sql"]
              : billingUpgrade
                ? ["supabase/fixtures/cohort_billing_upgrade_after.sql"]
                : upgrade
                  ? ["supabase/fixtures/schedule_upgrade_after.sql"]
                  : args.length
                    ? args
                    : readdirSync("supabase/tests")
                        .filter((f) => f.endsWith(".sql"))
                        .map((f) => "supabase/tests/" + f);
  for (const file of files) {
    const results = await db.exec(readFileSync(file, "utf8"));
    const assertions = results
      .flatMap((r) => r.rows)
      .flatMap(Object.values)
      .filter((v) => typeof v === "string" && v.startsWith("ok:"));
    const plan = results
      .flatMap((r) => r.rows)
      .flatMap(Object.values)
      .find((v) => typeof v === "string" && v.startsWith("plan:"));
    if (plan && Number(plan.slice(5)) !== assertions.length)
      throw new Error(file + ": assertion count differs from plan");
    console.log(file + ": " + assertions.length + " SQL assertions passed");
  }
} catch (e) {
  console.error(e.message, e.detail, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}
