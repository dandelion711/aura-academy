// Start Vite first. Every Supabase request is intercepted; these tests never create live accounts.
import assert from "node:assert/strict";
import { formatDisplayDate } from "../src/lib/date-time.ts";
import { currencyDigits, formatCurrencyAmount } from "../src/lib/course-platform/currencies.ts";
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
const { chromium, webkit } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const { filterCourseState } = await import("../src/lib/course-platform/access.ts");
const { teacherReview } = await import("../src/lib/course-platform/teacher-review.ts");
const { visibleTeacherStudentBilling } =
  await import("../src/lib/course-platform/teacher-billing.ts");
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
const inactiveId = "10000000-0000-4000-8000-000000000004";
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
// Check actual form markup and styles with mobile WebKit without depending on its auth harness.
async function verifyWebKitLayout(source, stage) {
  if (process.env.AURA_VERIFY_WEBKIT_LAYOUT !== "1") return;
  const markup = await source.evaluate(() => {
    const clone = document.documentElement.cloneNode(true);
    clone.querySelectorAll("script").forEach((script) => script.remove());
    const selects = document.querySelectorAll("select");
    clone.querySelectorAll("select").forEach((select, index) => {
      [...select.options].forEach((option) => {
        option.toggleAttribute("selected", option.value === selects[index].value);
      });
    });
    return clone.outerHTML;
  });
  const safari = await webkit.launch({ headless: true });
  try {
    const context = await safari.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: "zh-CN",
    });
    const page = await context.newPage();
    await page.setContent(markup.replace("<head>", `<head><base href="${origin}/">`));
    for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(
        await page
          .locator(
            'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), textarea, select, button[role="combobox"]',
          )
          .evaluateAll(
            (controls) =>
              controls.length > 0 &&
              controls.every((control) => {
                const bounds = control.getBoundingClientRect();
                if (!bounds.width || !bounds.height) return true;
                const parent = control.parentElement.getBoundingClientRect();
                return (
                  bounds.left >= parent.left - 1 &&
                  bounds.right <= parent.right + 1 &&
                  bounds.right <= innerWidth + 1
                );
              }),
          ),
        `Mobile WebKit ${stage} form fields fit at ${width}px`,
      );
    }
    await page.screenshot({ path: `${output}/${stage}-webkit-mobile.png`, fullPage: true });
  } finally {
    await safari.close();
  }
}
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
        id: "seed-teaching-enrollment",
        type: "enrollment.set",
        courseId: "teaching-only",
        reason: "Student in teaching-only cohort",
        data: { studentId: student.id, from: start },
      },
      {
        id: "seed-teaching-tuition",
        type: "tuition.set",
        courseId: "teaching-only",
        reason: "Non-AED cohort payment default",
        data: { from: start, amount: 2000, currency: "CNY" },
      },
      {
        id: "seed-inactive-enrollment",
        type: "enrollment.set",
        courseId: "teaching-only",
        reason: "Inactive account with existing enrollment history",
        data: { studentId: inactiveId, from: start },
      },
      {
        id: "seed-teaching-3",
        type: "course.status",
        courseId: "teaching-only",
        reason: "Activate",
        data: { status: "active" },
      },
      {
        id: "seed-archived",
        type: "course.create",
        reason: "Seed inactive directory record",
        data: { id: "archived", name: "Archived cohort", start, end, timezone: "Asia/Shanghai" },
      },
      {
        id: "seed-archived-manager",
        type: "course.managers",
        courseId: "archived",
        reason: "Explicit management grant",
        data: { teacherIds: [admin.id] },
      },
      {
        id: "seed-archive-status",
        type: "course.status",
        courseId: "archived",
        reason: "Inactive directory record",
        data: { status: "archived" },
      },
      {
        id: "seed-finished",
        type: "course.create",
        reason: "Seed completed teaching",
        data: {
          id: "finished",
          name: "Finished cohort",
          start: addDays(today, -30),
          end: addDays(today, -1),
          timezone: "Asia/Shanghai",
        },
      },
      {
        id: "seed-finished-manager",
        type: "course.managers",
        courseId: "finished",
        reason: "Explicit management grant",
        data: { teacherIds: [admin.id] },
      },
      {
        id: "seed-finished-enrollment",
        type: "enrollment.set",
        courseId: "finished",
        reason: "Past student remains available for wrap-up",
        data: {
          studentId: student.id,
          from: addDays(today, -30),
          until: addDays(today, -1),
          historical: true,
        },
      },
      {
        id: "seed-finished-active",
        type: "course.status",
        courseId: "finished",
        reason: "Publish before finishing",
        data: { status: "active" },
      },
      {
        id: "seed-finished-status",
        type: "course.status",
        courseId: "finished",
        reason: "Teaching complete",
        data: { status: "finished" },
      },
    ],
    { id: "seed-admin", role: "admin", active: true },
    now,
    0,
  ),
  profiles = [
    admin,
    student,
    teacher,
    {
      ...student,
      id: inactiveId,
      full_name: "Inactive Student",
      email: "inactive@example.invalid",
      status: "paused",
    },
  ],
  accountCalls = 0,
  linkCalls = 0,
  failNextLink = false,
  saveCalls = 0,
  loseSaveResponse = true;
const accountPasswords = new Map();
const studentLinkCalls = new Map();
const setupDrafts = new Map();
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    timezoneId: "Asia/Shanghai",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await context.routeWebSocket("**", (socket) => socket.close());
  await context.addInitScript((id) => {
    localStorage.setItem(`aura-install-invitation:${id}`, "never");
    window.__readClipboard = navigator.clipboard.readText.bind(navigator.clipboard);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        async writeText(value) {
          if (window.__denyClipboard) throw new Error("Clipboard unavailable");
          window.__clipboardText = value;
        },
      },
    });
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
    if (url.pathname === "/rest/v1/rpc/save_cohort_setup_draft") {
      const body = request.postDataJSON();
      assert.equal(body.p_owner, admin.id);
      assert.ok(!JSON.stringify(body).includes("new-student-password"));
      const previous = setupDrafts.get(body.p_id);
      assert.equal(body.p_version, previous?.version ?? 0);
      const version = (previous?.version ?? 0) + 1;
      setupDrafts.set(body.p_id, {
        id: body.p_id,
        owner_id: admin.id,
        payload: body.p_payload,
        step: body.p_step,
        version,
        updated_at: new Date().toISOString(),
      });
      return send(version);
    }
    if (url.pathname === "/rest/v1/cohort_setup_drafts") {
      assert.equal(url.searchParams.get("owner_id"), `eq.${admin.id}`);
      const id = url.searchParams.get("id")?.replace("eq.", "");
      if (request.method() === "DELETE") {
        setupDrafts.delete(id);
        return send(null);
      }
      return send(id ? (setupDrafts.get(id) ?? null) : [...setupDrafts.values()]);
    }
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
      assert.ok(body.password.length >= 8);
      accountPasswords.set(id, body.password);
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
      assert.ok([student.id, createdId, secondCreatedId].includes(body.studentId));
      studentLinkCalls.set(body.studentId, (studentLinkCalls.get(body.studentId) ?? 0) + 1);
      linkCalls++;
      if (failNextLink) {
        failNextLink = false;
        return send({ error: "temporarily_unavailable" }, 503);
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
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
          studentBilling: visibleTeacherStudentBilling(state, admin.id, "teacher", now),
          now,
          identities: Object.fromEntries(keys.map((id) => [id, id])),
          people: profiles.map((p) => ({
            id: p.id,
            name: p.full_name,
            role: p.role,
            status: p.status,
          })),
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
        for (const course of state.courses) setupDrafts.delete(course.id);
        if (loseSaveResponse) {
          loseSaveResponse = false;
          return send({ error: "Save response was interrupted. Review and retry." }, 503);
        }
        return send({
          state: filterCourseState(state, admin.id, "teacher"),
          balances: [],
          studentBilling: visibleTeacherStudentBilling(state, admin.id, "teacher", now),
        });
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
  await page
    .locator('aside, nav[aria-label="Portal navigation"]')
    .getByRole("button", { name: "My cohorts", exact: true })
    .click();
  await page.getByRole("heading", { name: "Assigned cohort", exact: true }).waitFor();
  const inactiveCohorts = page.getByRole("switch", { name: "Show inactive cohorts", exact: true });
  assert.equal(await inactiveCohorts.isChecked(), false);
  assert.equal(
    await page.getByRole("heading", { name: "Archived cohort", exact: true }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("heading", { name: "Finished cohort", exact: true }).count(),
    0,
  );
  await inactiveCohorts.check();
  await page.getByRole("heading", { name: "Archived cohort", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Finished cohort", exact: true }).waitFor();
  await page.getByRole("heading", { name: "Finished cohort", exact: true }).locator("..").click();
  await page
    .getByText(
      "Teaching has finished. History and final payments remain available. Reopen the cohort to resume teaching.",
      { exact: true },
    )
    .waitFor();
  await page.getByText("Existing Student", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Record payment", exact: true }).count(), 1);
  assert.equal(await page.getByRole("button", { name: "Add student", exact: true }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "End enrollment", exact: true }).count(), 0);
  await page.getByRole("button", { name: "Back to cohorts", exact: true }).click();
  await inactiveCohorts.uncheck();
  assert.equal(
    await page.getByRole("heading", { name: "Finished cohort", exact: true }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("heading", { name: "Archived cohort", exact: true }).count(),
    0,
  );
  assert.equal(await page.getByText("Unrelated cohort", { exact: true }).count(), 0);
  assert.equal(
    await page.getByRole("heading", { name: "Teaching-only cohort", exact: true }).count(),
    1,
  );
  const managedGroup = page.getByRole("region", { name: "Cohorts you manage", exact: true });
  const viewGroup = page.getByRole("region", { name: "Cohorts you can view", exact: true });
  assert.equal(
    await managedGroup.getByRole("heading", { name: "Assigned cohort", exact: true }).count(),
    1,
  );
  assert.equal(
    await managedGroup.getByRole("heading", { name: "Teaching-only cohort", exact: true }).count(),
    0,
  );
  assert.equal(
    await viewGroup.getByRole("heading", { name: "Teaching-only cohort", exact: true }).count(),
    1,
  );
  assert.equal(await viewGroup.getByText("Manage cohort →", { exact: true }).count(), 0);
  await page.screenshot({ path: `${output}/cohort-access-groups.png`, fullPage: true });
  await viewGroup.getByRole("button", { name: /Teaching-only cohort/ }).click();
  await page
    .getByRole("heading", { name: "Teaching-only cohort", exact: true, level: 1 })
    .waitFor();
  const billingSummary = page.getByRole("definition");
  const inactiveRoster = page.getByRole("switch", { name: "Show inactive students", exact: true });
  assert.equal(await inactiveRoster.isChecked(), false);
  assert.equal(await page.getByText("Inactive Student", { exact: true }).count(), 0);
  await inactiveRoster.check();
  await page.getByText("Inactive Student", { exact: true }).waitFor();
  await inactiveRoster.uncheck();
  assert.equal(await page.getByText("Inactive Student", { exact: true }).count(), 0);
  assert.ok((await billingSummary.count()) >= 4, "Teaching cohorts show student billing totals");
  for (const label of ["Due now", "Current balance", "Unpaid tuition", "Paid through"])
    await page.getByText(label, { exact: true }).waitFor();
  await page.screenshot({ path: `${output}/student-billing-desktop.png`, fullPage: true });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `Student billing fits at ${width}px`,
    );
  }
  await page.screenshot({ path: `${output}/student-billing-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1050 });
  for (const action of [
    "Edit details",
    "Edit timetable",
    "Add timetable",
    "Add student",
    "End enrollment",
  ])
    assert.equal(
      await page.getByRole("button", { name: action, exact: true }).count(),
      0,
      `${action} requires manager assignment`,
    );
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  assert.match(
    await page.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /CNY/,
  );
  await page.getByRole("button", { name: "Currency", exact: true }).click();
  await page.getByLabel("Search currencies", { exact: true }).fill("EUR");
  await page.getByRole("option").filter({ hasText: "EUR" }).click();
  assert.match(
    await page.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /EUR/,
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  assert.match(
    await page.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /CNY/,
  );
  await page.getByLabel("Amount", { exact: true }).fill("20");
  await page
    .getByLabel("Payment reference or note", { exact: true })
    .fill("Teaching-only direct receipt");
  await page.screenshot({ path: `${output}/record-payment-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "Review payment", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByText("Teaching-only direct receipt", { exact: false })
    .waitFor();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Back to cohorts", exact: true }).click();
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  await page.getByLabel("Course finishes by", { exact: true }).waitFor();
  assert.equal(
    await page.getByText("Payments", { exact: true }).count(),
    2,
    "Initial payment setup is available to teachers",
  );

  await page.getByLabel("Course finishes by", { exact: true }).selectOption("sessions");
  await page.getByLabel("Target lessons", { exact: true }).fill("3");
  await page.getByLabel("Cohort name", { exact: true }).fill("Streamlined teacher cohort");
  await page.getByRole("checkbox", { name: "Attendance scores", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "Homework scores", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "Exams", exact: true }).uncheck();
  await page.getByLabel("Course language", { exact: true }).selectOption("ENG");
  await page.getByLabel("Start date", { exact: true }).fill(start);
  await page.getByLabel("Regular teaching ends (optional)", { exact: true }).fill(end);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await page.locator('input[type="date"]').evaluateAll((controls) =>
        controls.every((control) => {
          const bounds = control.getBoundingClientRect();
          const parent = control.parentElement.getBoundingClientRect();
          return bounds.left >= parent.left && bounds.right <= parent.right + 1;
        }),
      ),
      `Details date fields stay inside their containers at ${width}px`,
    );
  }
  await page.screenshot({ path: `${output}/creation-details-mobile.png`, fullPage: true });
  await verifyWebKitLayout(page, "details");
  await page.setViewportSize({ width: 1440, height: 1050 });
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
  const passwordField = page.getByLabel("Password", { exact: true });
  const initialPassword = await passwordField.inputValue();
  assert.match(initialPassword, /^[a-zA-Z2-9]{6}-[a-zA-Z2-9]{6}-[a-zA-Z2-9]{6}$/);
  const createAccountButton = page.getByRole("button", {
    name: "Create account & add",
    exact: true,
  });
  assert.ok(await createAccountButton.isDisabled());
  await page.getByLabel("Full name", { exact: true }).fill("New Student");
  await page.getByLabel("Email", { exact: true }).fill("invalid");
  assert.ok(await createAccountButton.isDisabled());
  await page.getByLabel("Email", { exact: true }).fill("new@example.invalid");
  await passwordField.fill("short");
  assert.ok(await createAccountButton.isDisabled());
  await page.getByRole("button", { name: "Generate another password", exact: true }).click();
  const generatedPassword = await passwordField.inputValue();
  assert.notEqual(generatedPassword, initialPassword);
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  assert.equal(await passwordField.getAttribute("type"), "text");
  await page.getByRole("button", { name: "Hide password", exact: true }).click();
  assert.equal(await passwordField.getAttribute("type"), "password");
  assert.equal(await createAccountButton.isDisabled(), false);
  await page.getByRole("button", { name: "Create account & add", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const signIn = page.getByRole("button", {
    name: "Copy login details for New Student",
    exact: true,
  });
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("button")).some(
      (button) =>
        button.getAttribute("aria-label") === "Copy login details for New Student" &&
        !button.disabled,
    ),
  );
  assert.equal(await signIn.textContent(), "Copy login details");
  assert.ok((await signIn.boundingBox()).height >= 44);
  await page.screenshot({ path: `${output}/creation-students-mobile.png`, fullPage: true });
  await verifyWebKitLayout(page, "students");
  await signIn.click();
  await page
    .getByRole("region", { name: "New Student", exact: true })
    .getByRole("status")
    .waitFor();
  const copiedDetails = await page.evaluate(() => window.__clipboardText);
  assert.equal(
    copiedDetails,
    `Login: new@example.invalid\nPassword: ${generatedPassword}\nhttps://aura-academy.uk/sign-in#token=${"a".repeat(43)}`,
  );
  assert.equal(accountPasswords.get(createdId), generatedPassword);
  assert.equal(await page.getByRole("dialog").count(), 0, "Copy must not open a dialog");
  assert.equal(await page.locator("textarea").count(), 0, "Copy must not reveal a message field");
  await page.evaluate(() => {
    window.__denyClipboard = true;
  });
  await signIn.click();
  await page
    .getByRole("region", { name: "New Student", exact: true })
    .getByRole("status")
    .waitFor();
  assert.equal(
    await page.evaluate(() => window.__readClipboard()),
    copiedDetails,
    "The invisible fallback copies to the actual browser clipboard",
  );
  assert.equal(
    await page.locator("textarea").count(),
    0,
    "The invisible fallback must be removed immediately",
  );
  await page.evaluate(() => {
    document.__originalCopyCommand = document.execCommand;
    document.execCommand = () => false;
  });
  await signIn.click();
  await page.getByRole("region", { name: "New Student", exact: true }).getByRole("alert").waitFor();
  assert.equal(
    await page.locator("textarea").count(),
    0,
    "A denied copy must never reveal the message",
  );
  await page.evaluate(() => {
    window.__denyClipboard = false;
    document.execCommand = document.__originalCopyCommand;
  });
  await signIn.click();
  await page
    .getByRole("region", { name: "New Student", exact: true })
    .getByRole("status")
    .waitFor();
  await page.setViewportSize({ width: 1440, height: 1050 });
  // Leaving a Russian setup must explain that already-created accounts remain.
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("menuitem", { name: "Русский", exact: true }).click();
  await page.getByRole("button", { name: "К группам", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByText("Созданные учётные записи студентов останутся в списке студентов.", { exact: false })
    .waitFor();
  await page.getByRole("button", { name: "Продолжить настройку", exact: true }).click();
  await page.getByRole("button", { name: "Язык", exact: true }).click();
  await page.getByRole("menuitem", { name: "English", exact: true }).click();
  await page.getByRole("button", { name: "Continue to payments", exact: true }).click();
  await page.getByLabel("Full cohort price", { exact: true }).fill("100");
  await page.getByLabel("Discounted price for Existing Student (AED)", { exact: true }).fill("80");
  await page.getByLabel("Already paid by Existing Student (AED)", { exact: true }).fill("150");
  await page.getByLabel("Receipt reference for Existing Student", { exact: true }).fill("START-1");
  assert.equal(await page.getByRole("heading", { name: "Teacher compensation" }).count(), 0);
  assert.equal(await page.getByLabel("Rate for Cohort Teacher", { exact: true }).count(), 0);
  assert.equal(await page.getByLabel("Rate basis for Cohort Teacher", { exact: true }).count(), 0);
  assert.equal(
    await page.getByRole("button", { name: "Currency for Cohort Teacher", exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "Review cohort", exact: true }).click();
  await page.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  assert.equal(await page.getByText("Rate to be agreed", { exact: true }).count(), 0);
  assert.equal(
    await page
      .getByText("Some teacher rates are still to be agreed. Set them before approving earnings.", {
        exact: true,
      })
      .count(),
    0,
  );
  await page.screenshot({ path: `${output}/creation-review-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  const sharingDialog = page.getByRole("dialog", {
    name: "Have you shared the students’ login details?",
  });
  await sharingDialog.waitFor();
  const confirmCreation = sharingDialog.getByRole("button", {
    name: "Confirm & create cohort",
    exact: true,
  });
  assert.ok(await confirmCreation.isDisabled());
  assert.equal(saveCalls, 0, "Opening the sharing confirmation must not save the cohort");
  const newStudentDetails = sharingDialog.getByRole("region", { name: "New Student", exact: true });
  assert.equal(
    await newStudentDetails.getByLabel("Password", { exact: true }).inputValue(),
    generatedPassword,
  );
  assert.equal(
    await newStudentDetails.getByLabel("Email", { exact: true }).inputValue(),
    "new@example.invalid",
  );
  assert.equal(
    await newStudentDetails.getByLabel("Sign-in link", { exact: true }).inputValue(),
    `https://aura-academy.uk/sign-in#token=${"a".repeat(43)}`,
  );
  const existingStudentDetails = sharingDialog.getByRole("region", {
    name: "Existing Student",
    exact: true,
  });
  assert.equal(
    studentLinkCalls.get(student.id),
    undefined,
    "Opening confirmation must not replace an existing student's previously shared link",
  );
  await existingStudentDetails
    .getByRole("button", { name: "Create sign-in link", exact: true })
    .click();
  await existingStudentDetails.getByLabel("Sign-in link", { exact: true }).waitFor();
  assert.equal(
    studentLinkCalls.get(createdId),
    1,
    "The confirmation must preserve the link already shared with the new student",
  );
  await newStudentDetails.getByRole("button", { name: "Copy login details", exact: true }).click();
  await newStudentDetails.getByRole("status").waitFor();
  assert.ok(
    (await page.evaluate(() => window.__clipboardText)).includes(`Password: ${generatedPassword}`),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await sharingDialog.evaluate((dialog) => {
    dialog.scrollTop = 0;
  });
  await page.waitForFunction(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const bounds = dialog?.getBoundingClientRect();
    return bounds && bounds.top >= 0 && bounds.bottom <= innerHeight;
  });
  await page.screenshot({
    path: `${output}/cohort-sharing-confirmation-mobile.png`,
    fullPage: true,
  });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await sharingDialog.getByRole("button", { name: "Back to review", exact: true }).click();
  assert.equal(saveCalls, 0, "Cancelling the sharing confirmation must not save the cohort");
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  assert.ok(
    await confirmCreation.isDisabled(),
    "Reopening confirmation requires a fresh acknowledgement",
  );
  await sharingDialog
    .getByRole("checkbox", {
      name: "I have shared the login details with all students who need them.",
      exact: true,
    })
    .check();
  await confirmCreation.click();
  await page.getByRole("alert").filter({ hasText: "Save response was interrupted" }).waitFor();
  await page.getByRole("button", { name: "Update preview", exact: true }).click();
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  assert.ok(await confirmCreation.isDisabled());
  assert.equal(
    studentLinkCalls.get(createdId),
    1,
    "A save retry must not replace the student's shared link",
  );
  await sharingDialog
    .getByRole("checkbox", {
      name: "I have shared the login details with all students who need them.",
      exact: true,
    })
    .check();
  await confirmCreation.click();
  await page
    .getByRole("heading", { name: "Streamlined teacher cohort", exact: true, level: 1 })
    .waitFor();
  assert.equal(await page.getByRole("button", { name: "New cohort", exact: true }).count(), 0);
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByText("Streamlined teacher cohort", { exact: true })
    .waitFor();
  const rosterLink = page.getByRole("button", {
    name: "Create sign-in link for Existing Student",
    exact: true,
  });
  assert.equal(await rosterLink.textContent(), "Create sign-in link");
  const linkBounds = await rosterLink.boundingBox();
  assert.ok(linkBounds.width > 100 && linkBounds.height >= 44);
  assert.equal(await page.getByText("Timezone: Asia/Shanghai", { exact: true }).count(), 1);
  assert.equal(state.courses.length, 6);
  const created = state.courses.find((c) => c.name === "Streamlined teacher cohort");
  assert.deepEqual(created.learningFeatures, {
    classwork: true,
    homework: false,
    attendance: false,
    exams: false,
  });
  assert.equal(created.createdBy, admin.id);
  assert.equal(created.endRule, "sessions");
  assert.equal(created.target, 3);
  assert.equal(state.sessions.filter((s) => s.courseId === created.id).length, 3);
  assert.equal(state.terms.filter((t) => t.courseId === created.id).length, 2);
  assert.equal(state.rates.filter((r) => r.courseId === created.id).length, 1);
  assert.equal(state.rates.find((r) => r.courseId === created.id).basis, "share");
  assert.equal(state.rates.find((r) => r.courseId === created.id).amount, 10000);
  assert.equal(state.rates.find((r) => r.courseId === created.id).currency, "AED");
  assert.ok(
    state.earnings.filter((e) => e.courseId === created.id).every((e) => e.amount === 18000),
  );
  assert.equal(state.events.filter((e) => e.legs.some((l) => l.courseId === created.id)).length, 1);
  assert.deepEqual(
    state.plans.filter((p) => p.courseId === created.id).flatMap((p) => p.teachers),
    [admin.id],
  );
  assert.deepEqual(created.managerIds, [admin.id]);
  await page.getByRole("button", { name: "Record payment", exact: true }).first().click();
  await page.getByLabel("Amount", { exact: true }).fill("25.50");
  await page
    .getByLabel("Payment reference or note", { exact: true })
    .fill("Cash paid directly to teacher");
  await page.getByRole("button", { name: "Review payment", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByText("Cash paid directly to teacher", { exact: false })
    .waitFor();
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  await page.getByText("Payment recorded").first().waitFor();
  const directPayment = state.events.find((e) => e.reference === "Cash paid directly to teacher");
  assert.equal(directPayment.amount, 2550);
  assert.equal(directPayment.status, "settled");
  assert.equal(state.audit.find((a) => a.id === directPayment.id).actor, admin.id);
  await page.getByText(/Payment recorded.*25.*Cash paid directly to teacher/).waitFor();
  const updatedBilling = visibleTeacherStudentBilling(state, admin.id, "teacher", now).find(
    (row) => row.courseId === created.id && row.studentId === directPayment.legs[0].studentId,
  );
  const currentBalance = formatCurrencyAmount(
    updatedBilling.currentBalance / 10 ** currencyDigits(updatedBilling.currency),
    updatedBilling.currency,
    "en-GB",
  );
  const updatedSummary = page.locator("dl").filter({
    has: page.getByText(currentBalance, { exact: true }),
  });
  await updatedSummary.first().waitFor();
  assert.ok((await updatedSummary.count()) > 0, "Billing refreshes after recording a payment");
  await page.getByRole("button", { name: "Edit details", exact: true }).click();
  await page.getByLabel("Cohort name", { exact: true }).fill("Renamed teacher cohort");
  await page.getByRole("button", { name: "Review changes", exact: true }).click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page
    .getByRole("heading", { name: "Renamed teacher cohort", exact: true, level: 1 })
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
  await page
    .getByText(new RegExp("Leaving date: " + formatDisplayDate(addDays(start, 7), "en-GB")))
    .waitFor();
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
  assert.ok(
    (await page.getByRole("dialog").getByLabel("Password", { exact: true }).inputValue()).length >=
      8,
  );
  await page
    .getByRole("dialog")
    .getByLabel("Password", { exact: true })
    .fill("Teacher-chosen-password");
  failNextLink = true;
  await page.getByRole("dialog").getByRole("button", { name: "Create student account" }).click();
  const enrollmentLoginDialog = page.getByRole("dialog");
  const enrollmentDetails = enrollmentLoginDialog.getByRole("region", {
    name: "Another Student",
    exact: true,
  });
  await enrollmentDetails.getByRole("alert").waitFor();
  const enrollmentCopy = enrollmentDetails.getByRole("button", {
    name: "Copy login details for Another Student",
    exact: true,
  });
  assert.ok(await enrollmentCopy.isDisabled());
  await enrollmentDetails.getByRole("button", { name: "Create sign-in link", exact: true }).click();
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("button")).some(
      (button) =>
        button.getAttribute("aria-label") === "Copy login details for Another Student" &&
        !button.disabled,
    ),
  );
  await enrollmentCopy.click();
  await enrollmentDetails.getByRole("status").waitFor();
  assert.equal(await page.getByRole("dialog").count(), 1, "Copy must not open a nested dialog");
  assert.equal(accountPasswords.get(secondCreatedId), "Teacher-chosen-password");
  assert.equal(
    await page.evaluate(() => window.__clipboardText),
    `Login: another@example.invalid\nPassword: Teacher-chosen-password\nhttps://aura-academy.uk/sign-in#token=${"a".repeat(43)}`,
  );
  const browserStorage = await page.evaluate(() =>
    JSON.stringify({ ...localStorage, ...sessionStorage }),
  );
  assert.ok(!browserStorage.includes(generatedPassword));
  assert.ok(!browserStorage.includes("Teacher-chosen-password"));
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
  await page.getByRole("heading", { name: "Assigned cohort", exact: true, level: 1 }).waitFor();
  await page.getByRole("button", { name: "Добавить студента", exact: true }).waitFor();
  await page.getByRole("button", { name: "К группам", exact: true }).click();
  await page.getByRole("heading", { name: "Мои группы", exact: true, level: 1 }).waitFor();
  await page.getByRole("button", { name: "Новая группа", exact: true }).click();
  await page.getByRole("heading", { name: "Создать группу", exact: true }).waitFor();
  await page.getByLabel("Название группы", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Перейти к расписанию", exact: true }).waitFor();
  await page.screenshot({ path: `${output}/creation-russian.png`, fullPage: true });
  await page.getByLabel("Название группы", { exact: true }).fill("Проверка текста");
  await page.getByLabel("Язык курса", { exact: true }).selectOption("ENG");
  await page.getByLabel("Дата начала", { exact: true }).fill(start);
  await page.getByLabel("Окончание занятий (необязательно)", { exact: true }).fill(end);
  await page.getByRole("button", { name: "Перейти к расписанию", exact: true }).click();
  await page.getByLabel("Предмет", { exact: true }).fill("Разговорная практика");
  await page.getByRole("button", { name: "Понедельник", exact: true }).click();
  await page.getByLabel("Повторять каждые (недели)", { exact: true }).fill("5");
  await page.getByRole("button", { name: "Перейти к студентам", exact: true }).click();
  await page.getByRole("button", { name: "Перейти к оплате", exact: true }).click();
  await page.getByLabel("Полная стоимость обучения в группе", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Проверить группу", exact: true }).click();
  await page.getByText("Интервал: 5 недель", { exact: false }).waitFor();
  assert.doesNotMatch(
    await page.locator("main").innerText(),
    /Every 5 weeks|Weekly|lessons in the current forecast|Joins /,
  );
  await page.getByRole("button", { name: "Изменить расписания", exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await page.screenshot({ path: `${output}/review-russian-mobile.png`, fullPage: true });
  assert.deepEqual(errors, []);
  assert.equal(accountCalls, 2);
  assert.equal(linkCalls, 4);
  console.log(
    "Teacher browser flow passed: assigned scope, five-step creation with initial payments, idempotent retry, details, timetable, enrollment, and mobile layout.",
  );
} catch (failure) {
  const failedPage = browser.contexts().flatMap((context) => context.pages())[0];
  if (failedPage) {
    console.error(await failedPage.locator("body").innerText({ timeout: 5000 }));
    await failedPage.screenshot({ path: `${output}/failure.png`, fullPage: true, timeout: 5000 });
  }
  throw failure;
} finally {
  await browser.close();
}
