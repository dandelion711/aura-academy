// End-to-end PGlite + real Edge Function handler verification and before-vs-after benchmark
// for the attendance saving fast path.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import ts from "typescript";
import {
  emptyState,
  execute,
  normalizeCohortTimezones,
} from "../src/lib/course-platform/domain.ts";

const db = new PGlite();
await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create schema extensions;
  create schema cron;
  create function cron.schedule(text, text, text) returns bigint language sql as $$select 0::bigint$$;
  create table auth.users(
    id uuid primary key,
    email text,
    email_confirmed_at timestamptz,
    raw_app_meta_data jsonb,
    raw_user_meta_data jsonb,
    banned_until timestamptz
  );
  create table auth.sessions(
    id uuid primary key,
    user_id uuid references auth.users(id),
    not_after timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
`);

for (const file of readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  const sql = readFileSync("supabase/migrations/" + file, "utf8")
    .replace(/create extension if not exists pgcrypto[^;]*;/gi, "")
    .split("-- Platform integration")[0];
  await db.exec(sql);
}

const tokens = new Map();
let activeAuthHeader = "";
const rpcMetrics = [];

function createTestClient(_url, _key, options) {
  const headerAuth = options?.global?.headers?.Authorization ?? "";
  return {
    auth: {
      async getClaims(jwt) {
        const claims = tokens.get(jwt);
        if (!claims) return { data: null, error: new Error("Invalid JWT") };
        return { data: { claims }, error: null };
      },
      async getUser() {
        const jwt = (headerAuth || activeAuthHeader).replace(/^Bearer\s+/i, "");
        const claims = tokens.get(jwt);
        if (!claims) return { data: { user: null }, error: new Error("Invalid JWT") };
        return {
          data: {
            user: {
              id: claims.sub,
              app_metadata: claims.app_metadata ?? {},
            },
          },
          error: null,
        };
      },
    },
    from(table) {
      const eqFilters = [];
      let orderCol = "id";
      let rangeBounds = null;
      let isSingle = false;
      const builder = {
        select() {
          return builder;
        },
        eq(col, val) {
          eqFilters.push([col, val]);
          return builder;
        },
        order(col) {
          orderCol = col;
          return builder;
        },
        async range(from, to) {
          rangeBounds = [from, to];
          return builder.exec();
        },
        async single() {
          isSingle = true;
          return builder.exec();
        },
        async exec() {
          const where = eqFilters.length
            ? "where " + eqFilters.map(([c], i) => `${c} = $${i + 1}`).join(" and ")
            : "";
          const params = eqFilters.map(([, v]) => v);
          const limit = rangeBounds
            ? ` limit ${rangeBounds[1] - rangeBounds[0] + 1} offset ${rangeBounds[0]}`
            : "";
          const res = await db.query(
            `select id, full_name, role, status from public.${table} ${where} order by ${orderCol}${limit}`,
            params,
          );
          if (isSingle)
            return {
              data: res.rows[0] ?? null,
              error: res.rows[0] ? null : { message: "Not found" },
            };
          return { data: res.rows, error: null };
        },
      };
      return builder;
    },
    async rpc(name, args = {}) {
      const t0 = performance.now();
      try {
        const argEntries = Object.entries(args);
        const placeholders = argEntries.map(([k, v], idx) => {
          const param = `$${idx + 1}`;
          if (k === "p_actor" || k === "p_session_id" || k === "p_course")
            return `${k} => ${param}::uuid`;
          if (k === "p_student_ids") return `${k} => ${param}::uuid[]`;
          if (k === "p_command_ids") return `${k} => ${param}::text[]`;
          if (k === "p_expected" || k === "p_next_revision") return `${k} => ${param}::bigint`;
          if (
            k === "p_state" ||
            k === "p_lesson" ||
            k === "p_obligations" ||
            k === "p_earnings" ||
            k === "p_audit" ||
            k === "p_items" ||
            k === "p_resolve"
          ) {
            return `${k} => ${param}::jsonb`;
          }
          return `${k} => ${param}`;
        });
        const values = argEntries.map(([, v]) =>
          v !== null && typeof v === "object" && !Array.isArray(v)
            ? JSON.stringify(v)
            : Array.isArray(v) && (v.length === 0 || typeof v[0] === "object")
              ? JSON.stringify(v)
              : v,
        );
        // Handle p_student_ids / p_command_ids arrays cleanly as Postgres arrays
        const finalValues = argEntries.map(([k, v]) => {
          if (k === "p_student_ids" || k === "p_command_ids") return v;
          if (v !== null && typeof v === "object") return JSON.stringify(v);
          return v;
        });
        const sql = `select public.${name}(${placeholders.join(", ")}) as res`;
        const res = await db.query(sql, finalValues ?? values);
        const dt = performance.now() - t0;
        rpcMetrics.push({ name, ms: dt });
        return { data: res.rows[0]?.res ?? null, error: null };
      } catch (error) {
        const dt = performance.now() - t0;
        rpcMetrics.push({ name, ms: dt, error: error.message });
        return {
          data: null,
          error: {
            code: error.code,
            message: error.message,
          },
        };
      }
    },
  };
}

globalThis.__fastAttendanceCreateClient = createTestClient;
let handler;
globalThis.Deno = {
  env: {
    get(key) {
      return {
        SUPABASE_URL: "https://example.invalid",
        SUPABASE_ANON_KEY: "test-anon",
        SUPABASE_SERVICE_ROLE_KEY: "test-service",
      }[key];
    },
  },
  serve(callback) {
    handler = callback;
  },
};

const folder = mkdtempSync(join(tmpdir(), "aura-fast-attendance-"));
const sourcePath = resolve("supabase/functions/course-platform/index.ts");
const source = readFileSync(sourcePath, "utf8")
  .replace(
    /import \{ createClient \} from "npm:[^"]+";/,
    "const createClient = globalThis.__fastAttendanceCreateClient;",
  )
  .replace(
    /from "(\.{1,2}\/[^\"]+)"/g,
    (_, path) => `from "${pathToFileURL(resolve(dirname(sourcePath), path)).href}"`,
  );
try {
  const file = join(folder, "handler.mjs");
  writeFileSync(
    file,
    ts.transpileModule(source, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    }).outputText,
  );
  await import(pathToFileURL(file).href);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
assert.equal(typeof handler, "function");

async function invoke(jwt, body) {
  activeAuthHeader = `Bearer ${jwt}`;
  const t0 = performance.now();
  const res = await handler(
    new Request("https://example.invalid/course-platform", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }),
  );
  const raw = await res.text();
  return {
    status: res.status,
    data: JSON.parse(raw),
    bytes: Buffer.byteLength(raw),
    ms: performance.now() - t0,
  };
}

// Seed 8 active cohorts, 120 students, 344 sessions, ~5,160 obligations, ~1,660 audit entries.
const admin = randomUUID();
const auditAdmin = randomUUID();
const strangerTeacher = randomUUID();
const teachers = Array.from({ length: 8 }, () => randomUUID());
const students = Array.from({ length: 120 }, () => randomUUID());
const now = new Date().toISOString();
const actor = { id: admin, role: "admin", active: true };

let state = emptyState();
let seq = 0;
const cmd = (type, data, courseId) => ({
  id: randomUUID(),
  type,
  data,
  ...(courseId ? { courseId } : {}),
  reason: "Benchmark fixture",
});

for (let ci = 0; ci < 8; ci++) {
  const cid = `cohort-${ci}`;
  const tid = teachers[ci];
  const cohortStudents = students.slice(ci * 15, (ci + 1) * 15);
  const setup = [
    cmd("course.create", {
      id: cid,
      name: `Cohort ${ci}`,
      start: "2026-09-01",
      end: "2027-01-31",
      timezone: "Asia/Dubai",
      subjects: [{ id: "sub1", name: `Subject ${ci}` }],
    }),
    cmd(
      "plan.set",
      {
        from: "2026-09-01",
        days: [1, 3],
        time: "10:00",
        minutes: 60,
        subjectId: "sub1",
        teachers: [tid],
      },
      cid,
    ),
    cmd("tuition.set", { from: "2026-09-01", amount: 10000, currency: "AED" }, cid),
    cmd("rate.set", { from: "2026-09-01", teacherId: tid, amount: 5000, currency: "AED" }, cid),
    ...cohortStudents.map((sid) =>
      cmd("enrollment.set", { studentId: sid, from: "2026-09-01" }, cid),
    ),
    cmd("course.status", { status: "active" }, cid),
  ];
  state = execute(state, setup, actor, "2026-08-20T00:00:00.000Z", state.revision);
}
const pastSessions = state.sessions.filter((s) => s.startsAt < now).slice(0, 100);
const attCmds = [];
for (const sess of pastSessions) {
  const ci = Number(sess.courseId.split("-")[1]);
  for (const sid of students.slice(ci * 15, (ci + 1) * 15)) {
    attCmds.push(
      cmd(
        "session.attendance",
        { id: sess.id, studentId: sid, status: "present", historical: true },
        sess.courseId,
      ),
    );
  }
}
for (let i = 0; i < attCmds.length; i += 200) {
  state = execute(state, attCmds.slice(i, i + 200), actor, now, state.revision);
}
state.revision = 1;

const allUsers = [
  { id: admin, role: "admin", audit: false },
  { id: auditAdmin, role: "admin", audit: true },
  { id: strangerTeacher, role: "teacher", audit: false },
  ...teachers.map((id) => ({ id, role: "teacher", audit: false })),
  ...students.map((id) => ({ id, role: "student", audit: false })),
];
await db.query(
  `insert into auth.users(id, email, raw_app_meta_data, raw_user_meta_data, email_confirmed_at)
   select (v->>'id')::uuid, (v->>'id')||'@example.invalid',
          jsonb_build_object('role', v->>'role', 'lighthouse_audit', (v->>'audit')::boolean),
          '{"full_name":"Bench user"}'::jsonb, now()
   from jsonb_array_elements($1::jsonb) v`,
  [JSON.stringify(allUsers)],
);
await db.query(`update public.profiles set status = 'active'`);

const adminSession = randomUUID();
const teacherSession = randomUUID();
const auditSession = randomUUID();
const revokedSession = randomUUID();
await db.query(
  `insert into auth.sessions(id, user_id, not_after) values
   ($1, $2, now() + interval '1 hour'),
   ($3, $4, now() + interval '1 hour'),
   ($5, $6, now() + interval '1 hour')`,
  [adminSession, admin, teacherSession, teachers[0], auditSession, auditAdmin],
);

tokens.set("jwt-admin", { sub: admin, session_id: adminSession, app_metadata: { role: "admin" } });
tokens.set("jwt-teacher0", {
  sub: teachers[0],
  session_id: teacherSession,
  app_metadata: { role: "teacher" },
});
tokens.set("jwt-stranger", {
  sub: strangerTeacher,
  session_id: null,
  app_metadata: { role: "teacher" },
});
tokens.set("jwt-audit", {
  sub: auditAdmin,
  session_id: auditSession,
  app_metadata: { role: "admin", lighthouse_audit: true },
});
tokens.set("jwt-revoked", {
  sub: admin,
  session_id: revokedSession,
  app_metadata: { role: "admin" },
});
// Also simulate a forged JWT claiming lighthouse_audit: false while DB raw_app_meta_data has true!
tokens.set("jwt-forged-audit", {
  sub: auditAdmin,
  session_id: auditSession,
  app_metadata: { role: "admin", lighthouse_audit: false },
});

await db.query(`select public.course_platform_commit($1, 0, $2::jsonb)`, [
  admin,
  JSON.stringify(state),
]);

// 1. Security checks
{
  const privRes = await db.query(`
    select
      has_function_privilege('authenticated', 'public.course_platform_attendance_context(uuid,uuid,text,text,uuid[],text[])', 'execute') as auth_ctx,
      has_function_privilege('anon', 'public.course_platform_attendance_context(uuid,uuid,text,text,uuid[],text[])', 'execute') as anon_ctx,
      has_function_privilege('authenticated', 'public.course_platform_commit_attendance(uuid,uuid,bigint,bigint,jsonb,jsonb,jsonb,jsonb)', 'execute') as auth_commit,
      has_function_privilege('anon', 'public.course_platform_commit_attendance(uuid,uuid,bigint,bigint,jsonb,jsonb,jsonb,jsonb)', 'execute') as anon_commit,
      has_function_privilege('service_role', 'public.course_platform_attendance_context(uuid,uuid,text,text,uuid[],text[])', 'execute') as svc_ctx,
      has_function_privilege('service_role', 'public.course_platform_commit_attendance(uuid,uuid,bigint,bigint,jsonb,jsonb,jsonb,jsonb)', 'execute') as svc_commit
  `);
  assert.deepEqual(privRes.rows[0], {
    auth_ctx: false,
    anon_ctx: false,
    auth_commit: false,
    anon_commit: false,
    svc_ctx: true,
    svc_commit: true,
  });

  const targetSession = state.sessions.find((s) => s.courseId === "cohort-0" && !s.attendance);
  assert.ok(targetSession);
  const student0 = students[0];
  const sampleCmd = cmd(
    "session.attendance",
    { id: targetSession.id, studentId: student0, status: "present", historical: true },
    "cohort-0",
  );

  // Lighthouse audit blocked in Edge (0 RPCs) and in SQL (forged claim)
  const beforeRpcCount = rpcMetrics.length;
  const auditRes = await invoke("jwt-audit", { action: "attendance", commands: [sampleCmd] });
  assert.equal(auditRes.status, 403);
  assert.equal(auditRes.data.error, "Audit accounts are read-only");
  assert.equal(rpcMetrics.length, beforeRpcCount);

  const forgedAuditRes = await invoke("jwt-forged-audit", {
    action: "attendance",
    commands: [sampleCmd],
  });
  assert.equal(forgedAuditRes.status, 403);
  assert.equal(forgedAuditRes.data.error, "Audit accounts are read-only");

  // Revoked session blocked with 401
  const revokedRes = await invoke("jwt-revoked", { action: "attendance", commands: [sampleCmd] });
  assert.equal(revokedRes.status, 401);

  // Unassigned teacher blocked
  const strangerRes = await invoke("jwt-stranger", { action: "attendance", commands: [sampleCmd] });
  assert.ok(strangerRes.status >= 400);

  // Banned user blocked
  await db.query(`update auth.users set banned_until = now() + interval '1 day' where id = $1`, [
    teachers[0],
  ]);
  const bannedRes = await invoke("jwt-teacher0", { action: "attendance", commands: [sampleCmd] });
  assert.equal(bannedRes.status, 401);
  await db.query(`update auth.users set banned_until = null where id = $1`, [teachers[0]]);

  // Paused profile blocked
  await db.query(`update public.profiles set status = 'paused' where id = $1`, [teachers[0]]);
  const pausedRes = await invoke("jwt-teacher0", { action: "attendance", commands: [sampleCmd] });
  assert.equal(pausedRes.status, 403);
  await db.query(`update public.profiles set status = 'active' where id = $1`, [teachers[0]]);

  // Tampered metadata rejected by commit_attendance
  const tamperedLesson = { ...targetSession, minutes: 999 };
  const badAudit = [{ id: sampleCmd.id, actor: admin, at: now, command: sampleCmd }];
  await assert.rejects(
    db.query(
      `select public.course_platform_commit_attendance($1, $2, 1, 2, $3::jsonb, '[]'::jsonb, '[]'::jsonb, $4::jsonb)`,
      [admin, adminSession, JSON.stringify(tamperedLesson), JSON.stringify(badAudit)],
    ),
    /Attendance commit cannot modify lesson metadata/,
  );
  console.log("Security checks passed.");
}

// 2. Equivalence + automatic retry check
{
  const targetSession = state.sessions.find((s) => s.courseId === "cohort-0" && !s.attendance);
  assert.ok(targetSession);
  const cohortStudents = students.slice(0, 15);

  // Mark 14 students via old preview+apply? No, let's mark 1 student via OLD path and compare with 1 student via NEW fast path on cloned state,
  // PLUS complete all 15 students on targetSession via NEW fast path and verify DB state + relational tables!
  const mark1 = cmd(
    "session.attendance",
    { id: targetSession.id, studentId: cohortStudents[0], status: "present", historical: true },
    "cohort-0",
  );
  const mark2 = cmd(
    "session.attendance",
    { id: targetSession.id, studentId: cohortStudents[1], status: "excused", historical: true },
    "cohort-0",
  );

  // Benchmark OLD path (preview + apply) on mark1
  rpcMetrics.length = 0;
  const oldPreview = await invoke("jwt-teacher0", { action: "preview", commands: [mark1] });
  assert.equal(oldPreview.status, 200, JSON.stringify(oldPreview.data));
  const oldApply = await invoke("jwt-teacher0", {
    action: "apply",
    commands: [mark1],
    token: oldPreview.data.token,
    acknowledgeIssues: true,
  });
  assert.equal(oldApply.status, 200, JSON.stringify(oldApply.data));
  const oldTotalMs = oldPreview.ms + oldApply.ms;
  const oldDbMs = rpcMetrics.reduce((sum, r) => sum + r.ms, 0);
  const oldBytes = oldPreview.bytes + oldApply.bytes;
  const oldCalls = 2;

  // Benchmark NEW fast path on mark2 (excused -> triggers targeted notification sync)
  rpcMetrics.length = 0;
  const fastExcused = await invoke("jwt-teacher0", { action: "attendance", commands: [mark2] });
  assert.equal(fastExcused.status, 200, JSON.stringify(fastExcused.data));
  const fastExcusedMs = fastExcused.ms;
  const fastExcusedDbMs = rpcMetrics.reduce((sum, r) => sum + r.ms, 0);
  const fastExcusedBytes = fastExcused.bytes;

  // Benchmark NEW fast path on mark3 (present -> skips notification sync completely!)
  const mark3 = cmd(
    "session.attendance",
    { id: targetSession.id, studentId: cohortStudents[2], status: "late", historical: true },
    "cohort-0",
  );
  rpcMetrics.length = 0;
  const fastPresent = await invoke("jwt-teacher0", { action: "attendance", commands: [mark3] });
  assert.equal(fastPresent.status, 200, JSON.stringify(fastPresent.data));
  const fastPresentMs = fastPresent.ms;
  const fastPresentDbMs = rpcMetrics.reduce((sum, r) => sum + r.ms, 0);
  const fastPresentBytes = fastPresent.bytes;

  // Idempotent replay of mark3 returns same revision and replayed: true
  const replayRes = await invoke("jwt-teacher0", { action: "attendance", commands: [mark3] });
  assert.equal(replayRes.status, 200);
  assert.equal(replayRes.data.replayed, true);
  assert.equal(replayRes.data.revision, fastPresent.data.revision);

  // Automatic 1-time retry on concurrent revision bump between context load and commit
  let injectConcurrentBump = true;
  const origRpc = db.query.bind(db);
  // Test via wrapping handler's rpc calls isn't needed if we intercept db.query for commit_attendance once:
  db.query = async (...args) => {
    if (
      injectConcurrentBump &&
      typeof args[0] === "string" &&
      args[0].includes("public.course_platform_commit_attendance")
    ) {
      injectConcurrentBump = false;
      await origRpc(
        `update private.course_platform_revision set revision = revision + 1 where singleton`,
      );
    }
    return origRpc(...args);
  };
  const retryCmd = cmd(
    "session.attendance",
    { id: targetSession.id, studentId: cohortStudents[2], status: "present", historical: true },
    "cohort-0",
  );
  const retryBumpRes = await invoke("jwt-teacher0", { action: "attendance", commands: [retryCmd] });
  db.query = origRpc;
  assert.equal(retryBumpRes.status, 200, JSON.stringify(retryBumpRes.data));
  assert.equal(retryBumpRes.data.lesson.attendance[cohortStudents[2]].status, "present");

  // Complete remaining 12 students via fast path in one batch -> lesson transitions planned -> delivered
  const remainingCmds = cohortStudents
    .slice(3)
    .map((sid) =>
      cmd(
        "session.attendance",
        { id: targetSession.id, studentId: sid, status: "present", historical: true },
        "cohort-0",
      ),
    );
  const completeRes = await invoke("jwt-teacher0", {
    action: "attendance",
    commands: remainingCmds,
  });
  assert.equal(completeRes.status, 200, JSON.stringify(completeRes.data));
  assert.equal(completeRes.data.lesson.status, "delivered");

  // Verify DB authoritative records and relational projection
  const dbVerify = await db.query(
    `select
       (select data->>'status' from private.course_platform_records where kind = 'sessions' and id = $1) as json_status,
       (select status::text from public.lessons where id = private.course_platform_uuid($1)) as rel_status,
       (select count(*)::int from public.attendance where lesson_id = private.course_platform_uuid($1)) as rel_att_count,
       (select status::text from public.attendance where lesson_id = private.course_platform_uuid($1) and student_id = $2::uuid) as s1_status,
       (select status::text from public.attendance where lesson_id = private.course_platform_uuid($1) and student_id = $3::uuid) as s2_status`,
    [targetSession.id, cohortStudents[1], cohortStudents[2]],
  );
  assert.deepEqual(dbVerify.rows[0], {
    json_status: "delivered",
    rel_status: "completed",
    rel_att_count: 15,
    s1_status: "excused",
    s2_status: "present",
  });

  // Verify the saved state matches full execute() when replayed from original state with all commands
  const allCmds = [mark1, mark2, mark3, retryCmd, ...remainingCmds];
  const expectedFinal = execute(
    normalizeCohortTimezones(structuredClone(state), now),
    allCmds,
    { id: teachers[0], role: "teacher", active: true },
    now,
    state.revision,
  );
  const actualSnap = (await db.query(`select public.course_platform_snapshot() as s`)).rows[0].s;
  assert.deepEqual(
    actualSnap.sessions.find((s) => s.id === targetSession.id),
    expectedFinal.sessions.find((s) => s.id === targetSession.id),
  );
  assert.deepEqual(
    actualSnap.earnings.filter((e) => e.sessionId === targetSession.id),
    expectedFinal.earnings.filter((e) => e.sessionId === targetSession.id),
  );

  // Report before-vs-after benchmark
  console.log(
    JSON.stringify(
      {
        dataset: {
          cohorts: 8,
          students: 120,
          sessions: state.sessions.length,
          obligations: state.obligations.length,
        },
        before_old_preview_plus_apply: {
          requests: oldCalls,
          totalMs: Number(oldTotalMs.toFixed(2)),
          dbMs: Number(oldDbMs.toFixed(2)),
          responseBytes: oldBytes,
        },
        after_fast_present: {
          requests: 1,
          totalMs: Number(fastPresentMs.toFixed(2)),
          dbMs: Number(fastPresentDbMs.toFixed(2)),
          responseBytes: fastPresentBytes,
          speedupTotal: `${(oldTotalMs / fastPresentMs).toFixed(1)}x`,
          speedupDb: `${(oldDbMs / fastPresentDbMs).toFixed(1)}x`,
          payloadReduction: `${(oldBytes / fastPresentBytes).toFixed(1)}x`,
        },
        after_fast_excused_with_notif: {
          requests: 1,
          totalMs: Number(fastExcusedMs.toFixed(2)),
          dbMs: Number(fastExcusedDbMs.toFixed(2)),
          responseBytes: fastExcusedBytes,
          speedupTotal: `${(oldTotalMs / fastExcusedMs).toFixed(1)}x`,
          speedupDb: `${(oldDbMs / fastExcusedDbMs).toFixed(1)}x`,
          payloadReduction: `${(oldBytes / fastExcusedBytes).toFixed(1)}x`,
        },
      },
      null,
      2,
    ),
  );

  assert.ok(oldTotalMs / fastPresentMs > 10, "Expected >10x local speedup on fast present");
  assert.ok(oldBytes / fastPresentBytes > 50, "Expected >50x response payload reduction");
}

await db.close();
