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
import { executeAttendance } from "../src/lib/course-platform/attendance.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for the intercepted browser test");
const studentViewOnly = process.argv.includes("--student-view");
const billingPricesOnly = process.argv.includes("--billing-prices");
const cancellationOnly = process.argv.includes("--lesson-cancellation");
const openEnded = process.argv.includes("--open-ended");
const staffLoadingOnly = process.argv.includes("--staff-loading");
const studentLoadingOnly = process.argv.includes("--student-loading");
const financeReviewOnly = process.argv.includes("--finance-review");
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
const initial = execute(
  emptyState(),
  [
    command("course.create", {
      id: courseId,
      name: "English B2 · Autumn",
      level: "B2",
      start: addDays(today, -7),
      end: openEnded ? null : end,
      timezone: "Asia/Dubai",
      subjects: [{ id: "speaking", name: "Speaking & pronunciation" }],
    }),
    command("plan.set", {
      series: "weekly",
      subjectId: "speaking",
      from: addDays(today, -7),
      days: [new Date(`${tomorrow}T12:00Z`).getUTCDay()],
      time: "16:00",
      minutes: 60,
      teachers: [teacher],
    }),
    command("enrollment.set", { studentId: student, from: addDays(today, -7) }),
    command("tuition.set", {
      from: addDays(today, -7),
      amount: billingPricesOnly ? 30000 : 10000,
      currency: "AED",
    }),
    ...(billingPricesOnly
      ? [
          command("tuition.set", {
            studentId: student,
            from: addDays(today, -7),
            discountedAmount: 24500,
            currency: "AED",
          }),
        ]
      : []),
    command("rate.set", {
      teacherId: teacher,
      from: addDays(today, -7),
      amount: 5000,
      currency: "AED",
    }),
    command("course.status", { status: "active" }),
    command("receipt.record", {
      studentId: student,
      amount: billingPricesOnly ? 36750 : 15000,
      currency: "AED",
      date: early.slice(0, 10),
    }),
  ],
  { id: "admin", role: "admin", active: true },
  early,
  0,
);
if (staffLoadingOnly) {
  const past = initial.sessions.find((lesson) => Date.parse(lesson.startsAt) < Date.now());
  assert.ok(past, "Loading fixture needs a past lesson");
  while (initial.sessions.length < 503)
    initial.sessions.push({ ...structuredClone(past), id: `loading-${initial.sessions.length}` });
  for (const lesson of initial.sessions)
    lesson.attendance = { [student]: { status: "present", charge: true } };
}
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
if (staffLoadingOnly || financeReviewOnly || studentViewOnly)
  profiles.push({
    id: "30000000-0000-4000-8000-000000000001",
    role: "admin",
    full_name: "Alex Admin",
    email: "admin@example.invalid",
    status: "active",
  });
if (studentViewOnly) {
  const secondStudent = "10000000-0000-4000-8000-000000000002";
  profiles.push({
    ...profiles[0],
    id: secondStudent,
    full_name: "Leo Park",
    email: "leo@example.invalid",
  });
  profiles.push({
    ...profiles[0],
    id: "10000000-0000-4000-8000-000000000003",
    full_name: "Unrelated Student",
    class_enrollments: [],
  });
  Object.assign(
    initial,
    execute(
      initial,
      [command("enrollment.set", { studentId: secondStudent, from: addDays(today, -7) })],
      { id: "admin", role: "admin", active: true },
      early,
      initial.revision,
    ),
  );
}
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const errors = [];
const legacyWrites = [];
try {
  for (const role of staffLoadingOnly || studentViewOnly
    ? ["teacher", "admin"]
    : financeReviewOnly
      ? ["admin"]
      : billingPricesOnly || studentLoadingOnly
        ? ["student"]
        : cancellationOnly
          ? ["teacher"]
          : ["student", "teacher"]) {
    state = structuredClone(initial);
    const profile = profiles.find((p) => p.role === role);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      timezoneId: role === "student" ? "Asia/Vladivostok" : "Asia/Dubai",
    });
    await context.routeWebSocket("**", (socket) => socket.close());
    const page = await context.newPage();
    const reads = [];
    let failHomeworkPage = false;
    let releaseHomework;
    let homeworkGate = staffLoadingOnly
      ? new Promise((resolve) => {
          releaseHomework = resolve;
        })
      : Promise.resolve();
    const homeworkStatuses = new Map();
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
      reads.push({ path: url.pathname, select: url.searchParams.get("select") });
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
          if (body.action === "attendance") {
            const outcome = executeAttendance(
              state,
              body.commands,
              { id: profile.id, role, active: true },
              now,
            );
            if (!outcome.replayed) {
              const mergeRows = (rows, updates) => {
                if (!updates.length) return rows;
                const byId = new Map(updates.map((row) => [row.id, row]));
                const next = rows.map((row) => byId.get(row.id) ?? row);
                const existing = new Set(rows.map((row) => row.id));
                return [...next, ...updates.filter((row) => !existing.has(row.id))];
              };
              state = {
                ...state,
                revision: outcome.nextRevision,
                sessions: state.sessions.map((item) =>
                  item.id === outcome.lesson.id ? outcome.lesson : item,
                ),
                obligations: mergeRows(state.obligations, outcome.changedObligations),
                earnings: mergeRows(state.earnings, outcome.changedEarnings),
                audit: [...state.audit, ...outcome.newAudit],
              };
              applied++;
            }
            return send(outcome.delta);
          }
          const result = preview(state, body.commands, { id: profile.id, role, active: true }, now);
          if (body.action === "preview")
            return send({
              ...result,
              next: undefined,
              ...(financeReviewOnly
                ? {}
                : { before: [], after: [], teacherBefore: [], teacherAfter: [] }),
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
      if (studentViewOnly && table === "subject_performance")
        return send([
          {
            student_id: student,
            class_subject_id: id(`${courseId}/speaking`),
            class_subjects: { class_id: id(courseId) },
            period_start: today.slice(0, 7) + "-01",
            score: 86,
            note: "Clearer pronunciation",
            submitted_at: now,
          },
        ]);
      if (
        studentViewOnly &&
        (table === "staff_course_assessments" || table === "portal_course_assessments")
      )
        return send([
          {
            class_id: id(courseId),
            student_id: student,
            midterm_score: 99,
            midterm_url: "",
            final_score: null,
            final_url: "",
            midterm_evaluation_required: true,
            midterm_evaluation_completed: false,
          },
          {
            class_id: id(courseId),
            student_id: "10000000-0000-4000-8000-000000000002",
            midterm_score: 42,
            midterm_url: "",
            final_score: null,
            final_url: "",
            midterm_evaluation_required: false,
          },
        ]);
      if (studentViewOnly && table === "cohort_report_versions")
        return send(
          url.searchParams.get("student_id") === `eq.${student}`
            ? [
                {
                  id: "maya-report",
                  report_id: "maya-month",
                  class_id: id(courseId),
                  class_name: "English B2 · Autumn",
                  revision: 1,
                  published_at: now,
                  snapshot: {
                    month: today.slice(0, 7),
                    subjects: [
                      {
                        class_id: id(courseId),
                        class_name: "English B2 · Autumn",
                        subject_id: id(`${courseId}/speaking`),
                        subject_name: "Speaking & pronunciation",
                        teacher_id: teacher,
                        teacher_name: "Elena Rossi",
                        score: 85,
                        note: "Maya saved monthly note",
                      },
                    ],
                  },
                },
              ]
            : [],
        );
      if (studentViewOnly && table === "announcements")
        return send([
          {
            id: "shared-announcement",
            audience: "students",
            title: "Shared cohort update",
            body: "Visible to Maya",
            author_name: "Elena",
            published_at: now,
            class_id: id(courseId),
          },
          {
            id: "unrelated-announcement",
            audience: "students",
            title: "Unrelated cohort update",
            body: "Hidden",
            author_name: "Other teacher",
            published_at: now,
            class_id: "unrelated-cohort",
          },
        ]);
      if (table === "profiles") {
        if (url.searchParams.has("id")) return send(profile);
        return send(profiles.filter((p) => `eq.${p.role}` === url.searchParams.get("role")));
      }
      if (table === "lesson_homework" && req.method() === "POST") {
        for (const mark of req.postDataJSON())
          homeworkStatuses.set(`${mark.lesson_id}/${mark.student_id}`, mark.status);
        return send([]);
      }
      if (req.method() !== "GET" && req.method() !== "HEAD" && table !== "staff_homework_history") {
        if (["attendance", "payments", "lessons", "cohort_student_billing"].includes(table))
          legacyWrites.push(table);
        return send([]);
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
      if (table === "lesson_homework_register" || table === "staff_homework_history") {
        const rows = state.sessions.map((l, index) => ({
          lesson_id: id(l.id),
          class_id: id(courseId),
          class_name: "English B2 · Autumn",
          class_subject_id: id(`${courseId}/speaking`),
          subject_name:
            staffLoadingOnly && index === 502 ? "Boundary homework" : "Speaking & pronunciation",
          starts_at: l.startsAt,
          student_id: student,
          student_name: "Maya Chen",
          status:
            homeworkStatuses.get(`${id(l.id)}/${student}`) ??
            (staffLoadingOnly && index === 502 ? "incomplete" : "completed"),
        }));
        if (table === "staff_homework_history") {
          if (failHomeworkPage) return send({ message: "Fixture homework read failure" }, 500);
          // Capture the response before waiting, so we can simulate a stale read
          // returning after a successful homework edit or cohort cancellation.
          await homeworkGate;
          return send(rows);
        }
        if (staffLoadingOnly) {
          const offset = Number(url.searchParams.get("offset") ?? 0);
          if (failHomeworkPage && offset > 0)
            return send({ message: "Fixture homework page failure" }, 500);
          return send(rows.slice(offset, offset + Number(url.searchParams.get("limit") ?? 500)));
        }
        return send(rows);
      }
      return send([]);
    });
    const storageKey = `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`;
    await context.addInitScript(
      ({ storageKey, profile, origin }) => {
        if (location.origin !== origin) return;
        if (!localStorage.getItem("gou-locale")) localStorage.setItem("gou-locale", "en");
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
      { storageKey, profile, origin },
    );
    await page.goto(`${origin}/portal`);
    await page
      .getByRole("heading", {
        name:
          role === "student"
            ? /Good (morning|afternoon|evening), Maya/
            : role === "admin"
              ? /Good (morning|afternoon|evening), Alex/
              : /Good (morning|afternoon|evening), Elena/,
      })
      .waitFor({ timeout: 20000 })
      .catch(async (error) => {
        console.error("Portal startup failed", await page.locator("body").innerText(), errors);
        throw error;
      });
    assert.equal(await page.getByText("Course workspace", { exact: true }).count(), 0);
    if (studentViewOnly) {
      const staffNav = page.getByRole("navigation", { name: "Portal navigation", exact: true });
      await staffNav
        .getByRole("button", { name: role === "teacher" ? "My students" : "People", exact: true })
        .click();
      await page
        .getByRole("heading", {
          name: role === "teacher" ? "My students" : "People",
          exact: true,
        })
        .waitFor();
      if (role === "teacher") {
        assert.equal(await page.getByText("Unrelated Student", { exact: true }).count(), 0);
        assert.equal(
          await page.getByRole("button", { name: "Edit student", exact: true }).count(),
          0,
        );
        assert.equal(
          await page.getByRole("columnheader", { name: "Current balance", exact: true }).count(),
          0,
        );
      }
      const search = page.getByRole("textbox", {
        name: role === "teacher" ? "Search your students" : "Search students",
      });
      assert.equal(
        await staffNav.getByRole("button", { name: "Teachers", exact: true }).count(),
        0,
      );
      const teacherScope = page.getByRole("radio", { name: "Teachers", exact: true });
      if (role === "admin") {
        await teacherScope.click();
        await page.getByRole("heading", { name: "Elena Rossi" }).waitFor();
        await page.getByText("Speaking & pronunciation", { exact: true }).waitFor();
        await page.getByRole("textbox", { name: "Search teachers" }).fill("Speaking");
        await page.getByRole("heading", { name: "Elena Rossi" }).waitFor();
        await page.screenshot({ path: `${output}/people-teachers.png` });
        await page.getByRole("radio", { name: "Students", exact: true }).click();
      } else assert.equal(await teacherScope.count(), 0);
      const followUp = page.getByLabel("Filter student records", { exact: true });
      await followUp.selectOption("absent");
      await page.getByText("No students match this search", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Clear filters" }).click();
      await search.fill("Maya");
      const profile = page.getByRole("region", { name: "Maya Chen", exact: true });
      await profile.getByRole("heading", { name: "Lesson history" }).waitFor();
      await profile.getByText("Done", { exact: true }).waitFor();
      await page.locator(".widget-boundary[data-resizing]").waitFor({ state: "detached" });
      await search.blur();
      await page.screenshot({ path: `${output}/${role}-profile.png` });
      await profile.getByRole("button", { name: /Next lesson/ }).click();
      await profile.getByRole("heading", { name: "Upcoming lessons", exact: true }).waitFor();
      await profile.getByRole("button", { name: /Past lessons/ }).click();
      await profile.getByRole("heading", { name: "Lesson history", exact: true }).waitFor();
      await profile.getByRole("button", { name: "Performance", exact: true }).click();
      await profile.getByText("86%").waitFor();
      await profile.getByText("Clearer pronunciation").waitFor();
      await profile.getByText("Awaiting evaluation").waitFor();
      assert.equal(await profile.getByText("42%").count(), 0);
      await profile.getByRole("button", { name: "Cohorts", exact: true }).click();
      await profile.getByRole("heading", { name: "English B2 · Autumn" }).waitFor();
      const billing = profile.getByRole("button", { name: "Billing", exact: true });
      if (role === "admin") {
        await billing.click();
        await profile.getByText("Paid through", { exact: true }).first().waitFor();
        await page.screenshot({ path: `${output}/people-billing.png` });
      } else {
        assert.equal(await billing.count(), 0);
        assert.equal(
          await profile
            .getByRole("button", { name: /Edit|Deactivate|Delete|sign-in link/ })
            .count(),
          0,
        );
      }
      assert.equal(
        reads.some((r) => r.path.endsWith("/staff_course_assessments")),
        false,
      );

      assert.equal(await page.getByRole("button", { name: /^View as / }).count(), 1);
      await page.getByLabel("Filter students by cohort").selectOption(id(courseId));
      await page.getByRole("button", { name: "View as Maya Chen", exact: true }).click();
      const preview = page.getByRole("region", { name: "Student view", exact: true });
      await preview
        .getByRole("heading", { name: /Good (morning|afternoon|evening), Maya/ })
        .waitFor();
      assert.ok(page.url().includes("view=students"), "Preview stays in the Students workflow");
      const previewNav = preview.getByRole("navigation", {
        name: "Student view navigation",
        exact: true,
      });
      assert.equal(
        await previewNav.getByRole("button", { name: "Notifications", exact: true }).count(),
        0,
      );
      await previewNav.getByRole("button", { name: "Announcements", exact: true }).click();
      await preview.getByText("Shared cohort update", { exact: true }).waitFor();
      assert.equal(await preview.getByText("Unrelated cohort update", { exact: true }).count(), 0);
      await previewNav.getByRole("button", { name: "Performance", exact: true }).click();
      await preview.getByRole("button", { name: "Evaluate teacher", exact: true }).waitFor();
      assert.ok(
        await preview.getByRole("button", { name: "Evaluate teacher", exact: true }).isDisabled(),
      );
      assert.equal(
        await preview.getByText("99%", { exact: true }).count(),
        0,
        "Locked exam score stays hidden",
      );
      await preview.getByRole("button", { name: /performance report/ }).click();
      await preview.getByText("Maya saved monthly note", { exact: true }).waitFor();
      assert.ok(
        page.url().includes("view=students"),
        "Report detail stays inside the student preview",
      );
      await preview.getByRole("button", { name: "Back", exact: true }).click();
      await previewNav.getByRole("button", { name: "Attendance", exact: true }).click();
      assert.equal(await preview.getByRole("button", { name: /Subscribe/ }).count(), 0);
      await previewNav.getByRole("button", { name: "Homework", exact: true }).click();
      await preview.getByRole("heading", { name: "Homework history", exact: true }).waitFor();
      await previewNav.getByRole("button", { name: "Billing", exact: true }).click();
      if (role === "teacher")
        await preview
          .getByText("Full billing history is only available to administrators.", { exact: true })
          .waitFor();
      else
        await preview.getByRole("heading", { name: "Billing & payments", exact: true }).waitFor();
      await page.screenshot({ path: `${output}/${role}-student-view-desktop.png`, fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await previewNav.getByRole("button", { name: "Overview", exact: true }).click();
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "Student view fits mobile",
      );
      await page.screenshot({ path: `${output}/${role}-student-view-mobile.png`, fullPage: true });
      await preview.getByRole("button", { name: "Back to students", exact: true }).click();
      await page.getByRole("button", { name: "Back", exact: true }).click();
      assert.equal(await search.inputValue(), "Maya", "Returning preserves roster search");
      assert.equal(await page.getByLabel("Filter students by cohort").inputValue(), id(courseId));
      await search.fill("Leo");
      await page.getByRole("button", { name: "Open profile for Leo Park" }).click();
      await page.getByRole("heading", { name: "Leo Park" }).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.screenshot({ path: `${output}/${role}-profile-mobile.png`, fullPage: true });
      await page.setViewportSize({ width: 320, height: 800 });
      await page.emulateMedia({ colorScheme: "dark" });
      await page.screenshot({ path: `${output}/${role}-profile-dark.png`, fullPage: true });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("button", { name: "View as Leo Park", exact: true }).click();
      await preview
        .getByRole("heading", { name: /Good (morning|afternoon|evening), Leo/ })
        .waitFor();
      await preview
        .getByRole("navigation", { name: "Student view navigation" })
        .getByRole("button", { name: "Performance", exact: true })
        .click();
      await preview.getByText("42%", { exact: true }).waitFor();
      assert.equal(applied, 0, "Student preview never changes courses");
      assert.ok(
        !reads.some((read) => /submit_teacher_evaluation|calendar-feed/.test(read.path)),
        "Preview never calls student-only actions",
      );
      await context.close();
      continue;
    }
    if (staffLoadingOnly) {
      const homeworkReads = () =>
        reads.filter((r) => r.path.endsWith("/staff_homework_history")).length;
      const courseReads = () =>
        reads.filter((r) => r.path.includes("/functions/v1/course-platform")).length;
      const discarded = [
        "classes",
        "lesson_attendance_register",
        "teacher_payment_profiles",
        "cohort_teacher_payment_rates",
        "lesson_teachers",
      ];
      // Vite's development entry replays mount effects through React StrictMode.
      // Compare navigation against the settled baseline in both dev and production.
      const initialCourses = courseReads();
      const initialHomework = homeworkReads();
      assert.ok(initialCourses >= 1);
      assert.equal(initialHomework, initialCourses, "Each startup uses one homework RPC");
      await page.getByText("Checking homework…", { exact: true }).waitFor();
      await page.screenshot({
        path: `${output}/${role}-homework-pending-desktop.png`,
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByText("Checking homework…", { exact: true }).waitFor();
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        "Pending homework fits the mobile workspace",
      );
      await page.screenshot({
        path: `${output}/${role}-homework-pending-mobile.png`,
        fullPage: true,
      });
      await page.setViewportSize({ width: 1440, height: 1050 });
      if (role === "teacher") {
        await page.getByRole("button", { name: "Language", exact: true }).click();
        await page.getByRole("menuitem", { name: "Русский", exact: true }).click();
        await page.getByText("Проверяем домашние задания…", { exact: true }).waitFor();
        await page
          .getByRole("menuitem", { name: "Русский", exact: true })
          .waitFor({ state: "hidden" });
        await page.screenshot({
          path: `${output}/teacher-homework-pending-ru.png`,
          fullPage: true,
        });
        await page.getByRole("button", { name: "Язык", exact: true }).click();
        await page.getByRole("menuitem", { name: /English/ }).click();
        await page.getByText("Checking homework…", { exact: true }).waitFor();
      }
      assert.equal(
        await page.getByText("Nothing needs attention", { exact: true }).count(),
        0,
        "Pending homework cannot show an all-clear state",
      );
      assert.deepEqual(
        reads.filter((r) => discarded.includes(r.path.split("/").at(-1))),
        [],
        "Managed staff skip discarded legacy requests",
      );
      assert.ok(
        reads
          .filter((r) => r.select)
          .every(
            (r) =>
              !r.select.includes("billing_accounts") &&
              !r.select.includes("cohort_student_billing"),
          ),
        "Managed staff skip unused billing joins",
      );
      const nav = page.getByRole("navigation", { name: "Portal navigation", exact: true }).first();
      await nav.getByRole("button", { name: "Homework", exact: true }).click();
      await page.locator('[aria-busy="true"]').first().waitFor();
      assert.equal(
        await page.getByText("No scheduled lessons yet", { exact: true }).count(),
        0,
        "Loading history cannot look empty",
      );
      releaseHomework();
      homeworkGate = Promise.resolve();
      await page.getByRole("heading", { name: "Homework tracker", exact: true }).waitFor();
      const navViews =
        role === "teacher"
          ? ["Homework", "Attendance", "Cohorts", "Overview"]
          : ["Homework", "Attendance", "Overview"];
      for (const name of navViews) await nav.getByRole("button", { name, exact: true }).click();
      if (role === "teacher") {
        await nav.getByRole("button", { name: "Cohorts", exact: true }).click();
        await page.getByText("English B2 · Autumn", { exact: true }).first().click();
        for (const name of ["homework", "attendance", "overview"])
          await page.getByRole("button", { name, exact: true }).last().click();
      } else {
        assert.equal(await nav.getByRole("button", { name: "Cohorts", exact: true }).count(), 0);
      }
      await nav.getByRole("button", { name: "Homework", exact: true }).click();
      await page.getByRole("heading", { name: "Homework tracker", exact: true }).waitFor();
      await page.getByRole("button", { name: /Boundary homework/ }).click();
      await page.getByRole("button", { name: /^Boundary homework ·/ }).click();
      await page.getByText("Boundary homework", { exact: true }).waitFor();
      await page.waitForTimeout(350);
      assert.equal(
        homeworkReads(),
        initialHomework,
        "Section/cohort/tab navigation reuses homework",
      );
      assert.equal(
        courseReads(),
        initialCourses,
        "Section/cohort/tab navigation reuses the snapshot",
      );
      await page.getByRole("button", { name: "All completed", exact: true }).click();
      await page.getByText("Everyone marked completed", { exact: true }).waitFor();
      assert.equal(
        homeworkReads(),
        initialHomework,
        "Homework writes update the current register without rereading history",
      );
      failHomeworkPage = true;
      // Fresh focus/visibility bursts must not invalidate the loaded register.
      await page.evaluate(() => {
        window.dispatchEvent(new Event("focus"));
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForTimeout(400);
      assert.equal(homeworkReads(), initialHomework, "Fresh focus reuses homework");
      assert.equal(courseReads(), initialCourses, "Fresh focus reuses the snapshot");
      await page.evaluate(() => {
        const now = Date.now() + 31_000;
        Date.now = () => now;
        window.dispatchEvent(new Event("focus"));
      });
      await page.getByRole("button", { name: "Retry", exact: true }).waitFor();
      assert.equal(
        homeworkReads(),
        initialHomework + 1,
        "Focus refresh uses one complete homework read",
      );
      await page.getByText("Boundary homework", { exact: true }).waitFor();
      failHomeworkPage = false;
      const retriedPage = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return url.pathname.endsWith("/staff_homework_history") && response.status() === 200;
      });
      await page.getByRole("button", { name: "Retry", exact: true }).click();
      await retriedPage;
      await page.getByRole("button", { name: "Retry", exact: true }).waitFor({ state: "hidden" });
      assert.equal(
        homeworkReads(),
        initialHomework + 2,
        "Explicit retry reloads the complete history",
      );
      assert.equal(
        courseReads(),
        initialCourses + 1,
        "Homework retry does not redownload the workspace snapshot",
      );
      // A refresh started before an edit must not undo the saved status.
      homeworkGate = new Promise((resolve) => {
        releaseHomework = resolve;
      });
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await page.getByText("Updating homework…", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Needs work", exact: true }).click();
      await page
        .locator('button[aria-pressed="true"]')
        .filter({ hasText: /^Needs work$/ })
        .waitFor();
      releaseHomework();
      homeworkGate = Promise.resolve();
      await page.getByText("Updating homework…", { exact: true }).waitFor({ state: "hidden" });
      assert.equal(
        await page
          .getByRole("button", { name: "Needs work", exact: true })
          .getAttribute("aria-pressed"),
        "true",
        "A late response cannot undo a saved mark",
      );
      // The latest course snapshot must filter a cancelled lesson even while
      // homework is still pending, and after that older history arrives.
      homeworkGate = new Promise((resolve) => {
        releaseHomework = resolve;
      });
      state.sessions[502].status = "cancelled";
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await page.getByText("Updating homework…", { exact: true }).waitFor();
      await page.getByText("Boundary homework", { exact: true }).waitFor({ state: "hidden" });
      releaseHomework();
      homeworkGate = Promise.resolve();
      await page.getByText("Updating homework…", { exact: true }).waitFor({ state: "hidden" });
      assert.equal(
        await page.getByText("Boundary homework", { exact: true }).count(),
        0,
        "Late history cannot restore a cancelled lesson",
      );
      // Initial homework failure leaves the overview usable and has its own retry.
      failHomeworkPage = true;
      await page.goto(`${origin}/portal`);
      await page.getByText("Could not check homework.", { exact: true }).waitFor();
      await nav.getByRole("button", { name: "Homework", exact: true }).click();
      await page.getByRole("alert").waitFor();
      assert.equal(await page.getByText("No scheduled lessons yet", { exact: true }).count(), 0);
      failHomeworkPage = false;
      await page.getByRole("button", { name: "Try again", exact: true }).click();
      await page.getByRole("heading", { name: "Homework tracker", exact: true }).waitFor();
      await page.screenshot({ path: `${output}/${role}-background-homework.png`, fullPage: true });
      await context.close();
      console.log(
        `${role}: nonblocking homework, single complete RPC, navigation, initial/refresh failures, save races, cancellation and retry passed`,
      );
      continue;
    }
    if (financeReviewOnly) {
      await page.goto(`${origin}/portal?view=attendance`);
      await page.getByRole("heading", { name: "Attendance", exact: true }).waitFor();
      const lesson = state.sessions.find((item) => item.date === tomorrow);
      const dateLabel = new Date(lesson.startsAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Dubai",
      });
      await page.getByRole("button", { name: new RegExp(`^${dateLabel} ·`) }).click();
      await page.getByRole("button", { name: "Change lesson", exact: true }).click();
      await page.getByRole("radio", { name: "Cancel lesson", exact: true }).check();
      await page.getByLabel("Reason", { exact: true }).fill("Review cancellation costs");
      await page.getByRole("button", { name: "Review cancellation", exact: true }).click();
      const review = page.getByRole("dialog");
      await review
        .getByRole("region", { name: "Student charges and balances", exact: true })
        .waitFor();
      await review.getByText("Student charges", { exact: true }).waitFor();
      await review.getByRole("region", { name: "Teacher earnings", exact: true }).waitFor();
      assert.equal(
        await review.getByText("No changes to teacher earnings.", { exact: true }).count(),
        0,
      );
      assert.equal(
        state.sessions.find((item) => item.id === lesson.id).status,
        "planned",
        "Financial review cannot apply cancellation",
      );
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      );
      await page.screenshot({
        path: `${output}/admin-cancellation-finance-review.png`,
        fullPage: true,
      });
      await review.getByRole("button", { name: "Confirm changes", exact: true }).click();
      await review.waitFor({ state: "hidden" });
      assert.equal(state.sessions.find((item) => item.id === lesson.id).status, "cancelled");
      await context.close();
      console.log(
        "Admin financial review passed: student charges, teacher earnings, mobile fit and explicit apply",
      );
      continue;
    }
    if (role === "student") {
      assert.doesNotMatch(await page.locator("main").innerText(), /\bcohorts?\b/i);
      assert.equal(await page.getByRole("button", { name: "Schedule", exact: true }).count(), 0);
      await page.waitForTimeout(400);
      const beforeNavigation = reads.filter((r) =>
        r.path.includes("/functions/v1/course-platform"),
      ).length;
      const homeworkBeforeNavigation = reads.filter((r) =>
        r.path.endsWith("/lesson_homework_register"),
      ).length;
      await page.locator('button[data-widget-open="Up next"]').click();
      await page.getByRole("heading", { name: "Attendance", exact: true }).waitFor();
      assert.ok(new URL(page.url()).searchParams.get("view") === "attendance");
      await page.waitForTimeout(400);
      assert.equal(
        reads.filter((r) => r.path.includes("/functions/v1/course-platform")).length,
        beforeNavigation,
        "Student navigation reuses the course snapshot",
      );
      assert.equal(
        reads.filter((r) => r.path.endsWith("/lesson_homework_register")).length,
        homeworkBeforeNavigation,
        "Student navigation reuses loaded homework",
      );
      if (studentLoadingOnly) {
        const nav = page
          .getByRole("navigation", { name: "Portal navigation", exact: true })
          .first();
        for (const name of ["Overview", "Homework", "Overview", "Attendance", "Overview"])
          await nav.getByRole("button", { name, exact: true }).click();
        await page.waitForTimeout(400);
        assert.equal(
          reads.filter((r) => r.path.includes("/functions/v1/course-platform")).length,
          beforeNavigation,
          "Repeated student navigation does not refetch the workspace",
        );
        await page.evaluate(() => window.dispatchEvent(new Event("online")));
        await page.waitForResponse((response) =>
          new URL(response.url()).pathname.includes("/functions/v1/course-platform"),
        );
        assert.equal(
          reads.filter((r) => r.path.includes("/functions/v1/course-platform")).length,
          beforeNavigation + 1,
          "Reconnect still refreshes the student workspace",
        );
        await context.close();
        console.log("Student: navigation reuses loaded data and reconnect refreshes the workspace");
        continue;
      }
      await page.goto(`${origin}/portal?view=schedule`);
      await page.getByRole("heading", { name: "Attendance", exact: true }).waitFor();
      await page.waitForURL(/view=attendance/);
      await page.goto(`${origin}/portal`);
      await page.getByRole("heading", { name: /Good (morning|afternoon|evening), Maya/ }).waitFor();
    }
    await page.screenshot({ path: `${output}/${role}-overview.png`, fullPage: true });
    const views = billingPricesOnly
      ? ["billing"]
      : role === "student"
        ? ["attendance", "assignments", "performance", "billing", "announcements"]
        : ["classes", "attendance", "assignments", "performance", "payments", "announcements"];
    for (const view of views) {
      await page.goto(`${origin}/portal?view=${view}`);
      await page.locator("main h1").first().waitFor();
      assert.equal(await page.getByText("Course workspace", { exact: true }).count(), 0);
      assert.equal(await page.getByText("Portal data could not be loaded").count(), 0);
      if (role === "student") {
        assert.doesNotMatch(await page.locator("main").innerText(), /\bcohorts?\b/i);
      }
      if (view === "billing") {
        await page.getByRole("heading", { name: "Billing & payments" }).waitFor();
        await page.getByRole("heading", { name: "Tuition coverage", exact: true }).waitFor();
        const lesson = state.sessions.find((lesson) => lesson.date === tomorrow);
        const localLessonDate = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Vladivostok",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(new Date(lesson.startsAt));
        await page.getByRole("button", { name: new RegExp(`^${localLessonDate} ·`) }).click();
        const localLessonTime = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Vladivostok",
          hour: "2-digit",
          minute: "2-digit",
          timeZoneName: "short",
        }).format(new Date(lesson.startsAt));
        await page.getByText(`${localLessonTime} · lesson tuition`, { exact: true }).waitFor();
        assert.match(localLessonTime, /22:00/);
        assert.match(
          await page.getByText(/is the last fully funded lesson\./).innerText(),
          /22:00/,
        );
        const paymentHistory = page.getByRole("button", { name: /Payment history/ });
        if ((await paymentHistory.getAttribute("aria-expanded")) !== "true")
          await paymentHistory.click();
        assert.ok(
          (await page.locator("body").innerText()).includes(
            billingPricesOnly ? "367.50" : "150.00",
          ),
        );
      }
      if (view === "payments")
        await page.getByRole("heading", { name: "Payments & earnings" }).waitFor();
      if (billingPricesOnly)
        await page.evaluate(() => {
          document.activeElement instanceof HTMLElement && document.activeElement.blur();
          window.scrollTo(0, 0);
        });
      await page.screenshot({ path: `${output}/${role}-${view}.png`, fullPage: true });
    }
    if (billingPricesOnly) {
      const price = page.getByTestId("tuition-price");
      assert.match(await price.locator("s").innerText(), /300\.00/);
      assert.match(await price.innerText(), /245\.00/);
      await price.getByText("18% discount", { exact: true }).waitFor();
      assert.match(await price.innerText(), /You save.*55\.00/);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({
        path: `${output}/student-billing-discount-mobile.png`,
        fullPage: true,
      });
      await page.getByRole("button", { name: "Language", exact: true }).click();
      await page.getByRole("menuitem", { name: "Русский" }).click();
      await page.getByText("Скидка 18%", { exact: true }).waitFor();
      await page.screenshot({ path: `${output}/student-billing-discount-ru.png`, fullPage: true });
      await context.close();
      console.log("Student discount pricing: desktop, mobile and Russian passed");
      continue;
    }
    if (!cancellationOnly) {
      // The same synthetic workflows must remain usable in Russian.
      await page.getByRole("button", { name: "Language", exact: true }).click();
      await page.getByRole("menuitem", { name: "Русский" }).click();
      await page.getByRole("button", { name: "Настройки", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: /^Настройки аккаунта/ })
        .click();
      await page
        .getByRole("dialog")
        .getByRole("heading", { name: "Настройки аккаунта", exact: true })
        .waitFor();
      await page.getByRole("dialog").getByRole("button", { name: "Закрыть", exact: true }).click();
      for (const view of ["overview", ...views, "notifications"]) {
        await page.goto(`${origin}/portal?view=${view}`);
        await page
          .locator("main h1")
          .first()
          .filter({ hasText: /[А-Яа-я]/ })
          .waitFor();
        assert.equal(await page.locator("html").getAttribute("lang"), "ru-RU");
        assert.equal(await page.evaluate(() => localStorage.getItem("gou-locale")), "ru");
        assert.equal(
          await page.getByRole("button", { name: "Attendance", exact: true }).count(),
          0,
        );
        await page.setViewportSize({ width: 390, height: 844 });
        const dimensions = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          innerWidth,
        ]);
        assert.ok(dimensions[0] <= dimensions[1] + 1, `${role}/${view} Russian mobile overflow`);
        await page.screenshot({ path: `${output}/${role}-${view}-ru-mobile.png`, fullPage: true });
        await page.setViewportSize({ width: 1440, height: 1050 });
      }
      await page.reload();
      await page.getByRole("button", { name: "Язык", exact: true }).click();
      await page.getByRole("menuitem", { name: "English", exact: true }).click();
      assert.equal(await page.evaluate(() => localStorage.getItem("gou-locale")), "en");
    }
    if (role === "teacher") {
      await page.goto(`${origin}/portal?view=attendance`);
      await page.getByRole("heading", { name: "Attendance", exact: true }).waitFor();
      const upcoming = state.sessions.find((l) => l.date === tomorrow);
      // Select the full accessible date so decorative status marks don't affect the locator.
      const calendarDate = (value) =>
        new Date(value).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "Asia/Dubai",
        });
      await page
        .getByRole("button", { name: new RegExp(`^${calendarDate(`${tomorrow}T12:00Z`)} ·`) })
        .click();
      await page.getByRole("button", { name: /^late$/i }).click();
      await page.getByText("Maya Chen marked late", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Save register" }).count(), 0);
      assert.equal(await page.getByRole("button", { name: "Confirm changes" }).count(), 0);
      assert.equal(
        state.sessions.find((l) => l.id === upcoming.id)?.attendance?.[student]?.status,
        "late",
      );
      await page.goto(`${origin}/portal?view=attendance`);
      await page.getByRole("heading", { name: "Attendance", exact: true }).waitFor();
      const past = state.sessions.find((l) => l.startsAt < now);
      const pastDay = page.getByRole("button", {
        name: new RegExp(`^${calendarDate(past.startsAt)} ·`),
      });
      // A previous-month lesson can be outside the calendar's six visible weeks.
      if ((await pastDay.count()) === 0)
        await page.getByRole("button", { name: "Previous month", exact: true }).click();
      await pastDay.click();
      await page.getByRole("button", { name: /^excused$/i }).click();
      await page.getByText("Maya Chen marked excused", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Save register" }).count(), 0);
      assert.equal(
        await page.getByRole("button", { name: "Review historical correction" }).count(),
        0,
      );
      assert.equal(
        state.sessions.find((l) => l.id === past.id).attendance?.[student]?.status,
        "excused",
      );
      // Cancel a completed past register directly from attendance.
      await page.getByRole("button", { name: "Change lesson", exact: true }).click();
      await page.screenshot({
        path: `${output}/teacher-attendance-cancellation-form.png`,
        fullPage: true,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      const cancellationWidth = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        innerWidth,
      ]);
      assert.ok(
        cancellationWidth[0] <= cancellationWidth[1] + 1,
        "Attendance cancellation form fits mobile",
      );
      await page.screenshot({
        path: `${output}/teacher-attendance-cancellation-mobile.png`,
        fullPage: true,
      });
      await page.setViewportSize({ width: 1440, height: 1050 });
      await page.getByRole("radio", { name: "Cancel lesson", exact: true }).check();
      const lessonCountBeforeCancellation = state.sessions.length;
      assert.equal(
        await page.getByLabel("Reason", { exact: true }).inputValue(),
        "Changed by teacher",
      );
      await page.getByRole("button", { name: "Review cancellation", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByText(/Its purchase carries to the replacement/)
        .waitFor();
      assert.equal(
        await page
          .getByRole("region", { name: "Student charges and balances", exact: true })
          .count(),
        0,
      );
      await page.getByRole("button", { name: "Confirm changes", exact: true }).click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.getByText("Lesson cancelled and replacement scheduled", { exact: true }).waitFor();
      assert.equal(state.sessions.find((lesson) => lesson.id === past.id).status, "cancelled");
      assert.equal(
        state.sessions.find((lesson) => lesson.id === past.id).attendance[student].status,
        "excused",
      );
      const replacements = state.sessions.filter((lesson) => lesson.predecessors.includes(past.id));
      assert.equal(replacements.length, 1);
      assert.equal(state.sessions.length, lessonCountBeforeCancellation + 1);
      if (openEnded)
        assert.equal(state.courses[0].end, null, "Cancellation keeps the cohort open-ended");
      await page.screenshot({ path: `${output}/teacher-attendance-cancelled.png`, fullPage: true });
      // Edit the upcoming register date in place from attendance.
      await page.goto(`${origin}/portal?view=attendance`);
      await page.getByRole("heading", { name: "Attendance", exact: true }).waitFor();
      await page
        .getByRole("button", { name: new RegExp(`^${calendarDate(upcoming.startsAt)} ·`) })
        .click();
      await page.getByRole("button", { name: "Change lesson", exact: true }).click();
      await page.getByLabel("New lesson date", { exact: true }).fill(addDays(today, 2));
      await page.getByLabel("Start time", { exact: true }).fill("17:30");
      assert.equal(
        await page.getByLabel("Reason", { exact: true }).inputValue(),
        "Changed by teacher",
      );
      await page.screenshot({
        path: `${output}/teacher-attendance-reschedule-form.png`,
        fullPage: true,
      });
      await page.getByRole("button", { name: "Review date change", exact: true }).click();
      await page.getByText("Previously:", { exact: false }).waitFor();
      await page.screenshot({
        path: `${output}/teacher-attendance-reschedule-review.png`,
        fullPage: true,
      });
      await page.getByRole("button", { name: "Confirm changes", exact: true }).click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      assert.equal(
        state.sessions.find((lesson) => lesson.id === upcoming.id).startsAt,
        `${addDays(today, 2)}T13:30:00.000Z`,
      );
      assert.equal(state.sessions.length, lessonCountBeforeCancellation + 1);
      assert.ok(state.sessions.find((lesson) => lesson.id === upcoming.id).attendance);
      await page.goto(`${origin}/portal?view=classes`);
      await page.getByText("English B2 · Autumn", { exact: true }).first().click();
      await page.getByRole("button", { name: "schedule", exact: true }).click();
      await page.getByRole("radio", { name: "Cancel lesson", exact: true }).check();
      await page.getByLabel("Reason", { exact: true }).fill("Teacher unavailable");
      await page.getByRole("button", { name: "Review cancellation", exact: true }).click();
      await page.getByRole("button", { name: "Confirm changes" }).click();
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      assert.equal(state.sessions.length, lessonCountBeforeCancellation + 2);
      assert.equal(state.sessions.filter((l) => l.predecessors.length > 0).length, 2);
      await page.getByRole("button", { name: /^Lessons/ }).click();
      await page.screenshot({ path: `${output}/teacher-class-schedule.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const view of ["overview", role === "student" ? "billing" : "payments", "attendance"]) {
      await page.goto(`${origin}/portal?view=${view}`);
      await page.locator("main h1").first().waitFor();
      const width = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        viewport: innerWidth,
      }));
      assert.ok(
        width.content <= width.viewport + 1,
        `${role}/${view} overflows on mobile: ${JSON.stringify(width)}`,
      );
      await page.screenshot({ path: `${output}/${role}-${view}-mobile.png`, fullPage: true });
    }
    await context.close();
    console.log(`${role}: overview, teaching pages, finances and mobile layouts passed`);
  }
  if (
    !billingPricesOnly &&
    !staffLoadingOnly &&
    !studentLoadingOnly &&
    !financeReviewOnly &&
    !studentViewOnly
  )
    assert.ok(applied >= 2, "Attendance and cancellation pass through reviewed engine commands");
  assert.deepEqual(errors, []);
  assert.deepEqual(
    legacyWrites,
    [],
    "No restored action writes to the retired calendar or financial APIs",
  );
  console.log(`Browser integration passed; screenshots in ${output}`);
} finally {
  await browser.close();
}
