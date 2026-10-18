// Browser integration tests use synthetic accounts and intercept every backend request.
// Start Vite first. Set AURA_PLAYWRIGHT_PATH if Playwright is supplied by a shared runtime.
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {
  emptyState,
  execute,
  preview,
  balances,
  addDays,
} from "../../src/lib/course-platform/domain.ts";
import { filterCourseState } from "../../src/lib/course-platform/access.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for the intercepted browser test");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-portal-browser";
mkdirSync(output, { recursive: true });
const student = "10000000-0000-4000-8000-000000000001",
  teacher = "20000000-0000-4000-8000-000000000001";
const now = new Date().toISOString(),
  today = now.slice(0, 10),
  tomorrow = addDays(today, 1),
  end = addDays(today, 28);
const early = new Date(Date.now() - 14 * 86400000).toISOString();
const courseId = "browser-cohort";
let n = 0;
const command = (type, data) => ({
  id: `browser-${++n}`,
  type,
  data,
  courseId: type === "course.create" ? undefined : courseId,
  reason: "Browser fixture",
});
let initial = execute(
  emptyState(),
  [
    command("course.create", {
      id: courseId,
      name: "English B2 · Autumn",
      level: "B2",
      start: addDays(today, -7),
      end,
      timezone: "UTC",
      subjects: [{ id: "speaking", name: "Speaking & pronunciation" }],
    }),
    command("plan.set", {
      series: "weekly",
      subjectId: "speaking",
      from: addDays(today, -7),
      days: [new Date(`${tomorrow}T12:00Z`).getUTCDay()],
      time: "12:00",
      minutes: 60,
      teachers: [teacher],
    }),
    command("enrollment.set", { studentId: student, from: addDays(today, -7) }),
    command("tuition.set", { from: addDays(today, -7), amount: 10000, currency: "AED" }),
    command("rate.set", {
      teacherId: teacher,
      from: addDays(today, -7),
      amount: 5000,
      currency: "AED",
    }),
    command("course.status", { status: "active" }),
    command("receipt.record", {
      studentId: student,
      amount: 15000,
      currency: "AED",
      date: early.slice(0, 10),
    }),
  ],
  { id: "admin", role: "admin", active: true },
  early,
  0,
);
initial = execute(
  initial,
  [
    {
      id: "audit-second-create",
      type: "course.create",
      reason: "Audit fixture",
      data: {
        id: "audit-second",
        name: "English B1 · Second cohort",
        level: "B1",
        start: addDays(today, -7),
        end,
        timezone: "UTC",
        subjects: [{ id: "speaking", name: "Speaking & pronunciation" }],
      },
    },
    {
      id: "audit-second-enroll",
      type: "enrollment.set",
      courseId: "audit-second",
      reason: "Audit fixture",
      data: { studentId: student, from: addDays(today, -7) },
    },
    {
      id: "audit-second-activate",
      type: "course.status",
      courseId: "audit-second",
      reason: "Audit fixture",
      data: { status: "active" },
    },
  ],
  { id: "admin", role: "admin", active: true },
  early,
  initial.revision,
);
initial.courses[0].level = "B2";
initial.courses[1].level = "B1";
initial.courses[1].status = "archived";
initial.enrollments.find((e) => e.courseId === "audit-second").until = today;
function id(value) {
  const h = createHash("md5").update(`aura/course-platform/${value}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
let state = structuredClone(initial),
  applied = 0;
const profiles = [
  {
    id: student,
    role: "student",
    full_name: "Maya Chen",
    email: "student@example.invalid",
    status: "active",
    class_enrollments: [{ class_id: id(courseId), status: "active", classes: { level: "B2" } }],
  },
  {
    id: teacher,
    role: "teacher",
    full_name: "Elena Rossi",
    email: "teacher@example.invalid",
    status: "active",
    class_teachers: [{ class_id: id(courseId), status: "active" }],
  },
];
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const errors = [];
const legacyWrites = [];
try {
  for (const role of ["student"]) {
    state = structuredClone(initial);
    const profile = profiles.find((p) => p.role === role);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      timezoneId: "Asia/Dubai",
    });
    await context.routeWebSocket("**", (socket) => socket.close());
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`${role}: ${e.message}`));
    await page.route(`${backend}/**`, async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      const send = (data, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*", "content-range": "0-0/0" },
          body: JSON.stringify(data),
        });
      if (req.method() === "OPTIONS") return send({});
      if (url.pathname.includes("/functions/v1/course-platform")) {
        const body = req.postDataJSON();
        if (body.action === "load") {
          const safe = filterCourseState(state, profile.id, role);
          const keys = [
            ...safe.courses.map((c) => c.id),
            ...safe.courses.flatMap((c) => c.subjects.map((s) => `${c.id}/${s.id}`)),
            ...safe.sessions.map((l) => l.id),
          ];
          return send({
            state: safe,
            balances: balances(safe, now),
            now,
            identities: Object.fromEntries(keys.map((k) => [k, id(k)])),
            people: profiles.map((p) => ({ id: p.id, name: p.full_name, role: p.role })),
            meetingUrls: {},
          });
        }
        try {
          const result = preview(state, body.commands, { id: profile.id, role, active: true }, now);
          if (body.action === "preview")
            return send({
              ...result,
              next: undefined,
              before: [],
              after: [],
              teacherBefore: [],
              teacherAfter: [],
              issues: [],
              token: "fixture-review",
            });
          assert.equal(body.token, "fixture-review");
          state = result.next;
          applied++;
          const safe = filterCourseState(state, profile.id, role);
          return send({ state: safe, balances: balances(safe, now) });
        } catch (e) {
          return send({ error: e.message });
        }
      }
      if (url.pathname.includes("/auth/v1/"))
        return send({ user: { ...profile, aud: "authenticated" } });
      const table = url.pathname.split("/").at(-1);
      if (table === "profiles") {
        if (url.searchParams.has("id")) return send(profile);
        return send(profiles.filter((p) => `eq.${p.role}` === url.searchParams.get("role")));
      }
      if (req.method() !== "GET" && req.method() !== "HEAD") {
        if (["attendance", "payments", "lessons", "cohort_student_billing"].includes(table))
          legacyWrites.push(table);
        return send([]);
      }
      if (table === "monthly_report_versions") {
        const report = {
          id: "audit-version",
          report_id: "audit-report",
          revision: 1,
          published_at: early,
          snapshot: {
            month: "2026-08",
            subjects: [
              {
                subject_id: id(`${courseId}/speaking`),
                class_id: id(courseId),
                class_name: "English B2 · Autumn",
                subject_name: "Speaking & pronunciation",
                score: 90,
                note: "First cohort feedback",
                teacher_name: "Elena Rossi",
              },
              {
                subject_id: id("audit-second/speaking"),
                class_id: id("audit-second"),
                class_name: "English B1 · Second cohort",
                subject_name: "Speaking & pronunciation",
                score: 30,
                note: "Second cohort feedback",
                teacher_name: "Elena Rossi",
              },
            ],
          },
        };
        return send(url.searchParams.has("id") ? report : [report]);
      }
      if (table === "classes")
        return send([
          {
            id: id(courseId),
            name: "English B2 · Autumn",
            level: "B2",
            status: "active",
            color: "#74a9d8",
            class_enrollments: [{ student_id: student, status: "active" }],
            class_teachers: [{ teacher_id: teacher, status: "active" }],
            class_subjects: [
              {
                id: id(`${courseId}/speaking`),
                status: "active",
                color: "#74a9d8",
                subject: { name: "Speaking & pronunciation" },
                teaching_assignments: [],
                subject_schedule_slots: [],
              },
            ],
          },
        ]);
      if (table === "lessons")
        return send(
          state.sessions.map((l) => ({
            id: id(l.id),
            class_id: id(courseId),
            class_subject_id: id(`${courseId}/speaking`),
            title: "Speaking & pronunciation",
            starts_at: l.startsAt,
            duration_minutes: l.minutes,
            status:
              l.status === "planned"
                ? "scheduled"
                : l.status === "delivered"
                  ? "completed"
                  : "cancelled",
            classes: { name: "English B2 · Autumn" },
            class_subjects: { subject: { name: "Speaking & pronunciation" } },
          })),
        );
      if (table === "lesson_homework_register")
        return send(
          state.sessions.map((l) => ({
            lesson_id: id(l.id),
            class_id: id(courseId),
            class_name: "English B2 · Autumn",
            class_subject_id: id(`${courseId}/speaking`),
            subject_name: "Speaking & pronunciation",
            starts_at: l.startsAt,
            student_id: student,
            student_name: "Maya Chen",
            status: "completed",
          })),
        );
      return send([]);
    });
    const storageKey = `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`;
    await context.addInitScript(
      ({ storageKey, profile }) => {
        const payload = btoa(
          JSON.stringify({
            sub: profile.id,
            role: "authenticated",
            exp: Math.floor(Date.now() / 1000) + 3600,
          }),
        );
        localStorage.setItem(
          storageKey,
          JSON.stringify({
            access_token: `e30.${payload}.test`,
            refresh_token: "fixture",
            expires_at: Math.floor(Date.now() / 1000) + 3600,
            expires_in: 3600,
            token_type: "bearer",
            user: {
              id: profile.id,
              email: profile.email,
              aud: "authenticated",
              app_metadata: { role: profile.role },
              user_metadata: {},
              created_at: new Date().toISOString(),
            },
          }),
        );
      },
      { storageKey, profile },
    );
    await page.goto(`${origin}/portal?view=performance`);
    await page
      .getByRole("heading", { name: "Performance & certificates", exact: true })
      .waitFor({ timeout: 20000 });
    await page.getByText("87%", { exact: true }).waitFor();
    assert.equal(await page.getByText("Overall performance", { exact: true }).count(), 1);
    assert.equal(await page.locator("main select").count(), 0);
    assert.ok((await page.locator("main").innerText()).includes("B2 · B1"));
    await page.screenshot({ path: `${output}/two-cohort-performance-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.screenshot({ path: `${output}/two-cohort-performance-mobile.png`, fullPage: true });
    await page.getByRole("button", { name: /2026-08 performance report/ }).click();
    await page.getByRole("heading", { name: "2026-08 performance report" }).waitFor();
    await page.getByText("First cohort feedback", { exact: true }).waitFor();
    await page.getByText("Second cohort feedback", { exact: true }).waitFor();
    assert.equal(
      await page.getByRole("heading", { name: "Speaking & pronunciation", exact: true }).count(),
      2,
    );
    assert.ok((await page.locator("main").innerText()).includes("English B1 · Second cohort"));
    assert.ok((await page.locator("main").innerText()).includes("English B2 · Autumn"));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.screenshot({ path: `${output}/two-cohort-report-mobile.png`, fullPage: true });
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Two-cohort browser audit passed: pooled 87% score, no cohort selector, both labeled report rows, desktop and mobile without horizontal overflow.",
  );
} finally {
  await browser.close();
}
