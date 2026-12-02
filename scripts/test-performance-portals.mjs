import { latestCompletedSchoolMonth } from "../src/lib/billing.ts";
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
} from "../src/lib/course-platform/domain.ts";
import { filterCourseState } from "../src/lib/course-platform/access.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for the intercepted browser test");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8081";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-performance-portals";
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
initial.courses[1].level = "B2";
initial.courses[1].status = "archived";
initial.enrollments.find((e) => e.courseId === "audit-second").until = today;
const past = initial.sessions.find((l) => Date.parse(l.startsAt) < Date.now());
assert.ok(past, "Fixture requires a past lesson");
past.status = "delivered";
past.attendance = { [student]: { status: "present", charge: true } };
initial.sessions.push({
  ...structuredClone(past),
  id: "second-past",
  courseId: "audit-second",
  attendance: { [student]: { status: "absent", charge: true } },
});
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
const evaluations = [];
let withdrawSecond = false;
let reportSubmitted = true;
let attentionControl = false;
const controlStudent = "10000000-0000-4000-8000-000000000002";
const legacyWrites = [];
try {
  for (const role of ["student", "teacher"]) {
    state = structuredClone(initial);
    withdrawSecond = false;
    let examLocked = false;
    let examEvaluationSaved = false;
    const examEvaluations = [];
    const evaluationNotices = [];
    const profile = profiles.find((p) => p.role === role);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      timezoneId: "Asia/Dubai",
      locale: "en-US",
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
      if (table === "notifications") {
        const visible = evaluationNotices.filter(
          (notice) =>
            (url.searchParams.get("read_at") !== "is.null" || !notice.read_at) &&
            (url.searchParams.get("resolved_at") !== "is.null" || !notice.resolved_at),
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": "*",
            "content-range": `0-${Math.max(0, visible.length - 1)}/${visible.length}`,
          },
          body: req.method() === "HEAD" ? "" : JSON.stringify(visible),
        });
      }
      if (table === "mark_notifications_read") {
        const body = req.postDataJSON();
        for (const notice of evaluationNotices)
          if (!body.p_id || notice.id === body.p_id) notice.read_at = now;
        return send(null);
      }
      if (table === "submit_teacher_evaluation") {
        const body = req.postDataJSON();
        assert.equal(Object.hasOwn(body, "student_id"), false);
        examEvaluations.push({ class_id: body.p_class, component: body.p_component });
        examEvaluationSaved = true;
        for (const notice of evaluationNotices) notice.resolved_at = now;
        return send(null);
      }
      if (table === "certificate_directory")
        return send({ courses: [], people: [], enrollments: [] });
      if (table === "exam_results")
        throw new Error("Performance must use certificate portal assessments, not legacy exams");
      if (table === "student_course_assessments" || table === "portal_course_assessments")
        return send([
          {
            class_id: id(courseId),
            student_id: student,
            midterm_score: examLocked && !examEvaluationSaved ? null : 0,
            final_score: null,
            midterm_available: true,
            midterm_evaluation_required: examLocked,
            midterm_evaluation_completed: examEvaluationSaved,
            midterm_url:
              examLocked && !examEvaluationSaved ? "" : "https://example.com/midterm.pdf",
            final_url: "",
            class_enrollments: { classes: { name: "English B2 · Autumn" } },
          },
          {
            class_id: id("audit-second"),
            student_id: student,
            midterm_score: null,
            final_score: 83,
            midterm_url: "",
            final_url: "",
            class_enrollments: { classes: { name: "English B1 · Second cohort" } },
          },
        ]);
      if (table === "profiles") {
        if (url.searchParams.has("id")) return send(profile);
        return send(profiles.filter((p) => `eq.${p.role}` === url.searchParams.get("role")));
      }
      if (table === "monthly_report_progress") {
        const month = req.postDataJSON().p_period;
        const expectedMonth = latestCompletedSchoolMonth() + "-01";
        return send(
          month === expectedMonth
            ? [courseId, "audit-second", ...(attentionControl ? ["control"] : [])].map((entry) => {
                const course = entry === "control" ? courseId : entry;
                return {
                  class_id: id(course),
                  class_name: state.courses.find((c) => c.id === course).name,
                  student_id: entry === "control" ? controlStudent : student,
                  student_name: entry === "control" ? "Active Student" : "Maya Chen",
                  report_id: `report-${entry}`,
                  revision: 1,
                  published_at: early,
                  subjects: [
                    {
                      class_id: id(course),
                      class_name: state.courses.find((c) => c.id === course).name,
                      subject_id: id(`${course}/speaking`),
                      subject_name: "Speaking & pronunciation",
                      submitted: reportSubmitted,
                      can_edit: true,
                    },
                  ],
                  current_subjects: [],
                };
              })
            : [],
        );
      }
      if (table === "save_subject_evaluation") {
        const body = req.postDataJSON();
        evaluations.push(body);
        return send(null);
      }
      if (req.method() !== "GET" && req.method() !== "HEAD") {
        if (["attendance", "payments", "lessons", "cohort_student_billing"].includes(table))
          legacyWrites.push(table);
        return send([]);
      }
      const reportMonth = latestCompletedSchoolMonth();
      const reports = [
        [courseId, 1, 80],
        [courseId, 2, 90],
        ["audit-second", 1, 30],
      ].map(([course, revision, score]) => ({
        id: `version-${course}-${revision}`,
        report_id: `report-${course}`,
        class_id: id(course),
        class_name: state.courses.find((c) => c.id === course).name,
        revision,
        published_at: early,
        snapshot: {
          month: reportMonth,
          class_id: id(course),
          class_name: state.courses.find((c) => c.id === course).name,
          subjects: [
            {
              subject_id: id(`${course}/speaking`),
              class_id: id(course),
              class_name: state.courses.find((c) => c.id === course).name,
              subject_name: "Speaking & pronunciation",
              score,
              note: `Feedback ${course} ${revision}`,
              teacher_name: "Elena Rossi",
            },
          ],
        },
      }));
      if (withdrawSecond) {
        const previous = reports.find((r) => r.class_id === id("audit-second"));
        reports.push({
          ...previous,
          id: "withdrawn-second",
          revision: 2,
          snapshot: { ...previous.snapshot, withdrawn: true, subjects: [] },
        });
      }
      if (table === "certificates")
        return send([
          {
            id: "unassigned-certificate",
            credential_code: "HISTORY-UNASSIGNED",
            verification_token: "history-unassigned",
            student_id: student,
            language_code: "ENG",
            document_language: "en",
            details: {},
            issuer: null,
            revoked_at: null,
            revocation_reason: null,
            class_id: null,
            title: "Legacy achievement",
            issued_at: early,
            file_url: null,
            classes: null,
          },
          {
            id: "first-certificate",
            credential_code: "HISTORY-FIRST",
            verification_token: "history-first",
            student_id: student,
            language_code: "ENG",
            document_language: "en",
            details: {},
            issuer: null,
            revoked_at: null,
            revocation_reason: null,
            class_id: id(courseId),
            title: "First class achievement",
            issued_at: early,
            file_url: null,
            classes: { name: "English B2 · Autumn" },
          },
        ]);
      if (table === "cohort_report_versions")
        return send(
          reports.slice(
            Number(url.searchParams.get("offset") || 0),
            Number(url.searchParams.get("offset") || 0) +
              Number(url.searchParams.get("limit") || 500),
          ),
        );
      if (table === "monthly_report_versions")
        return send(reports.find((r) => `eq.${r.id}` === url.searchParams.get("id")) ?? null);
      if (table === "subject_performance")
        return send(
          [courseId, "audit-second"].map((course, index) => ({
            class_subject_id: id(`${course}/speaking`),
            student_id: student,
            period_start: `${reportMonth}-01`,
            score: index ? 30 : 90,
            note: `Staff ${course}`,
            submitted_at: early,
            class_subjects: { class_id: id(course) },
          })),
        );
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
            class_id: id(l.courseId),
            class_name: state.courses.find((c) => c.id === l.courseId).name,
            class_subject_id: id(`${l.courseId}/speaking`),
            subject_name: "Speaking & pronunciation",
            starts_at: l.startsAt,
            student_id: student,
            student_name: "Maya Chen",
            status: l.courseId === courseId ? "completed" : "incomplete",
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
    if (role === "student") {
      await page
        .getByRole("heading", { name: "Performance & certificates", exact: true })
        .waitFor({ timeout: 20000 });
      await page.getByText("97%", { exact: true }).waitFor();
      await page.getByText("First class achievement", { exact: true }).waitFor();
      await page.getByText("Legacy achievement", { exact: true }).waitFor();
      await page.getByText("Midterm exam", { exact: true }).waitFor();
      await page.getByText("0%", { exact: true }).waitFor();
      assert.equal(await page.getByText("Final exam", { exact: true }).count(), 0);
      assert.equal(
        await page.getByRole("link", { name: "Download Midterm exam" }).getAttribute("href"),
        "https://example.com/midterm.pdf",
      );
      await page.getByText("First class achievement", { exact: true }).click();
      await page.waitForURL((url) => url.pathname === "/certificates");
      await page.getByRole("heading", { name: "Certificates", exact: true }).waitFor();
      await page.goBack();
      await page.getByText("97%", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: /performance report/ }).count(), 1);
      await page.getByLabel("Show previous versions").check();
      assert.equal(await page.getByRole("button", { name: /performance report/ }).count(), 2);
      await page.getByLabel("Show previous versions").uncheck();
      await page.screenshot({ path: `${output}/student-current-desktop.png`, fullPage: true });
      await page.getByRole("combobox", { name: "Performance class" }).click();
      await page.getByRole("option", { name: /English B1 · Second cohort/ }).click();
      await page.getByText("10%", { exact: true }).waitFor();
      await page.getByText("Final exam", { exact: true }).waitFor();
      await page.getByText("83%", { exact: true }).waitFor();
      assert.equal(await page.getByText("Midterm exam", { exact: true }).count(), 0);
      assert.equal(await page.getByRole("link", { name: "Download Midterm exam" }).count(), 0);
      await page.getByText("No certificates issued yet.", { exact: true }).click();
      await page.waitForURL((url) => url.pathname === "/certificates");
      await page.goBack();
      await page.getByText("10%", { exact: true }).waitFor();
      assert.equal(await page.getByText("First class achievement", { exact: true }).count(), 0);
      await page.getByText("Legacy achievement", { exact: true }).waitFor();
      assert.ok(page.url().includes(id("audit-second")));
      assert.equal(await page.getByLabel("Show previous versions").count(), 0);
      assert.equal(await page.getByRole("button", { name: /performance report/ }).count(), 1);
      await page.reload();
      await page.getByText("10%", { exact: true }).waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      );
      await page.screenshot({ path: `${output}/student-history-mobile.png`, fullPage: true });
      await page.getByRole("button", { name: /performance report/ }).click();
      await page.getByText("Feedback audit-second 1", { exact: true }).waitFor();
      assert.equal(await page.getByText("Feedback browser-cohort 2", { exact: true }).count(), 0);
      await page.screenshot({ path: `${output}/student-report-mobile.png`, fullPage: true });
      await page.getByText("Back", { exact: true }).click();
      await page.getByText("10%", { exact: true }).waitFor();
      assert.match(
        await page.getByRole("combobox", { name: "Performance class" }).textContent(),
        /English B1 · Second cohort/,
      );
      await page.goto(`${origin}/portal`);
      await page.getByRole("button", { name: /English B2 · Autumn.*97%/ }).waitFor();
      assert.equal(
        await page.getByRole("button", { name: /English B1 · Second cohort.*10%/ }).count(),
        0,
        "Archived cohorts stay in performance history and are excluded from overview summaries",
      );
      await page.goto(`${origin}/portal?view=attendance`);
      await page
        .getByRole("img", { name: "Attendance breakdown: 1 present, 0 late, 0 absent, 0 excused" })
        .waitFor();
      withdrawSecond = true;
      await page.goto(`${origin}/portal?view=performance&cohort=${id("audit-second")}`);
      await page.getByText("Report withdrawn", { exact: false }).waitFor();
      assert.equal(await page.getByText("10%", { exact: true }).count(), 0);
      await page
        .getByText("Your overall score appears once every graded area has a score.")
        .waitFor();
      await page.getByRole("button", { name: /performance report/ }).click();
      await page
        .getByText(
          "No evaluation is required for this class and month. Previous versions remain in your report history.",
        )
        .waitFor();

      examLocked = true;
      evaluationNotices.push({
        id: "evaluation-notice",
        kind: "teacher_evaluation",
        title: "Please evaluate your teacher",
        body: "Complete the teacher evaluation to view your exam result.",
        target: {
          view: "performance",
          cohort: id(courseId),
          evaluation: "midterm",
          course_name: "English B2 · Autumn",
        },
        created_at: now,
        read_at: null,
        resolved_at: null,
      });
      await page.goto(`${origin}/portal`);
      await page.getByRole("button", { name: /Open notifications/ }).click();
      await page.getByRole("menuitem", { name: /Please evaluate your teacher/ }).click();
      const evaluationDialog = page.getByRole("dialog");
      await evaluationDialog
        .getByRole("heading", { name: "Teacher evaluation", exact: true })
        .waitFor();
      assert.equal(new URL(page.url()).searchParams.get("evaluation"), "midterm");
      assert.equal(new URL(page.url()).searchParams.get("cohort"), id(courseId));
      await evaluationDialog.getByText("Your evaluation is anonymous", { exact: true }).waitFor();
      assert.equal(await evaluationDialog.getByRole("spinbutton").count(), 4);
      await evaluationDialog.getByRole("button", { name: "Close", exact: true }).click();
      await evaluationDialog.waitFor({ state: "hidden" });
      await page.getByText("Complete evaluation to view result", { exact: true }).waitFor();
      assert.equal(
        await page.getByText("0%", { exact: true }).count(),
        0,
        "The exam score is hidden behind the lock",
      );
      assert.equal(await page.getByRole("link", { name: "Download Midterm exam" }).count(), 0);
      await page.screenshot({ path: `${output}/evaluation-lock-mobile.png`, fullPage: true });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByRole("button", { name: "Evaluate teacher", exact: true }).click();
      for (const [label, value] of [
        ["Teaching attitude", "20"],
        ["Course content", "20"],
        ["Teaching methodology", "40"],
        ["Teaching effectiveness", "20"],
      ])
        await evaluationDialog.getByLabel(label, { exact: true }).fill(value);
      await evaluationDialog
        .getByRole("button", { name: "Submit evaluation and view results" })
        .click();
      await evaluationDialog.waitFor({ state: "hidden" });
      await page.getByText("0%", { exact: true }).waitFor();
      assert.equal(examEvaluations.length, 1);
      assert.equal(examEvaluations[0].component, "midterm");
      assert.equal(examEvaluations[0].class_id, id(courseId));
      assert.equal(new URL(page.url()).pathname, "/portal", "Submission stays in Performance");
      assert.equal(
        await page.getByRole("button", { name: "Evaluate teacher", exact: true }).count(),
        0,
      );
      await page.getByRole("link", { name: "Download Midterm exam" }).waitFor();
      await page.reload();
      await page.getByText("0%", { exact: true }).waitFor();
      // Opening a resolved notification never asks for the same evaluation again.
      await page.goto(
        `${origin}/portal?view=performance&cohort=${id(courseId)}&evaluation=midterm`,
      );
      await page.getByText("0%", { exact: true }).waitFor();
      assert.equal(await page.getByRole("dialog").count(), 0);

      // Creation choices hide scoring widgets without removing attendance or homework activities.
      state.courses[0].learningFeatures = {
        classwork: false,
        homework: true,
        attendance: true,
        exams: false,
      };
      await page.goto(`${origin}/portal?view=performance&cohort=${id(courseId)}`);
      await page.getByText("100%", { exact: true }).first().waitFor();
      assert.equal(await page.getByText("Classwork", { exact: true }).count(), 0);
      assert.equal(await page.getByText("Exam results", { exact: true }).count(), 0);
      assert.equal(await page.getByRole("button", { name: /performance report/ }).count(), 0);
      await page.screenshot({
        path: `${output}/disabled-classwork-exams-mobile.png`,
        fullPage: true,
      });
      state.courses[0].learningFeatures = {
        classwork: false,
        homework: false,
        attendance: false,
        exams: false,
      };
      await page.reload();
      await page
        .getByText("Performance scores are disabled for this class.", { exact: true })
        .waitFor();
      assert.equal(await page.getByText("100%", { exact: true }).count(), 0);
      await page.goto(`${origin}/portal?view=attendance`);
      await page.getByText("Attendance calendar", { exact: true }).waitFor();
      await page.goto(`${origin}/portal?view=assignments`);
      await page.getByRole("heading", { name: "Homework history", exact: true }).waitFor();
      state.courses[0].learningFeatures = {
        classwork: true,
        homework: true,
        attendance: true,
        exams: true,
      };
    } else {
      await page
        .getByRole("heading", { name: "Monthly evaluations", exact: true })
        .waitFor({ timeout: 20000 });
      await page.getByLabel("Maya Chen evaluation score").waitFor();
      const picker = page.getByRole("combobox").first();
      await picker.click();
      await page.getByRole("option", { name: /English B1 · Second cohort/ }).click();
      await page.getByLabel("Maya Chen evaluation score").waitFor();
      assert.equal(await page.getByLabel("Maya Chen evaluation score").inputValue(), "30");
      await page.getByLabel("Maya Chen evaluation score").fill("45");
      await page.getByRole("button", { name: "Save draft", exact: true }).click();
      await page.getByText("Draft saved", { exact: true }).waitFor();
      assert.equal(evaluations.at(-1).p_subject, id("audit-second/speaking"));
      assert.equal(evaluations.at(-1).p_score, 45);
      assert.equal(evaluations.at(-1).p_submit, false);
      await page.getByRole("button", { name: "Submit revision", exact: true }).click();
      await page.getByText("Evaluation submitted", { exact: true }).waitFor();
      assert.equal(evaluations.at(-1).p_subject, id("audit-second/speaking"));
      assert.equal(evaluations.at(-1).p_submit, true);
      await page.screenshot({ path: `${output}/teacher-cohort-desktop.png`, fullPage: true });
      await page.getByLabel("Evaluation month").fill("");
      await page.getByText("Choose a completed month.").waitFor();
      await page.getByLabel("Evaluation month").fill("2025-01");
      await page
        .getByText("No eligible lessons or assigned subjects for this class and month.")
        .waitFor();
      assert.equal(await page.getByLabel("Maya Chen evaluation score").count(), 0);

      // Historical report requirements remain available, but only current participants
      // should contribute to the dashboard's missing evaluation count.
      reportSubmitted = false;
      attentionControl = true;
      profiles.push({ ...profiles[0], id: controlStudent, full_name: "Active Student" });
      state.enrollments.push({
        ...structuredClone(state.enrollments.find((e) => e.courseId === courseId)),
        id: "control-enrollment",
        studentId: controlStudent,
      });
      await page.goto(`${origin}/portal`);
      const performanceAttention = page.getByRole("button", { name: /^Performance\s+2$/ });
      await performanceAttention.waitFor();
      await performanceAttention.click();
      await page.getByText("2 missing", { exact: true }).waitFor();
      profiles[0].status = "paused";
      const progressLoaded = page.waitForResponse((response) =>
        response.url().includes("monthly_report_progress"),
      );
      await page.reload();
      await progressLoaded;
      await page.getByRole("button", { name: /^Performance\s+1$/ }).waitFor();
      profiles[0].status = "active";
      state.enrollments
        .find((e) => e.courseId === courseId)
        .pauses.push({ from: today, until: null });
      const pausedProgressLoaded = page.waitForResponse((response) =>
        response.url().includes("monthly_report_progress"),
      );
      await page.reload();
      await pausedProgressLoaded;
      await page.getByRole("button", { name: /^Performance\s+1$/ }).waitFor();
      state.enrollments.find((e) => e.courseId === courseId).pauses[0].until = today;
      await page.reload();
      await page.getByRole("button", { name: /^Performance\s+2$/ }).waitFor();
    }
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Performance browser checks passed: independent scores, same-level cohort identities, history, revisions, deep links, reload, responsive layout, cohort-specific staff saves, and month eligibility.",
  );
} finally {
  await browser.close();
}
