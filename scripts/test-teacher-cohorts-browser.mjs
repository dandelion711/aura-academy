// Start Vite first. Every Supabase request is intercepted; these tests never create live accounts.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import {
  emptyState,
  execute,
  preview,
  balances,
  addDays,
  localTime,
} from "../src/lib/course-platform/domain.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const { filterCourseState } = await import("../src/lib/course-platform/access.ts");
const { teacherReview } = await import("../src/lib/course-platform/teacher-review.ts");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for this intercepted test");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-teacher-cohorts";
mkdirSync(output, { recursive: true });
const now = new Date().toISOString(),
  today = now.slice(0, 10),
  start = addDays(today, 2),
  end = addDays(today, 23);
const admin = {
  id: "30000000-0000-4000-8000-000000000001",
  role: "teacher",
  full_name: "Cohort Teacher",
  email: "admin@example.invalid",
  status: "active",
};
const student = {
  id: "10000000-0000-4000-8000-000000000001",
  role: "student",
  full_name: "Existing Student",
  email: "existing@example.invalid",
  status: "active",
  class_enrollments: [],
  billing_accounts: null,
  cohort_student_billing: [],
};
const teacher = {
  id: "20000000-0000-4000-8000-000000000001",
  role: "teacher",
  full_name: "Test Teacher",
  email: "teacher@example.invalid",
  status: "active",
  class_teachers: [],
};
const createdId = "10000000-0000-4000-8000-000000000002";
const secondCreatedId = "10000000-0000-4000-8000-000000000003";
const actor = { id: admin.id, role: "teacher", active: true };
const user = {
  id: admin.id,
  email: admin.email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: now,
};
const expiry = Math.floor(Date.now() / 1000) + 3600;
const jwt =
  [
    { alg: "HS256", typ: "JWT" },
    { sub: admin.id, aud: "authenticated", role: "authenticated", exp: expiry },
  ]
    .map((v) => Buffer.from(JSON.stringify(v)).toString("base64url"))
    .join(".") + ".test";
const session = {
  access_token: jwt,
  refresh_token: "synthetic-refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: expiry,
  user,
};
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const errors = [];
let state = execute(
    emptyState(),
    [
      {
        id: "seed-1",
        type: "course.create",
        reason: "Seed assigned cohort",
        data: {
          id: "assigned",
          name: "Assigned cohort",
          start,
          end,
          timezone: "Asia/Shanghai",
          subjects: [{ id: "speaking", name: "Speaking" }],
        },
      },
      {
        id: "seed-2",
        type: "plan.set",
        courseId: "assigned",
        reason: "Assign teacher",
        data: {
          series: "assigned-plan",
          subjectId: "speaking",
          from: start,
          days: [1],
          time: "12:00",
          minutes: 60,
          teachers: [admin.id],
        },
      },
      {
        id: "seed-3",
        type: "course.status",
        courseId: "assigned",
        reason: "Activate",
        data: { status: "active" },
      },
      {
        id: "seed-managers",
        type: "course.managers",
        courseId: "assigned",
        reason: "Explicit management grant",
        data: { teacherIds: [admin.id] },
      },
      {
        id: "seed-4",
        type: "course.create",
        reason: "Seed unrelated cohort",
        data: {
          id: "unrelated",
          name: "Unrelated cohort",
          start,
          end,
          timezone: "Asia/Shanghai",
          subjects: [{ id: "writing", name: "Writing" }],
        },
      },
      {
        id: "seed-5",
        type: "plan.set",
        courseId: "unrelated",
        reason: "Other assignment",
        data: {
          series: "other-plan",
          subjectId: "writing",
          from: start,
          days: [2],
          time: "12:00",
          minutes: 60,
          teachers: [teacher.id],
        },
      },
      {
        id: "seed-6",
        type: "course.status",
        courseId: "unrelated",
        reason: "Activate",
        data: { status: "active" },
      },
      {
        id: "seed-teaching-1",
        type: "course.create",
        reason: "Teaching without management",
        data: {
          id: "teaching-only",
          name: "Teaching-only cohort",
          start,
          end,
          timezone: "Asia/Shanghai",
          subjects: [{ id: "reading", name: "Reading" }],
        },
      },
      {
        id: "seed-teaching-2",
        type: "plan.set",
        courseId: "teaching-only",
        reason: "Teaching assignment",
        data: {
          series: "teaching-only-plan",
          subjectId: "reading",
          from: start,
          days: [2],
          time: "09:00",
          minutes: 60,
          teachers: [admin.id],
        },
      },
      {
        id: "seed-teaching-3",
        type: "course.status",
        courseId: "teaching-only",
        reason: "Activate",
        data: { status: "active" },
      },
    ],
    { id: "seed-admin", role: "admin", active: true },
    now,
    0,
  ),
  profiles = [admin, student, teacher],
  accountCalls = 0,
  linkCalls = 0,
  saveCalls = 0,
  loseSaveResponse = true;
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    timezoneId: "Asia/Shanghai",
  });
  await context.routeWebSocket("**", (socket) => socket.close());
  await context.addInitScript((id) => {
    localStorage.setItem(`aura-install-invitation:${id}`, "never");
  }, admin.id);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(`${backend}/**`, async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const send = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*", "content-range": "0-0/0" },
        body: JSON.stringify(data),
      });
    if (request.method() === "OPTIONS") return send({});
    if (url.pathname === "/auth/v1/token") return send(session);
    if (url.pathname === "/auth/v1/user") return send(user);
    if (url.pathname === "/rest/v1/profiles") {
      if (url.searchParams.has("id")) return send(admin);
      return send(
        profiles.filter(
          (p) => p.role === (url.searchParams.get("role")?.replace("eq.", "") || p.role),
        ),
      );
    }
    if (url.pathname.includes("/functions/v1/manage-user")) {
      const body = request.postDataJSON();
      assert.equal(body.action, "create");
      assert.equal(body.role, "student");
      accountCalls++;
      const id = accountCalls === 1 ? createdId : secondCreatedId;
      profiles.push({
        id,
        role: "student",
        full_name: body.fullName,
        email: body.email,
        status: "active",
      });
      return send({ user: { id, email: body.email } }, 201);
    }
    if (url.pathname.includes("/functions/v1/student-login-link")) {
      const body = request.postDataJSON();
      assert.equal(body.action, "create");
      assert.ok([createdId, secondCreatedId].includes(body.studentId));
      linkCalls++;
      return send(
        {
          id: crypto.randomUUID(),
          token: "a".repeat(43),
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        },
        201,
      );
    }
    if (url.pathname.includes("/functions/v1/course-platform")) {
      const body = request.postDataJSON();
      if (body.action === "students")
        return send({
          students: profiles
            .filter(
              (p) =>
                p.role === "student" &&
                p.full_name.toLowerCase().includes((body.query || "").toLowerCase()),
            )
            .map((p) => ({ id: p.id, name: p.full_name, status: "active" })),
        });
      if (body.action === "load") {
        const keys = [
          ...state.courses.map((c) => c.id),
          ...state.courses.flatMap((c) => c.subjects.map((s) => `${c.id}/${s.id}`)),
          ...state.sessions.map((l) => l.id),
        ];
        return send({
          state: filterCourseState(state, admin.id, "teacher"),
          balances: [],
          now,
          identities: Object.fromEntries(keys.map((id) => [id, id])),
          people: profiles.map((p) => ({ id: p.id, name: p.full_name, role: p.role })),
          meetingUrls: {},
        });
      }
      try {
        const reviewed = preview(state, body.commands, actor, now);
        if (body.action === "preview")
          return send({
            ...teacherReview(reviewed, body.commands, admin.id),
            token: "test-review",
          });
        assert.equal(body.action, "apply");
        saveCalls++;
        state = execute(state, body.commands, actor, now, state.revision);
        if (loseSaveResponse) {
          loseSaveResponse = false;
          return send({ error: "Save response was interrupted. Review and retry." }, 503);
        }
        return send({ state: filterCourseState(state, admin.id, "teacher"), balances: [] });
      } catch (failure) {
        return send({ error: failure.message }, 400);
      }
    }
    return send([]);
  });

  await page.goto(`${origin}/login`);
  await page.waitForFunction(
    () => document.querySelector('button[type="submit"]')?.disabled === false,
  );
  await page.getByLabel("Email address", { exact: true }).fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
  await page.getByRole("button", { name: /^Sign in(?: securely)?$/ }).click();
  await page.locator("aside").getByRole("button", { name: "My cohorts", exact: true }).click();
  await page.getByRole("heading", { name: "Assigned cohort", exact: true }).waitFor();
  assert.equal(await page.getByText("Unrelated cohort", { exact: true }).count(), 0);
  assert.equal(
    await page.getByRole("heading", { name: "Teaching-only cohort", exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  assert.equal(
    await page.getByText("Payments", { exact: true }).count(),
    2,
    "Initial payment setup is available to teachers",
  );

  assert.equal(await page.getByLabel("Course finishes by").count(), 0);
  await page.getByLabel("Cohort name", { exact: true }).fill("Streamlined teacher cohort");
  await page.getByLabel("Course language", { exact: true }).selectOption("ENG");
  await page.getByLabel("Beginning date", { exact: true }).fill(start);
  await page.getByLabel("Regular teaching ends (optional)", { exact: true }).fill(end);
  await page.getByRole("button", { name: "Continue to timetables" }).click();
  await page.getByLabel("Subject", { exact: true }).fill("Speaking");
  await page.getByRole("button", { name: "Monday", exact: true }).click();
  assert.equal(await page.getByText("Teachers (optional)", { exact: true }).count(), 0);
  assert.equal(
    await page.getByRole("button", { name: "Remove timetable 1", exact: true }).isDisabled(),
    true,
  );
  await page.getByRole("button", { name: "Continue to students" }).click();
  await page.getByRole("button", { name: "Add Existing Student", exact: true }).click();
  await page.getByRole("button", { name: "Create new student", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("New Student");
  await page.getByLabel("Email", { exact: true }).fill("new@example.invalid");
  assert.equal(await page.getByLabel("Password", { exact: true }).count(), 0);
  await page.getByRole("button", { name: "Create account & add", exact: true }).click();
  await page.getByRole("button", { name: "Create sign-in link for New Student" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create sign-in link", exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Sign-in link").waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Continue to payments", exact: true }).click();
  await page.getByLabel("Full cohort price", { exact: true }).fill("100");
  await page.getByLabel("Discounted price for Existing Student (AED)", { exact: true }).fill("80");
  await page.getByLabel("Already paid by Existing Student (AED)", { exact: true }).fill("150");
  await page.getByLabel("Receipt reference for Existing Student", { exact: true }).fill("START-1");
  await page.getByLabel("Rate for Cohort Teacher", { exact: true }).fill("50");
  await page.getByRole("button", { name: "Review cohort", exact: true }).click();
  await page.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  assert.equal(await page.getByText("Rate to be agreed", { exact: true }).count(), 0);
  await page.screenshot({ path: `${output}/creation-review-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Save response was interrupted" }).waitFor();
  await page.getByRole("button", { name: "Update preview", exact: true }).click();
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  await page
    .getByRole("heading", { name: "Streamlined teacher cohort", exact: true, level: 2 })
    .waitFor();
  assert.equal(state.courses.length, 4);
  const created = state.courses.find((c) => c.name === "Streamlined teacher cohort");
  assert.equal(created.createdBy, admin.id);
  assert.equal(state.terms.filter((t) => t.courseId === created.id).length, 2);
  assert.equal(state.rates.filter((r) => r.courseId === created.id).length, 1);
  assert.equal(state.events.filter((e) => e.legs.some((l) => l.courseId === created.id)).length, 1);
  assert.deepEqual(
    state.plans.filter((p) => p.courseId === created.id).flatMap((p) => p.teachers),
    [admin.id],
  );
  assert.deepEqual(created.managerIds, [admin.id]);
  await page.getByRole("button", { name: "Edit details", exact: true }).click();
  await page.getByLabel("Cohort name", { exact: true }).fill("Renamed teacher cohort");
  await page.getByRole("button", { name: "Review changes", exact: true }).click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByRole("heading", { name: "Renamed teacher cohort", exact: true, level: 2 })
    .waitFor();
  await page.getByRole("button", { name: "Edit timetable", exact: true }).click();
  await page.getByLabel("Lesson time", { exact: true }).fill("18:30");
  await page.getByRole("button", { name: "Review changes", exact: true }).click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByText(/Mon.*18:30/).waitFor();
  await page.getByRole("button", { name: "End enrollment", exact: true }).first().click();
  await page.getByLabel("Leaving date", { exact: true }).fill(addDays(start, 7));
  await page.getByRole("button", { name: "Review changes", exact: true }).click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByText(new RegExp("Leaving date: " + addDays(start, 7))).waitFor();
  await page.getByRole("button", { name: "Back to cohorts", exact: true }).click();
  await page
    .getByRole("button")
    .filter({ has: page.getByRole("heading", { name: "Assigned cohort", exact: true }) })
    .click();
  await page.getByRole("button", { name: "Add student", exact: true }).click();
  await page.getByLabel("Find an existing student", { exact: true }).fill("Existing");
  await page.getByLabel("Student", { exact: true }).selectOption(student.id);
  await page.getByLabel("Joining date", { exact: true }).fill(start);
  await page.getByRole("button", { name: "Review changes", exact: true }).click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByText("Existing Student", { exact: true }).waitFor();
  await page.locator('[role="dialog"]').waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Add student", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Create new student" }).click();
  await page.getByRole("dialog").getByLabel("Full name").fill("Another Student");
  await page.getByRole("dialog").getByLabel("Email").fill("another@example.invalid");
  await page.getByRole("dialog").getByRole("button", { name: "Create student account" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create sign-in link for Another Student" })
    .click();
  await page
    .getByRole("dialog")
    .last()
    .getByRole("button", { name: "Create sign-in link", exact: true })
    .click();
  await page.getByRole("dialog").last().getByLabel("Sign-in link").waitFor();
  await page.getByRole("dialog").last().getByRole("button", { name: "Close" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Review changes" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await page.locator('[role="dialog"]').waitFor({ state: "detached" });
  await page.getByText("Another Student", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${output}/management-mobile.png`, fullPage: true });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    "Mobile teacher management must not overflow",
  );
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.screenshot({ path: `${output}/management-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("menuitem", { name: "Русский", exact: true }).click();
  await page.getByRole("heading", { name: "Мои группы", exact: true, level: 1 }).waitFor();
  await page.getByRole("button", { name: "Добавить студента", exact: true }).waitFor();
  await page.getByRole("button", { name: "Новая группа", exact: true }).click();
  await page.getByRole("heading", { name: "Создать группу", exact: true }).waitFor();
  await page.getByLabel("Название группы", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Перейти к расписанию", exact: true }).waitFor();
  await page.screenshot({ path: `${output}/creation-russian.png`, fullPage: true });
  assert.deepEqual(errors, []);
  assert.equal(accountCalls, 2);
  assert.equal(linkCalls, 2);
  console.log(
    "Teacher browser flow passed: assigned scope, five-step creation with initial payments, idempotent retry, details, timetable, enrollment, and mobile layout.",
  );
} finally {
  await browser.close();
}
