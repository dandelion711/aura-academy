// Start Vite first. Every Supabase request is intercepted; these tests never create live accounts.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { emptyState, addDays, localTime } from "../src/lib/course-platform/domain.ts";
import { operations } from "../src/lib/course-platform/forms.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for this intercepted test");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-cohort-admin";
mkdirSync(output, { recursive: true });
const now = new Date().toISOString(),
  today = now.slice(0, 10),
  start = addDays(today, 2),
  end = addDays(today, 23);
const admin = {
  id: "30000000-0000-4000-8000-000000000001",
  role: "admin",
  full_name: "Setup Administrator",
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
// A large intercepted snapshot exercises the actual admin portal without contacting live data.
const state = emptyState();
const profiles = [
  admin,
  teacher,
  ...Array.from({ length: 3000 }, (_, i) => ({
    ...student,
    id: `student-${i}`,
    full_name: `Student ${String(i).padStart(4, "0")}`,
    email: `student-${i}@example.invalid`,
    status: i === 1 ? "paused" : "active",
  })),
];
for (let i = 0; i < 300; i++) {
  const id = `cohort-${i}`;
  state.courses.push({
    id,
    name:
      i === 18
        ? "Cohort 018 · Finished"
        : i === 9
          ? "Archived Cohort 009"
          : `Cohort ${String(i).padStart(3, "0")}`,
    start: i === 18 ? addDays(today, -45) : start,
    end: i === 18 ? addDays(today, -1) : end,
    timezone: i === 299 ? "America/New_York" : "Asia/Shanghai",
    status: i === 18 ? "finished" : i % 10 === 0 ? "draft" : i % 9 === 0 ? "archived" : "active",
    endRule: "date",
    target: 0,
    subjects: [{ id: `subject-${i}`, name: i % 2 ? "Academic writing" : "Speaking" }],
    dueDays: 0,
    languageCode: i % 2 ? "ENG" : "ZHO",
    level: "B1",
  });
  state.plans.push({
    id: `plan-${i}`,
    series: `series-${i}`,
    courseId: id,
    subjectId: `subject-${i}`,
    from: start,
    until: addDays(end, 1),
    days: [1, 3],
    time: "17:00",
    minutes: 60,
    timezone: state.courses[i].timezone,
    every: 1,
    anchor: start,
    temporary: false,
    paused: false,
    teachers: [teacher.id],
    resourceId: null,
  });
  for (let j = 0; j < (i === 0 ? 1500 : 10); j++)
    state.enrollments.push({
      id: `enrollment-${i}-${j}`,
      courseId: id,
      studentId: `student-${i === 0 ? j : i * 10 + j}`,
      from: start,
      until: addDays(end, 1),
      pauses: [],
    });
  for (let j = 0; j < 40; j++)
    state.sessions.push({
      id: `lesson-${i}-${j}`,
      courseId: id,
      subjectId: `subject-${i}`,
      series: `series-${i}`,
      date: addDays(i === 18 ? addDays(today, -45) : start, j),
      startsAt: `${addDays(i === 18 ? addDays(today, -45) : start, j)}T09:00:00Z`,
      timezone: state.courses[i].timezone,
      minutes: 60,
      actualMinutes: null,
      teachers: [teacher.id],
      resourceId: null,
      status: "planned",
      exception: false,
      predecessors: [],
      studentCharge: true,
      teacherPay: true,
      reason: "Test lesson",
    });
}
state.terms.push({
  id: "tuition-299",
  courseId: "cohort-299",
  studentId: null,
  subjectId: null,
  from: start,
  until: null,
  amount: 2000,
  currency: "CNY",
  basis: "lesson",
  units: 1,
  percentOff: 0,
  fixedOff: 0,
});
// Historical receipts exercise defaults without changing any live data.
state.events.push(
  ...[
    ["student-2999", 4250, "CNY"],
    ["student-2998", 123, "JPY"],
  ].map(([studentId, amount, currency], index) => ({
    id: `previous-payment-${index}`,
    kind: "receipt",
    status: "settled",
    date: today,
    amount,
    currency,
    payer: studentId,
    reference: "Previous payment",
    source: null,
    reason: "Test defaults",
    legs: [{ courseId: "cohort-299", studentId, amount, currency }],
  })),
);
const testBalances = state.enrollments.map((e, i) => ({
  studentId: e.studentId,
  courseId: e.courseId,
  currency: "USD",
  outstanding: i * 100,
  dueNow: i * 100,
  sharedCredit: 0,
  accountFunds: 12500,
  sharedAccountFunds: 12500,
  credit: 0,
  received: 5000,
  coverage: [],
}));
state.audit.push(
  {
    id: "audit-a",
    actor: admin.id,
    at: now,
    command: {
      id: "cmd-a",
      type: "course.edit",
      courseId: "cohort-0",
      reason: "Corrected cohort zero dates",
      data: {},
    },
  },
  {
    id: "audit-b",
    actor: admin.id,
    at: now,
    command: {
      id: "cmd-b",
      type: "course.edit",
      courseId: "cohort-299",
      reason: "Corrected final cohort dates",
      data: {},
    },
  },
);
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const errors = [];
const reviewed = [];
const paymentRequests = [];
let failPaymentPreview = true;
let losePaymentSave = true;
let paymentCommits = 0;
let reviewFinancialChanges = false;
let applies = 0;
const erasures = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    timezoneId: "Asia/Shanghai",
  });
  await context.routeWebSocket("**", (socket) => socket.close());
  await context.addInitScript(
    (id) => localStorage.setItem(`aura-install-invitation:${id}`, "never"),
    admin.id,
  );
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route(`${backend}/**`, async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    const send = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify(data),
      });
    if (request.method() === "OPTIONS") return send({});
    if (url.pathname === "/auth/v1/token") return send(session);
    if (url.pathname === "/auth/v1/user") return send(user);
    if (url.pathname === "/rest/v1/profiles") {
      if (url.searchParams.has("id")) return send(admin);
      const filtered = profiles.filter(
        (p) => p.role === (url.searchParams.get("role")?.replace("eq.", "") || p.role),
      );
      const offset = Number(url.searchParams.get("offset") || 0),
        limit = Number(url.searchParams.get("limit") || filtered.length);
      return send(filtered.slice(offset, offset + limit));
    }
    if (url.pathname.includes("/functions/v1/course-platform")) {
      const body = request.postDataJSON();
      if (body.action === "load")
        return send({
          state,
          balances: testBalances,
          now,
          identities: Object.fromEntries(
            [
              ...state.courses.map((c) => c.id),
              ...state.courses.flatMap((c) => c.subjects.map((s) => `${c.id}/${s.id}`)),
              ...state.sessions.map((s) => s.id),
            ].map((id) => [id, id]),
          ),
          people: profiles.map((p) => ({
            id: p.id,
            name: p.full_name,
            email: p.email,
            role: p.role,
            status: p.status,
          })),
          meetingUrls: {},
        });
      if (
        ["preview", "apply"].includes(body.action) &&
        body.commands[0]?.type === "receipt.record"
      ) {
        assert.equal(
          request.headers()["x-region"],
          undefined,
          "Payment requests must not add a CORS-blocked region header",
        );
        assert.equal(url.searchParams.get("forceFunctionRegion"), "eu-central-1");
        paymentRequests.push(body);
        if (body.action === "preview") {
          if (failPaymentPreview) {
            failPaymentPreview = false;
            return route.abort("failed");
          }
          return send({
            token: "payment-review",
            lessons: [],
            before: [],
            after: [],
            teacherBefore: [],
            teacherAfter: [],
            issues: [],
          });
        }
        assert.equal(body.token, "payment-review");
        if (losePaymentSave) {
          paymentCommits++;
          losePaymentSave = false;
          return route.abort("failed");
        }
        return send({ state, balances: testBalances });
      }
      if (body.action === "preview") {
        reviewed.push(body.commands);
        return send({
          token: "synthetic-review",
          lessons: [],
          ...(body.commands.some(
            (command) => command.type === "course.status" && command.data.status === "finished",
          )
            ? {
                deprecatedLessons: state.sessions.filter((lesson) =>
                  body.commands.some(
                    (command) =>
                      command.type === "course.status" &&
                      command.data.status === "finished" &&
                      command.courseId === lesson.courseId,
                  ),
                ),
              }
            : {}),
          before: testBalances,
          after: testBalances.map((account) =>
            reviewFinancialChanges &&
            account.courseId === "cohort-299" &&
            account.studentId === "student-2999"
              ? { ...account, received: account.received + 500, sharedCredit: 500 }
              : account,
          ),
          teacherBefore: [],
          teacherAfter: [],
          issues: [],
        });
      }
      if (body.action === "apply") {
        applies++;
        return send({ state, balances: testBalances });
      }
      if (body.action === "draft") return send({});
      if (body.action === "erase") {
        erasures.push(body);
        if (erasures.length === 1) return send({ error: "Erasure test failure" });
        assert.equal(body.courseId, "cohort-299");
        assert.equal(body.confirmation, "Cohort 299");
        assert.equal(body.revision, state.revision);
        state.courses = state.courses.filter((course) => course.id !== body.courseId);
        for (const key of [
          "plans",
          "sessions",
          "enrollments",
          "terms",
          "obligations",
          "rates",
          "earnings",
          "outbox",
        ])
          state[key] = state[key].filter((row) => row.courseId !== body.courseId);
        state.revision++;
        return send({
          state,
          balances: testBalances.filter((account) => account.courseId !== body.courseId),
        });
      }
      throw new Error(`Unexpected course action ${body.action}`);
    }
    return send([]);
  });
  await page.goto(`${origin}/login`);
  await page.locator('button[type="submit"].lg-button').waitFor();
  await page.waitForFunction(
    () => document.querySelector('button[type="submit"]')?.disabled === false,
  );
  await page.getByLabel("Email address", { exact: true }).fill(admin.email);
  await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
  await page.getByRole("button", { name: /^Sign in(?: securely)?$/ }).click();
  // Everyday admin work uses the same teaching screens; cohort editing has one entry point.
  const navigation = page.locator('aside nav, nav[aria-label="Portal navigation"]');
  await page.getByText("Today’s teaching plan", { exact: true }).first().waitFor();
  assert.equal(await page.getByRole("region", { name: "Cohort directory" }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "New cohort", exact: true }).count(), 0);
  await page.screenshot({ path: `${output}/overview-desktop.png`, fullPage: true });
  await navigation.getByRole("button", { name: "People", exact: true }).click();
  await page.getByRole("heading", { name: "People", exact: true }).waitFor();
  const inactiveStudents = page.getByRole("switch", {
    name: "Show inactive students",
    exact: true,
  });
  assert.equal(await inactiveStudents.isChecked(), false);
  const studentSearch = page.getByLabel("Search students", { exact: true });
  await studentSearch.fill("student-1@example.invalid");
  await page.getByText("No students match this search", { exact: true }).waitFor();
  await inactiveStudents.check();
  await page.getByRole("button", { name: "Open profile for Student 0001" }).waitFor();
  await inactiveStudents.uncheck();
  await page.getByText("No students match this search", { exact: true }).waitFor();
  await studentSearch.fill("");
  const studentBalance = page
    .getByRole("button", { name: "Open profile for Student 0000" })
    .getByLabel("Current balance")
    .first();
  assert.equal(await studentBalance.innerText(), "$125.00");
  await page.locator(".widget-boundary[data-resizing]").waitFor({ state: "detached" });
  await page.screenshot({ path: `${output}/student-balances-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await studentBalance.innerText(), "$125.00");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: `${output}/student-balances-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await navigation.getByRole("button", { name: "Cohorts", exact: true }).click();
  await page.getByRole("heading", { name: "Cohorts", exact: true }).waitFor();
  const inactiveClasses = page.getByRole("switch", { name: "Show inactive cohorts", exact: true });
  assert.equal(await inactiveClasses.isChecked(), false);
  await page.getByRole("button", { name: "Show 266 more", exact: true }).waitFor();
  await inactiveClasses.check();
  await page.getByRole("button", { name: "Show 296 more", exact: true }).waitFor();
  await inactiveClasses.uncheck();
  assert.equal(await page.getByRole("button", { name: "New cohort", exact: true }).count(), 0);
  await page
    .getByRole("heading", { name: /^Cohort /, level: 2 })
    .first()
    .locator("..")
    .click();
  await page.getByText("Cohort workspace", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Edit details", exact: true }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "Return to draft", exact: true }).count(), 0);
  assert.equal(
    await navigation
      .getByRole("button", { name: "Cohorts", exact: true })
      .getAttribute("aria-current"),
    "page",
  );
  await page.getByRole("button", { name: "people", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Add student", exact: true }).count(), 0);
  await page.getByRole("button", { name: "subjects", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Add subject", exact: true }).count(), 0);
  await page.screenshot({ path: `${output}/class-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "Back to cohorts", exact: true }).click();
  await page.getByRole("heading", { name: "Cohorts", exact: true }).waitFor();
  await navigation.getByRole("button", { name: "Payments", exact: true }).click();
  await page.getByRole("heading", { name: "Payments & earnings", exact: true }).waitFor();
  assert.equal(await page.getByRole("region", { name: "Cohort directory" }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "New cohort", exact: true }).count(), 0);
  await navigation.getByRole("button", { name: "Cohort management", exact: true }).click();
  const directory = page.getByRole("region", { name: "Cohort directory", exact: true });
  await directory.waitFor().catch(async (error) => {
    console.log("PAGE", page.url(), await page.locator("body").innerText(), "ERRORS", errors);
    await page.screenshot({ path: `${output}/failure.png`, fullPage: true });
    throw error;
  });
  assert.equal(await directory.locator("tbody tr").count(), 25);
  const inactiveCohorts = directory.getByRole("switch", {
    name: "Show inactive cohorts",
    exact: true,
  });
  assert.equal(await inactiveCohorts.isChecked(), false);
  await directory.getByRole("status").filter({ hasText: "270 of 270" }).waitFor();
  await directory
    .getByLabel("Search cohorts and people", { exact: true })
    .fill("Archived Cohort 009");
  await directory.getByRole("status").filter({ hasText: "0 of 270" }).waitFor();
  await inactiveCohorts.check();
  await directory.getByRole("button", { name: "Open Archived Cohort 009", exact: true }).waitFor();
  await inactiveCohorts.uncheck();
  await directory.getByRole("status").filter({ hasText: "0 of 270" }).waitFor();
  await directory
    .getByLabel("Search cohorts and people", { exact: true })
    .fill("Cohort 018 · Finished");
  await directory.getByRole("status").filter({ hasText: "0 of 270" }).waitFor();
  await inactiveCohorts.check();
  await directory
    .getByRole("button", { name: "Open Cohort 018 · Finished", exact: true })
    .waitFor();
  await directory.getByLabel("Statuses", { exact: true }).selectOption("finished");
  await directory.getByRole("status").filter({ hasText: "1 of 300" }).waitFor();
  await directory.getByRole("button", { name: "Open Cohort 018 · Finished", exact: true }).click();
  await page
    .getByText(
      "Teaching has finished. History and final payments remain available. Reopen the cohort to resume teaching.",
      { exact: true },
    )
    .waitFor();
  await page.getByRole("button", { name: "Reopen cohort", exact: true }).click();
  assert.equal(
    await page.getByRole("dialog").getByLabel("Status", { exact: true }).inputValue(),
    "active",
  );
  await page.keyboard.press("Escape");
  await page.screenshot({ path: `${output}/finished-wrap-up-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "All cohorts", exact: true }).click();
  await inactiveCohorts.uncheck();
  await directory.getByRole("status").filter({ hasText: "0 of 270" }).waitFor();
  await inactiveCohorts.check();
  await directory.getByRole("button", { name: "Clear filters", exact: true }).click();
  await directory.getByLabel("Search cohorts and people", { exact: true }).fill("");
  await directory.getByRole("status").filter({ hasText: "300 of 300" }).waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "New cohort", exact: true })
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(23, 60, 90)",
  );
  await directory.getByRole("button", { name: "Cohort", exact: true }).click();
  assert.ok((await directory.locator("tbody tr").first().innerText()).includes("Cohort 299"));
  await directory.getByRole("button", { name: "Cohort", exact: true }).click();
  await directory.getByLabel("Statuses", { exact: true }).selectOption("draft");
  await directory.getByRole("status").filter({ hasText: "30 of 300" }).waitFor();
  await directory.getByLabel("Cohort directory rows per page", { exact: true }).selectOption("50");
  assert.equal(await directory.locator("tbody tr").count(), 30);
  await directory.getByRole("button", { name: "Clear filters", exact: true }).click();
  await directory.getByLabel("Cohort directory rows per page", { exact: true }).selectOption("25");
  await page.screenshot({ path: `${output}/directory-desktop.png`, fullPage: true });
  await directory.getByLabel("Cohort directory page", { exact: true }).selectOption("12");
  await directory.getByRole("button", { name: "Open Cohort 299", exact: true }).waitFor();
  await directory
    .getByLabel("Search cohorts and people", { exact: true })
    .fill("student-2999@example.invalid");
  await directory.getByRole("status").filter({ hasText: "1 of 300" }).waitFor();
  assert.equal(
    await directory.getByLabel("Cohort directory page", { exact: true }).inputValue(),
    "1",
  );
  await directory.getByRole("button", { name: "Open Cohort 299", exact: true }).click();
  await page.getByRole("button", { name: "Mark as finished", exact: true }).click();
  const finishStatus = page.getByRole("dialog").getByLabel("Status", { exact: true });
  assert.equal(await finishStatus.inputValue(), "finished");
  assert.deepEqual(
    await finishStatus.locator("option").evaluateAll((options) => options.map((o) => o.value)),
    ["", "active", "finished", "archived"],
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  const paymentDialog = page.getByRole("dialog");
  assert.match(
    await paymentDialog.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /CNY/,
  );
  assert.equal(await paymentDialog.getByLabel("Payment status", { exact: true }).count(), 0);
  assert.equal(
    await paymentDialog.getByRole("button", { name: "Add to draft", exact: true }).count(),
    0,
  );
  await paymentDialog.getByRole("button", { name: "Currency", exact: true }).click();
  await page.getByLabel("Search currencies", { exact: true }).fill("EUR");
  await page.getByRole("option").filter({ hasText: "EUR" }).click();
  assert.match(
    await paymentDialog.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /EUR/,
  );
  await paymentDialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Record payment", exact: true }).click();
  assert.match(
    await paymentDialog.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /CNY/,
  );
  await paymentDialog.getByRole("button", { name: "Student", exact: true }).click();
  await page.getByLabel("Search student", { exact: true }).fill("Student 2999");
  await page.getByRole("button", { name: "Student 2999", exact: true }).click();
  assert.equal(await paymentDialog.getByLabel("Amount", { exact: true }).inputValue(), "42.5");
  await paymentDialog.getByRole("button", { name: "Student", exact: true }).click();
  await page.getByLabel("Search student", { exact: true }).fill("Student 2998");
  await page.getByRole("button", { name: "Student 2998", exact: true }).click();
  assert.equal(await paymentDialog.getByLabel("Amount", { exact: true }).inputValue(), "123");
  assert.match(
    await paymentDialog.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /JPY/,
  );
  await paymentDialog.getByRole("button", { name: "Student", exact: true }).click();
  await page.getByLabel("Search student", { exact: true }).fill("Student 2999");
  await page.getByRole("button", { name: "Student 2999", exact: true }).click();
  assert.equal(await paymentDialog.getByLabel("Amount", { exact: true }).inputValue(), "42.5");
  assert.match(
    await paymentDialog.getByRole("button", { name: "Currency", exact: true }).innerText(),
    /CNY/,
  );
  await paymentDialog.getByLabel("Amount", { exact: true }).fill("25.501");
  await paymentDialog
    .getByLabel("Payment reference or note", { exact: true })
    .fill("  ADMIN-CASH-1  ");
  await paymentDialog.getByRole("button", { name: "Review payment", exact: true }).click();
  await paymentDialog.getByRole("alert").waitFor();
  assert.equal(paymentRequests.length, 0, "Excess precision never reaches the server");
  await paymentDialog.getByLabel("Amount", { exact: true }).fill("25.50");
  await page.screenshot({ path: `${output}/record-payment-desktop.png`, fullPage: true });
  await paymentDialog.getByRole("button", { name: "Review payment", exact: true }).click();
  await paymentDialog
    .getByRole("alert")
    .getByText("The request could not be confirmed. Check your connection and try again.", {
      exact: true,
    })
    .waitFor();
  assert.equal(await paymentDialog.getByLabel("Amount", { exact: true }).inputValue(), "25.50");
  await paymentDialog.getByRole("button", { name: "Review payment", exact: true }).click();
  await paymentDialog.getByRole("button", { name: "Record payment", exact: true }).click();
  await paymentDialog.getByRole("alert").waitFor();
  assert.equal(await paymentDialog.getByLabel("Amount", { exact: true }).isDisabled(), true);
  await paymentDialog.getByRole("button", { name: "Review payment", exact: true }).click();
  await paymentDialog.getByRole("button", { name: "Record payment", exact: true }).click();
  await paymentDialog.waitFor({ state: "hidden" });
  assert.equal(paymentCommits, 1);
  assert.equal(paymentRequests.length, 5);
  for (const request of paymentRequests)
    assert.deepEqual(
      request.commands,
      paymentRequests[0].commands,
      "Preview, save and interrupted retries send the same receipt and ID",
    );
  assert.deepEqual(paymentRequests[0].commands[0].data, {
    studentId: "student-2999",
    amount: 2550,
    currency: "CNY",
    date: localTime(new Date().toISOString(), "America/New_York").slice(0, 10),
    reference: "ADMIN-CASH-1",
    payer: "student-2999",
    status: "settled",
  });
  await page
    .getByRole("navigation", { name: "Cohort sections" })
    .getByRole("button", { name: /^Timetables/ })
    .click();
  const timetables = page.getByRole("region", { name: "Timetable versions", exact: true });
  assert.equal(await timetables.locator("tbody tr").count(), 1);
  const recurringSchedule = timetables.locator("tbody tr td").nth(1);
  assert.ok((await recurringSchedule.innerText()).includes("Mon"));
  assert.ok((await recurringSchedule.innerText()).includes("Wed"));
  assert.ok((await recurringSchedule.innerText()).includes("17:00"));
  assert.ok((await recurringSchedule.innerText()).includes("60 min"));
  await page.screenshot({ path: `${output}/timetables-desktop.png`, fullPage: true });
  // Every financial action uses the same country/name/code autocomplete as cohort setup.
  await timetables.getByRole("button", { name: "Edit timetable", exact: true }).click();
  const currencyEditor = page.getByRole("dialog");
  const currencyActions = operations.filter(
    (op) => op.type !== "receipt.record" && op.fields.some((field) => field.key === "currency"),
  );
  for (const action of currencyActions) {
    await currencyEditor.getByRole("combobox", { name: /Make a change/ }).selectOption(action.type);
    const picker = currencyEditor.getByRole("button", { name: "Currency", exact: true });
    await picker.click();
    const search = page.getByLabel("Search currencies", { exact: true });
    await search.fill("Japan");
    await page.getByRole("option").filter({ hasText: "JPY" }).click();
    await search.waitFor({ state: "hidden" });
    assert.match(await picker.innerText(), /JPY/, `${action.type} stores the selected currency`);
    await picker.click();
    await page.getByLabel("Search currencies", { exact: true }).fill("Swiss Franc");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await search.waitFor({ state: "hidden" });
    assert.match(await picker.innerText(), /CHF/);
    await picker.click();
    await page.getByLabel("Search currencies", { exact: true }).fill("CNY");
    await page.keyboard.press("Escape");
    assert.match(await picker.innerText(), /CHF/, "Searching without selecting preserves currency");
    await page.waitForFunction(
      (element) => element === document.activeElement,
      await picker.elementHandle(),
    );
  }
  await currencyEditor.getByRole("combobox", { name: /Make a change/ }).selectOption("tuition.set");
  await currencyEditor.getByRole("button", { name: "Student", exact: true }).click();
  await page.getByLabel("Search student", { exact: true }).fill("Student 2999");
  await page.getByRole("button", { name: /^Student 2999 ·/ }).click();
  const inheritedCurrency = currencyEditor.getByRole("button", { name: "Currency", exact: true });
  assert.equal(await inheritedCurrency.isDisabled(), true);
  assert.match(
    await inheritedCurrency.innerText(),
    /CNY/,
    "Student overrides inherit cohort currency",
  );
  await currencyEditor.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const timetableEdit = timetables.getByRole("button", { name: "Edit timetable", exact: true });
  await timetableEdit.scrollIntoViewIfNeeded();
  const timetableBounds = await timetableEdit.boundingBox();
  assert.ok(
    timetableBounds.x >= 0 && timetableBounds.x + timetableBounds.width <= 390,
    "Mobile timetable actions must be visible without horizontal scrolling",
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `${output}/timetables-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("navigation", { name: "Cohort sections" })
    .getByRole("button", { name: /^Lessons/ })
    .click();
  const lessons = page.getByRole("region", { name: "Lessons", exact: true });
  assert.equal(await lessons.locator("tbody tr").count(), 25);
  await lessons
    .locator("tbody tr")
    .first()
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  let dialog = page.getByRole("dialog");
  await dialog.getByText("Cohort timezone: America/New_York", { exact: true }).waitFor();
  assert.equal(
    await dialog.getByLabel("Local time", { exact: true }).inputValue(),
    localTime(`${start}T09:00:00Z`, "America/New_York").slice(11),
  );
  await dialog.getByRole("button", { name: "Teachers", exact: true }).click();
  await page
    .getByRole("group", { name: "Teachers choices", exact: true })
    .getByRole("checkbox")
    .uncheck();
  await page.getByLabel("Search teachers", { exact: true }).fill("does not exist");
  await page.getByText("No matches. Try another name or ID.").waitFor();
  await page.getByLabel("Search teachers", { exact: true }).fill("Test Teacher");
  await page
    .getByRole("group", { name: "Teachers choices", exact: true })
    .getByRole("checkbox")
    .check();
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    (element) => element === document.activeElement,
    await dialog.getByRole("button", { name: "Teachers", exact: true }).elementHandle(),
  );
  await dialog.getByRole("button", { name: "Add to draft", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Review combined impact", exact: true })
    .click();
  await page.getByRole("heading", { name: "Review before applying" }).waitFor();
  assert.equal(reviewed[0][0].courseId, "cohort-299");
  assert.equal(reviewed[0][0].data.timezone, "America/New_York");
  assert.equal(applies, 0, "Staging and review never apply edits");
  const reviewDialog = page.getByRole("dialog");
  assert.equal(
    await reviewDialog.getByRole("table", { name: "Student financial changes" }).count(),
    0,
  );
  assert.equal(
    await reviewDialog.getByRole("columnheader", { name: "Lesson", exact: true }).count(),
    0,
  );
  assert.equal(await reviewDialog.getByText("Teacher cost changes", { exact: true }).count(), 0);
  reviewFinancialChanges = true;
  await reviewDialog.getByRole("button", { name: "Review combined impact", exact: true }).click();
  const financialChanges = reviewDialog.getByRole("table", { name: "Student financial changes" });
  await financialChanges.waitFor();
  assert.equal(await financialChanges.locator("tbody tr").count(), 1);
  assert.match(
    await financialChanges.locator("tbody").innerText(),
    /Student 2999.*Cohort 299.*USD/,
  );
  assert.equal(
    await financialChanges
      .getByRole("columnheader", { name: "Outstanding before → after" })
      .count(),
    0,
  );
  assert.equal(
    await financialChanges.getByRole("columnheader", { name: "Credit before → after" }).count(),
    1,
  );
  assert.equal(
    await financialChanges
      .getByRole("columnheader", { name: "Payments received before → after" })
      .count(),
    1,
  );
  assert.match(await financialChanges.innerText(), /\$50\.00 → \$55\.00/);
  await page.screenshot({ path: `${output}/review-relevant-finances.png`, fullPage: true });
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Apply reviewed changes", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByText(/No pending changes/)
    .waitFor();
  assert.equal(applies, 1);
  await page.getByRole("button", { name: "All cohorts", exact: true }).click();
  assert.equal(
    await directory.getByLabel("Search cohorts and people", { exact: true }).inputValue(),
    "student-2999@example.invalid",
    "Directory search survives opening and returning",
  );
  await directory.getByRole("button", { name: "Clear filters", exact: true }).click();
  await directory.getByRole("button", { name: "Open Cohort 000", exact: true }).click();
  const section = page.getByRole("navigation", { name: "Cohort sections" });
  await section.getByRole("button", { name: /^Students/ }).click();
  const roster = page.getByRole("region", { name: "Student roster", exact: true });
  await roster.getByRole("status").filter({ hasText: "1,499 of 1,499" }).waitFor();
  assert.equal(await roster.locator("tbody tr").count(), 25);
  await roster.getByRole("columnheader", { name: "Current balance", exact: true }).waitFor();
  assert.match(await roster.locator("tbody tr").first().innerText(), /\$125\.00/);
  await roster.getByLabel("Student roster page", { exact: true }).selectOption("60");
  await roster
    .getByLabel("Search student name, email, or ID", { exact: true })
    .fill("student-1499@");
  await roster.getByRole("status").filter({ hasText: "1 of 1,499" }).waitFor();
  await roster.getByRole("button", { name: "Edit enrollment", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Student", exact: true }).click();
  await page.getByLabel("Search student", { exact: true }).fill("student-2999@");
  await page.getByRole("button", { name: /Student 2999.*student-2999/ }).click();
  await dialog
    .getByRole("button", { name: "Student", exact: true })
    .filter({ hasText: "2999" })
    .waitFor();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await roster.getByRole("button", { name: "Clear filters", exact: true }).click();
  await page.screenshot({ path: `${output}/roster-desktop.png`, fullPage: true });
  await section.getByRole("button", { name: "History", exact: true }).click();
  const history = page.getByRole("region", { name: "Change history", exact: true });
  assert.equal(await history.locator("tbody tr").count(), 1);
  assert.ok((await history.innerText()).includes("Corrected cohort zero dates"));
  assert.ok(!(await history.innerText()).includes("Corrected final cohort dates"));
  await section.getByRole("button", { name: "Billing", exact: true }).click();
  const billing = page.getByRole("region", { name: "Student balances", exact: true });
  assert.equal(await billing.locator("tbody tr").count(), 25);
  await billing.getByRole("button", { name: "Current balance", exact: true }).waitFor();
  assert.match(await billing.locator("tbody tr").first().innerText(), /\$125\.00/);
  await page.screenshot({ path: `${output}/billing-desktop.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await section.getByRole("button", { name: /^Students/ }).click();
  await roster.waitFor();
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Mobile page must not overflow horizontally",
  );
  await page.screenshot({ path: `${output}/roster-mobile.png`, fullPage: true });
  await page.getByRole("button", { name: "All cohorts", exact: true }).click();
  await directory
    .getByLabel("Search cohorts and people", { exact: true })
    .fill("no such cohort exists");
  await directory.getByText("No matching records", { exact: true }).waitFor();
  await directory.getByRole("button", { name: "Clear filters", exact: true }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `${output}/directory-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 320, height: 720 });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
    "Small mobile page must not overflow horizontally",
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await directory.getByRole("button", { name: "View all students", exact: true }).click();
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await page.getByRole("heading", { name: "All cohorts", exact: true }).waitFor();
  await page
    .getByRole("region", { name: "Student roster", exact: true })
    .getByRole("status")
    .filter({ hasText: "4,489 of 4,489" })
    .waitFor();
  const allRoster = page.getByRole("region", { name: "Student roster", exact: true });
  const rosterInactiveStudents = allRoster.getByRole("switch", {
    name: "Show inactive students",
    exact: true,
  });
  assert.equal(await rosterInactiveStudents.isChecked(), false);
  await allRoster
    .getByLabel("Search student name, email, or ID", { exact: true })
    .fill("student-1@example.invalid");
  await allRoster.getByRole("status").filter({ hasText: "0 of 4,489" }).waitFor();
  await rosterInactiveStudents.check();
  await allRoster.getByRole("status").filter({ hasText: "1 of 4,490" }).waitFor();
  await allRoster.getByText("Student 0001", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: `${output}/inactive-student-roster-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await rosterInactiveStudents.uncheck();
  await allRoster.getByLabel("Search student name, email, or ID", { exact: true }).fill("");
  const rosterInactiveCohorts = allRoster.getByRole("switch", {
    name: "Show inactive cohorts",
    exact: true,
  });
  await rosterInactiveCohorts.uncheck();
  await allRoster.getByRole("status").filter({ hasText: "4,189 of 4,189" }).waitFor();
  await rosterInactiveCohorts.check();
  const cohortSections = page.getByRole("navigation", { name: "Cohort sections", exact: true });
  await cohortSections.getByRole("button", { name: "Billing", exact: true }).click();
  const allBalances = page.getByRole("region", { name: "Student balances", exact: true });
  await allBalances
    .getByLabel("Search student or cohort", { exact: true })
    .fill("student-1@example.invalid");
  await allBalances.getByText("No matching records", { exact: true }).waitFor();
  await allBalances.getByRole("switch", { name: "Show inactive students", exact: true }).check();
  await allBalances.getByText("Student 0001", { exact: true }).waitFor();
  await allBalances.getByRole("switch", { name: "Show inactive students", exact: true }).uncheck();
  await cohortSections.getByRole("button", { name: /^Students/ }).click();
  await allRoster.getByRole("button", { name: "Cohorts", exact: true }).click();
  await page.getByLabel("Search cohorts", { exact: true }).fill("Cohort 299");
  await page
    .getByRole("group", { name: "Cohorts choices", exact: true })
    .getByRole("button", { name: "Cohort 299", exact: true })
    .click();
  await allRoster.getByRole("status").filter({ hasText: "10 of 4,489" }).waitFor();
  await allRoster.getByRole("button", { name: "Clear filters", exact: true }).click();
  await page.getByRole("button", { name: "All cohorts", exact: true }).click();
  await directory.getByLabel("Search cohorts and people", { exact: true }).fill("Cohort 000");
  await directory.getByRole("button", { name: "Open Cohort 000", exact: true }).click();
  await cohortSections.getByRole("button", { name: /^Students/ }).click();
  const cohortRoster = page.getByRole("region", { name: "Student roster", exact: true });
  await cohortRoster.getByRole("status").filter({ hasText: "1,499 of 1,499" }).waitFor();
  await cohortRoster.getByRole("switch", { name: "Show inactive students", exact: true }).check();
  await cohortRoster
    .getByLabel("Search student name, email, or ID", { exact: true })
    .fill("student-1@example.invalid");
  await cohortRoster.getByRole("status").filter({ hasText: "1 of 1,500" }).waitFor();
  await cohortRoster.getByRole("button", { name: "Payment", exact: true }).click();
  const inactivePayment = page.getByRole("dialog");
  assert.equal(
    await inactivePayment
      .getByRole("switch", { name: "Show inactive students", exact: true })
      .isChecked(),
    true,
  );
  await inactivePayment
    .getByRole("switch", { name: "Show inactive students", exact: true })
    .uncheck();
  await inactivePayment.getByRole("button", { name: "Student", exact: true }).click();
  await inactivePayment.getByLabel("Search student", { exact: true }).fill("Student 0001");
  assert.equal(
    await inactivePayment.getByRole("button", { name: "Student 0001", exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByRole("button", { name: "All actions", exact: true }).click();
  await page.getByRole("dialog").getByRole("combobox").first().selectOption("enrollment.pause");
  const enrollmentEditor = page.getByRole("dialog");
  await enrollmentEditor.getByRole("button", { name: "Enrollment", exact: true }).click();
  await page.getByLabel("Search enrollment", { exact: true }).fill("Student 0001");
  await page.getByRole("status").filter({ hasText: "0 matches" }).waitFor();
  await enrollmentEditor.getByRole("button", { name: "Enrollment", exact: true }).click();
  await enrollmentEditor
    .getByRole("switch", { name: "Show inactive students", exact: true })
    .check();
  await enrollmentEditor.getByRole("button", { name: "Enrollment", exact: true }).click();
  await page.getByLabel("Search enrollment", { exact: true }).fill("Student 0001");
  await page.getByRole("button", { name: /^Student 0001 ·/ }).click();
  await enrollmentEditor
    .getByRole("switch", { name: "Show inactive students", exact: true })
    .uncheck();
  assert.match(
    await enrollmentEditor.getByRole("button", { name: "Enrollment", exact: true }).innerText(),
    /Choose/,
  );
  await enrollmentEditor.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "All cohorts", exact: true }).click();
  await directory.getByLabel("Search cohorts and people", { exact: true }).fill("Cohort 299");
  await directory.getByRole("button", { name: "Open Cohort 299", exact: true }).click();
  await page.getByRole("button", { name: "Delete cohort", exact: true }).click();
  const eraseDialog = page.getByRole("alertdialog");
  await eraseDialog.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(erasures.length, 0, "Cancelling never calls erasure");
  await page.getByRole("button", { name: "Delete cohort", exact: true }).click();
  const eraseButton = eraseDialog.getByRole("button", { name: "Delete cohort", exact: true });
  assert.ok(await eraseButton.isDisabled(), "Confirmation starts disabled");
  await eraseDialog
    .getByLabel("Type the cohort name to confirm", { exact: true })
    .fill("Wrong cohort");
  assert.ok(await eraseButton.isDisabled(), "A different name cannot confirm");
  await eraseDialog
    .getByLabel("Type the cohort name to confirm", { exact: true })
    .fill("Cohort 299");
  await page.setViewportSize({ width: 375, height: 812 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: `${output}/erase-confirmation-mobile.png`, fullPage: true });
  await eraseButton.click();
  await eraseDialog.getByRole("alert").filter({ hasText: "Erasure test failure" }).waitFor();
  assert.equal(erasures.length, 1, "A failed request retains the confirmation dialog");
  await eraseButton.click();
  await page
    .getByRole("status")
    .filter({ hasText: "Cohort deleted. Shared data was kept." })
    .waitFor();
  await directory.waitFor();
  await directory.getByLabel("Search cohorts and people", { exact: true }).fill("");
  await directory.getByRole("status").filter({ hasText: "299 of 299" }).waitFor();
  assert.equal(state.courses.length, 299);
  assert.ok(state.courses.some((course) => course.id === "cohort-0"));
  assert.ok(!state.enrollments.some((enrollment) => enrollment.courseId === "cohort-299"));
  const mobileNavigate = async (label) => {
    await page.getByRole("button", { name: "Portal navigation", exact: true }).click();
    await page.getByRole("menu").getByRole("menuitem", { name: label, exact: true }).click();
  };
  await mobileNavigate("Overview");
  await page.getByText("Today’s teaching plan", { exact: true }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: `${output}/overview-mobile.png`, fullPage: true });
  await mobileNavigate("Cohorts");
  await page.getByRole("heading", { name: "Cohorts", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "New cohort", exact: true }).count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: `${output}/classes-mobile.png`, fullPage: true });
  await mobileNavigate("Payments");
  await page.getByRole("heading", { name: "Payments & earnings", exact: true }).waitFor();
  await mobileNavigate("Cohort management");
  await directory.waitFor();
  await directory.getByLabel("Search cohorts and people", { exact: true }).fill("Cohort 001");
  await directory.getByRole("button", { name: "Open Cohort 001", exact: true }).click();
  await page.getByRole("button", { name: "Mark as finished", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add to draft", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Review combined impact", exact: true })
    .click();
  const cleanup = page.getByRole("region", { name: "Lessons to cancel", exact: true });
  await cleanup.waitFor();
  assert.equal(await cleanup.locator("li").count(), 40);
  await cleanup.getByText(/Past learning and financial records stay intact/).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: `${output}/finished-cleanup-review-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: `${output}/finished-cleanup-review-desktop.png`, fullPage: true });
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      cohorts: state.courses.length,
      students: 3000,
      enrollments: state.enrollments.length,
      lessons: state.sessions.length,
      applies,
      erasures: erasures.length,
      errors,
      screenshots: output,
    }),
  );
} finally {
  await browser.close();
}
