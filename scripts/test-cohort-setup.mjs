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
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for this intercepted test");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-cohort-setup";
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
const createdId = "10000000-0000-4000-8000-000000000002";
const actor = { id: admin.id, role: "admin", active: true };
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
let state = emptyState(),
  profiles = [admin, student, teacher],
  accountCalls = 0,
  saveCalls = 0,
  failAccount = true,
  loseSaveResponse = true;
const setupDrafts = new Map();
let setupWrites = 0,
  loseDraftResponse = true,
  failDraftWrite = false;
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
    if (url.pathname === "/rest/v1/rpc/save_cohort_setup_draft") {
      const body = request.postDataJSON();
      assert.equal(body.p_owner, admin.id);
      assert.ok(
        !JSON.stringify(body).includes("new-student-password"),
        "passwords must never be uploaded in setup drafts",
      );
      if (failDraftWrite) return send({ message: "Draft service unavailable", code: "TEST" }, 503);
      const previous = setupDrafts.get(body.p_id);
      if ((previous?.version ?? 0) !== body.p_version)
        return send({ message: "This setup changed in another session", code: "TEST" }, 409);
      if (state.courses.some((course) => course.id === body.p_id))
        return send({ message: "This cohort has already been created", code: "TEST" }, 409);
      setupWrites++;
      const version = (previous?.version ?? 0) + 1;
      setupDrafts.set(body.p_id, {
        id: body.p_id,
        owner_id: admin.id,
        payload: body.p_payload,
        step: body.p_step,
        version,
        updated_at: new Date().toISOString(),
      });
      if (loseDraftResponse) {
        loseDraftResponse = false;
        return send({ message: "Draft response interrupted", code: "TEST" }, 503);
      }
      return send(version);
    }
    if (url.pathname === "/rest/v1/cohort_setup_drafts") {
      assert.equal(
        url.searchParams.get("owner_id"),
        `eq.${admin.id}`,
        "all reads and deletions are account scoped",
      );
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
      accountCalls++;
      if (failAccount) {
        failAccount = false;
        return send({ error: "Account service temporarily unavailable. Try again." }, 503);
      }
      const body = request.postDataJSON();
      assert.equal(body.role, "student");
      profiles.push({ ...student, id: createdId, full_name: body.fullName, email: body.email });
      return send({ user: { id: createdId } }, 201);
    }
    if (url.pathname.includes("/functions/v1/course-platform")) {
      const body = request.postDataJSON();
      if (body.action === "load") {
        const keys = [
          ...state.courses.map((c) => c.id),
          ...state.courses.flatMap((c) => c.subjects.map((s) => `${c.id}/${s.id}`)),
          ...state.sessions.map((l) => l.id),
        ];
        return send({
          state,
          balances: balances(state, now),
          now,
          identities: Object.fromEntries(keys.map((id) => [id, id])),
          people: profiles.map((p) => ({ id: p.id, name: p.full_name, role: p.role })),
          meetingUrls: {},
        });
      }
      try {
        const reviewed = preview(state, body.commands, actor, now);
        if (body.action === "preview")
          return send({ ...reviewed, next: undefined, token: "test-review" });
        assert.equal(body.action, "apply");
        saveCalls++;
        state = execute(state, body.commands, actor, now, state.revision);
        for (const course of state.courses) setupDrafts.delete(course.id);
        if (loseSaveResponse) {
          loseSaveResponse = false;
          return send({ error: "Save response was interrupted. Review and retry." }, 503);
        }
        return send({ state, balances: balances(state, now) });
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
    .getByRole("button", { name: "Cohort management", exact: true })
    .click();
  await page.getByRole("button", { name: "New cohort", exact: true }).waitFor();
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  await page.getByRole("button", { name: "Continue to timetables" }).click();
  await page.getByRole("alert").filter({ hasText: "Enter a cohort name" }).waitFor();
  await page.getByLabel("Cohort name", { exact: true }).fill("Streamlined cohort");
  assert.equal(await page.getByLabel("Course language", { exact: true }).inputValue(), "");
  await page.getByRole("button", { name: "Continue to timetables" }).click();
  await page.getByRole("alert").filter({ hasText: "Choose a course language" }).waitFor();
  await page.getByLabel("Course language", { exact: true }).selectOption("ZHO");
  await page.getByLabel("Start date", { exact: true }).fill(start);
  await page.getByLabel("Regular teaching ends (optional)", { exact: true }).fill(end);
  await page.getByLabel("Level (optional)", { exact: true }).fill("B1");
  await page.getByRole("checkbox", { name: "Classwork scores", exact: true }).uncheck();
  await page.getByRole("checkbox", { name: "Exams", exact: true }).uncheck();
  await page.getByRole("status").filter({ hasText: "Setup saved to your account." }).waitFor();
  const interruptedId = [...setupDrafts.keys()][0];
  await page.reload();
  await page
    .locator('aside, nav[aria-label="Portal navigation"]')
    .getByRole("button", { name: "Cohort management", exact: true })
    .click();
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  await page.getByRole("heading", { name: "Saved cohort setups", exact: true }).waitFor();
  await page.screenshot({ path: `${output}/recovery-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "Resume setup", exact: true }).click();
  assert.equal(
    await page.getByLabel("Cohort name", { exact: true }).inputValue(),
    "Streamlined cohort",
  );
  assert.equal(await page.getByLabel("Course language", { exact: true }).inputValue(), "ZHO");
  assert.equal(await page.getByLabel("Start date", { exact: true }).inputValue(), start);
  assert.equal(
    await page.getByRole("checkbox", { name: "Classwork scores", exact: true }).isChecked(),
    false,
  );
  assert.equal(await page.getByRole("checkbox", { name: "Exams", exact: true }).isChecked(), false);
  assert.equal([...setupDrafts.keys()][0], interruptedId);
  await page.screenshot({ path: `${output}/details-desktop.png`, fullPage: true });
  await page.getByRole("button", { name: "Continue to timetables" }).click();
  const first = page.getByRole("region", { name: "Timetable 1", exact: true });
  await first.getByLabel("Subject", { exact: true }).fill("Speaking");
  const firstSubjects = page.locator(
    `#${await first.getByLabel("Subject", { exact: true }).getAttribute("list")} option`,
  );
  assert.deepEqual(
    await firstSubjects.evaluateAll((options) => options.map((option) => option.value)),
    [],
  );
  await first.getByRole("button", { name: "Monday", exact: true }).click();
  await first.getByLabel("Test Teacher", { exact: true }).check();
  await page.getByRole("button", { name: "Add timetable" }).click();
  const second = page.getByRole("region", { name: "Timetable 2", exact: true });
  const secondSubjects = page.locator(
    `#${await second.getByLabel("Subject", { exact: true }).getAttribute("list")} option`,
  );
  assert.deepEqual(
    await secondSubjects.evaluateAll((options) => options.map((option) => option.value)),
    ["Speaking"],
  );
  await second.getByLabel("Subject", { exact: true }).fill("Writing");
  assert.deepEqual(
    await secondSubjects.evaluateAll((options) => options.map((option) => option.value)),
    ["Speaking"],
  );
  await second.getByRole("button", { name: "Wednesday", exact: true }).click();
  await second.getByLabel("Lesson time (Asia/Shanghai)", { exact: true }).fill("18:00");
  await second.getByLabel("Test Teacher", { exact: true }).check();
  await page.screenshot({ path: `${output}/timetables-desktop.png`, fullPage: true });
  assert.equal(setupDrafts.get(interruptedId).step, 1, "step transition awaits server persistence");
  failDraftWrite = true;
  await first.getByLabel("Subject", { exact: true }).fill("Speaking offline");
  await page.getByRole("button", { name: "Retry saving", exact: true }).waitFor();
  await page.getByRole("button", { name: "Continue to students" }).click();
  await page.getByRole("alert").filter({ hasText: "Draft service unavailable" }).waitFor();
  assert.equal(await first.getByLabel("Subject", { exact: true }).inputValue(), "Speaking offline");
  failDraftWrite = false;
  await first.getByLabel("Subject", { exact: true }).fill("Speaking");
  await page.getByRole("status").filter({ hasText: "Setup saved to your account." }).waitFor();
  await page.getByRole("button", { name: "Continue to students" }).click();
  assert.equal(setupDrafts.get(interruptedId).step, 2);
  await page.getByRole("button", { name: "Add Existing Student", exact: true }).click();
  await page.getByRole("button", { name: "Create new student", exact: true }).click();
  await page.getByLabel("Full name", { exact: true }).fill("New Student");
  await page.getByLabel("Email", { exact: true }).fill("new@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("new-student-password");
  await page.getByRole("button", { name: "Create account & add", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Account service temporarily unavailable" })
    .waitFor();
  assert.equal(await page.getByLabel("Full name", { exact: true }).inputValue(), "New Student");
  await page.getByRole("button", { name: "Create account & add", exact: true }).click();
  await page.getByText("Account created", { exact: true }).waitFor();
  assert.equal(accountCalls, 2);
  await page.getByRole("button", { name: "Continue to payments" }).click();
  await page.getByLabel("Full cohort price", { exact: true }).fill("100");
  await page.getByRole("button", { name: "Currency", exact: true }).click();
  const currencyIcons = page.locator("[cmdk-item] [data-currency-icon]");
  assert.equal(await currencyIcons.count(), 154);
  assert.equal(await page.locator('[cmdk-item][data-value="XDR"]').count(), 0);
  assert.equal(await page.locator('[cmdk-item][data-value="CLF"]').count(), 0);
  assert.deepEqual(
    await currencyIcons.evaluateAll((icons) =>
      icons
        .filter(
          (icon) =>
            icon.dataset.currencyIcon !== "RUP" && icon.textContent === icon.dataset.currencyIcon,
        )
        .map((icon) => icon.dataset.currencyIcon),
    ),
    [],
  );
  await page.getByLabel("Search currencies", { exact: true }).fill("Russia");
  await page.getByRole("option", { name: "Russian Ruble (RUB)", exact: true }).click();
  assert.match(
    await page.getByRole("button", { name: "Currency", exact: true }).textContent(),
    /₽Russian Ruble \(RUB\)/,
  );
  await page.getByRole("button", { name: "Currency", exact: true }).click();
  await page.getByLabel("Search currencies", { exact: true }).fill("Приднестровье");
  const rupOption = page.getByRole("option", { name: "Transnistrian Ruble (RUP)", exact: true });
  await rupOption.waitFor();
  const rupMark = rupOption.locator('[data-currency-icon="RUP"] > span');
  assert.ok(
    await rupMark.evaluate((mark) => getComputedStyle(mark).maskImage.includes("/icons/rup.svg")),
  );
  const iconResponse = await page.request.get(`${origin}/icons/rup.svg`);
  assert.equal(iconResponse.status(), 200);
  assert.match(await iconResponse.text(), /<svg.*<path/s);
  await page.screenshot({ path: `${output}/currency-rup-desktop.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Currency", exact: true }).scrollIntoViewIfNeeded();
  await rupOption.scrollIntoViewIfNeeded();
  assert.ok(
    await rupOption.evaluate((option) => {
      const bounds = option.getBoundingClientRect();
      return bounds.top >= 0 && bounds.bottom <= window.innerHeight;
    }),
  );
  await page.screenshot({ path: `${output}/currency-rup-mobile.png` });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  await page.getByLabel("Search currencies", { exact: true }).press("Enter");
  assert.equal(
    await page
      .getByRole("button", { name: "Currency", exact: true })
      .locator('[data-currency-icon="RUP"]')
      .count(),
    1,
  );
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.getByRole("button", { name: "Currency", exact: true }).click();
  await page.getByLabel("Search currencies", { exact: true }).fill("AED");
  await page.locator('[cmdk-item][data-value="AED"][data-selected="true"]').waitFor();
  await page.getByLabel("Search currencies", { exact: true }).press("Enter");
  assert.match(
    await page.getByRole("button", { name: "Currency", exact: true }).textContent(),
    /د\.إ.*\(AED\)/,
  );
  assert.equal(
    await page.getByLabel("Discount for Existing Student (%)", { exact: true }).count(),
    0,
  );
  await page
    .getByLabel("Discounted price for Existing Student (AED)", { exact: true })
    .fill("89.6");
  assert.equal(
    await page
      .getByLabel("Calculated discount for Existing Student", { exact: true })
      .textContent(),
    "10%",
  );
  await page
    .getByLabel("Discounted price for Existing Student (AED)", { exact: true })
    .fill("89.5");
  assert.equal(
    await page
      .getByLabel("Calculated discount for Existing Student", { exact: true })
      .textContent(),
    "11%",
  );
  await page.getByLabel("Discounted price for Existing Student (AED)", { exact: true }).fill("90");
  await page.getByLabel("Already paid by Existing Student (AED)", { exact: true }).fill("150");
  await page.getByLabel("Receipt reference for Existing Student", { exact: true }).fill("BANK-001");
  await page.getByLabel("Discounted price for New Student (AED)", { exact: true }).fill("0");
  await page.getByLabel("Rate for Test Teacher", { exact: true }).fill("50");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${output}/payments-mobile.png`, fullPage: true });
  assert.ok(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    "mobile layout must not overflow horizontally",
  );
  await page.getByRole("button", { name: "Review cohort", exact: true }).click();
  await page.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  await page.screenshot({ path: `${output}/review-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.screenshot({ path: `${output}/review-desktop.png`, fullPage: true });
  assert.equal(state.courses.length, 0, "cohort preview must not save the cohort");
  await page.getByRole("button", { name: "Edit payments", exact: true }).click();
  assert.equal(await page.getByLabel("Full cohort price", { exact: true }).inputValue(), "100");
  await page.getByRole("button", { name: "Review cohort", exact: true }).click();
  await page.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  const warnings = page.getByRole("checkbox", { name: "I have reviewed these warnings." });
  if (await warnings.count()) await warnings.check();
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Save response was interrupted" }).waitFor();
  assert.equal(state.courses.length, 1);
  assert.equal(setupDrafts.size, 0, "lost apply response still clears completed setup");
  await page.getByRole("button", { name: "Update preview", exact: true }).click();
  await page.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  if (await warnings.count()) await warnings.check();
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Cohort created and activated" }).waitFor();
  assert.equal(saveCalls, 2);
  assert.equal(state.courses.length, 1);
  assert.equal(state.courses[0].status, "active");
  assert.equal(state.courses[0].level, "B1");
  assert.equal(state.courses[0].languageCode, "ZHO");
  assert.equal(state.terms.find((t) => t.studentId === student.id)?.discountedAmount, 9000);
  assert.ok(
    state.obligations
      .filter((o) => o.studentId === student.id && o.active)
      .every((o) => o.amount === 9000),
    "The 10% setup discount reduces every AED 100 lesson charge to AED 90",
  );
  assert.deepEqual(state.courses[0].learningFeatures, {
    classwork: false,
    homework: true,
    attendance: true,
    exams: false,
  });
  assert.equal(state.plans.length, 2);
  assert.ok(state.plans.every((p) => p.timezone === state.courses[0].timezone));
  assert.ok(state.sessions.every((l) => l.timezone === state.courses[0].timezone));
  assert.equal(state.enrollments.length, 2);
  assert.equal(state.events.length, 1);
  assert.equal(state.events[0].amount, 15000);
  assert.equal(state.rates.length, 1);
  assert.equal(state.terms.find((t) => t.studentId === createdId)?.discountedAmount, 0);
  assert.equal(accountCalls, 2, "cohort retries must not recreate student accounts");
  await page.reload();
  await page.getByRole("button", { name: "Open Streamlined cohort", exact: true }).click();
  await page.getByRole("button", { name: "Edit details", exact: true }).click();
  assert.equal(
    await page.getByRole("combobox", { name: /^Course language/ }).inputValue(),
    "ZHO",
    "The saved language is available when editing the reloaded cohort",
  );
  await page.getByRole("combobox", { name: /^Make a change/ }).selectOption("tuition.set");
  assert.equal(await page.getByLabel("Discount percent", { exact: true }).count(), 0);
  assert.equal(await page.getByLabel("Additional fixed discount", { exact: true }).count(), 0);
  assert.equal(await page.getByLabel("Discounted student price", { exact: true }).count(), 1);
  assert.match(
    await page.getByRole("button", { name: "Student", exact: true }).innerText(),
    /All students in this cohort/,
  );
  await page.getByLabel("Discounted student price", { exact: true }).fill("80");
  assert.equal(await page.getByLabel("Calculated discount", { exact: true }).textContent(), "20%");
  await page.screenshot({ path: `${output}/cohort-discount-desktop.png`, fullPage: true });
  const agreedBefore = structuredClone(state.obligations.filter((o) => o.committed));
  await page.getByRole("button", { name: "Add to draft", exact: true }).click();
  await page.getByRole("button", { name: "Review combined impact", exact: true }).click();
  await page.getByRole("heading", { name: "Review before applying", exact: true }).waitFor();
  const discountWarnings = page.getByRole("checkbox", { name: "I have reviewed these warnings." });
  if (await discountWarnings.count()) await discountWarnings.check();
  await page.getByRole("button", { name: "Apply reviewed changes", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Changes saved." }).waitFor();
  assert.ok(
    state.obligations.filter((o) => o.active && !o.committed).every((o) => o.amount === 8000),
  );
  assert.deepEqual(
    state.obligations.filter((o) => o.committed),
    agreedBefore,
  );
  assert.equal(
    state.terms.find((t) => !t.studentId && !t.retired && !t.until)?.discountedAmount,
    8000,
  );
  await page.getByRole("button", { name: "Set tuition", exact: true }).first().click();
  assert.equal(
    await page.getByLabel("Discounted student price", { exact: true }).inputValue(),
    "80",
  );
  await page.getByRole("button", { name: "Student", exact: true }).click();
  await page
    .getByRole("group", { name: "Student choices", exact: true })
    .getByRole("button", { name: /Existing Student/ })
    .click();
  assert.equal(await page.getByLabel("Full cohort price", { exact: true }).inputValue(), "100");
  assert.equal(
    await page.getByLabel("Full cohort price", { exact: true }).getAttribute("readonly"),
    "",
  );
  assert.equal(await page.getByLabel("Currency", { exact: true }).isDisabled(), true);
  assert.equal(await page.getByLabel("Price applies per", { exact: true }).isDisabled(), true);
  await page.getByLabel("Discounted student price", { exact: true }).fill("89.6");
  assert.equal(await page.getByLabel("Calculated discount", { exact: true }).textContent(), "10%");
  await page.getByLabel("Discounted student price", { exact: true }).fill("0");
  assert.equal(await page.getByLabel("Calculated discount", { exact: true }).textContent(), "100%");
  // Every entry point uses the guided flow, including the old action selector.
  await page.getByRole("combobox", { name: /^Make a change/ }).selectOption("course.create");
  await page.getByRole("heading", { name: "Start with the cohort", exact: true }).waitFor();
  await page.getByLabel("Cohort name", { exact: true }).fill("Draft without lessons");
  await page.getByLabel("Course language", { exact: true }).selectOption("ENG");
  await page.getByLabel("After creation", { exact: true }).selectOption("draft");
  await page.getByRole("button", { name: "Continue to timetables" }).click();
  await page.getByRole("button", { name: "Remove timetable 1", exact: true }).click();
  await page.getByRole("button", { name: "Continue to students" }).click();
  await page.getByRole("button", { name: "Add all 2 matching students", exact: true }).click();
  await page.getByRole("heading", { name: "Selected students (2)", exact: true }).waitFor();
  await page.getByRole("button", { name: "Continue to payments" }).click();
  await page.getByLabel("Full cohort price", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Review cohort", exact: true }).click();
  await page.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  await page.getByRole("button", { name: "Create draft", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Draft cohort created" }).waitFor();
  assert.equal(state.courses.length, 2);
  assert.equal(state.courses[1].status, "draft");
  // Past starting dates use the same workflow and review the historical financial effects.
  const pastStart = addDays(today, -14);
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  assert.equal(await page.getByLabel("Start date", { exact: true }).getAttribute("min"), null);
  await page.getByLabel("Cohort name", { exact: true }).fill("Backdated cohort");
  await page.getByLabel("Course language", { exact: true }).selectOption("ZHO");
  await page.getByLabel("Start date", { exact: true }).fill(pastStart);
  await page.getByLabel("Course finishes by", { exact: true }).selectOption("sessions");
  await page.getByLabel("Target lessons", { exact: true }).fill("3");
  await page.getByLabel("Keep full teacher pay for excused students", { exact: true }).check();
  await page
    .getByLabel("Regular teaching ends (optional)", { exact: true })
    .fill(addDays(today, 14));
  await page.getByRole("button", { name: "Continue to timetables" }).click();
  await page.getByLabel("Subject", { exact: true }).fill("Speaking");
  await page
    .getByRole("button", {
      name: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
        new Date(`${pastStart}T12:00Z`).getUTCDay()
      ],
      exact: true,
    })
    .click();
  await page.getByLabel("Test Teacher", { exact: true }).check();
  await page.getByRole("button", { name: "Continue to students" }).click();
  await page.getByRole("button", { name: "Add Existing Student", exact: true }).click();
  await page.getByRole("button", { name: "Continue to payments" }).click();
  await page.getByLabel("Full cohort price", { exact: true }).fill("100");
  await page.getByLabel("Rate for Test Teacher", { exact: true }).fill("50");
  await page.getByRole("button", { name: "Review cohort", exact: true }).click();
  await page.getByText("This cohort includes past dates.", { exact: false }).waitFor();
  assert.ok(
    await page.getByRole("button", { name: "Create & activate", exact: true }).isDisabled(),
  );
  await page.getByRole("checkbox", { name: "I have reviewed these warnings." }).check();
  await page.getByRole("button", { name: "Create & activate", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Cohort created and activated" }).waitFor();
  const backdatedId = state.courses.find((course) => course.name === "Backdated cohort").id;
  assert.equal(state.courses.find((course) => course.id === backdatedId).endRule, "sessions");
  assert.equal(state.courses.find((course) => course.id === backdatedId).target, 3);
  assert.equal(state.courses.find((course) => course.id === backdatedId).payExcusedStudents, true);
  assert.equal(
    state.sessions.filter(
      (lesson) => lesson.courseId === backdatedId && lesson.status !== "cancelled",
    ).length,
    3,
  );
  assert.ok(
    state.sessions.some((lesson) => lesson.courseId === backdatedId && lesson.date === pastStart),
  );
  assert.ok(
    state.obligations.some(
      (charge) => charge.courseId === backdatedId && charge.date === pastStart,
    ),
  );
  await page.getByRole("button", { name: "Open Backdated cohort", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Cohort sections" })
    .getByRole("button", { name: /^Timetables/ })
    .click();
  await page.getByRole("button", { name: "Edit timetable", exact: true }).click();
  assert.equal(
    await page.getByLabel("Effective from", { exact: true }).inputValue(),
    localTime(now, "Asia/Shanghai").slice(0, 10),
  );
  await page.getByText("earlier dates keep their previous schedule.", { exact: false }).waitFor();
  await page.screenshot({ path: `${output}/historical-timetable-correction.png`, fullPage: true });
  assert.equal(
    await page.getByRole("button", { name: /Correct from timetable beginning/ }).count(),
    0,
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  // Viewing another timezone must never change lesson-edit inputs.
  await page
    .getByRole("navigation", { name: "Cohort sections" })
    .getByRole("button", { name: /^Lessons/ })
    .click();
  await page.getByLabel("Display timezone", { exact: true }).selectOption("Asia/Dubai");
  await page.getByRole("button", { name: "All actions", exact: true }).click();
  await page.getByRole("combobox", { name: /^Make a change/ }).selectOption("session.edit");
  await page.getByText("Cohort timezone: Asia/Shanghai", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Input timezone", { exact: true }).count(), 0);
  const editedLesson = state.sessions.find((l) => l.courseId === backdatedId);
  await page.getByRole("button", { name: "Lesson", exact: true }).click();
  await page.getByLabel("Search lesson", { exact: true }).fill(editedLesson.id);
  await page
    .getByRole("group", { name: "Lesson choices", exact: true })
    .getByRole("button")
    .click();
  assert.equal(
    await page.getByLabel("Local time", { exact: true }).inputValue(),
    localTime(editedLesson.startsAt, "Asia/Shanghai").slice(11),
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByLabel("Display timezone", { exact: true }).selectOption("Asia/Shanghai");
  await page.getByRole("button", { name: "All actions", exact: true }).click();
  await page.getByRole("combobox", { name: /^Make a change/ }).selectOption("course.timezone");
  assert.ok(
    await page
      .getByRole("checkbox", { name: "Preserve booked meeting times", exact: true })
      .isChecked(),
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Edit details", exact: true }).click();
  const earlierStart = addDays(pastStart, -7);
  await page.getByLabel("Start date", { exact: true }).fill(earlierStart);
  await page.getByRole("button", { name: "Add to draft", exact: true }).click();
  await page.getByRole("button", { name: "Review combined impact", exact: true }).click();
  await page
    .getByRole("heading", { name: "This draft changes past records", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Review past changes", exact: true }).click();
  await page.getByRole("heading", { name: "Review before applying", exact: true }).waitFor();
  const historicalWarnings = page.getByRole("checkbox", {
    name: "I have reviewed these warnings.",
  });
  if (await historicalWarnings.count()) await historicalWarnings.check();
  await page
    .getByRole("button", { name: "Apply reviewed historical changes", exact: true })
    .click();
  await page.getByRole("status").filter({ hasText: "Saved" }).waitFor();
  for (const records of [state.plans, state.enrollments, state.terms, state.rates])
    assert.ok(
      records.filter((r) => r.courseId === backdatedId).every((r) => r.from === earlierStart),
    );
  assert.ok(
    state.plans.filter((p) => p.courseId === backdatedId).every((p) => p.anchor === earlierStart),
  );
  assert.ok(state.sessions.some((l) => l.courseId === backdatedId && l.date === earlierStart));
  assert.equal(
    state.sessions.filter((l) => l.courseId === backdatedId && l.status !== "cancelled").length,
    3,
  );
  // Exiting setup retains any accounts that were created inline.
  await page.getByRole("button", { name: "All cohorts", exact: true }).click();
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  await page.getByLabel("Cohort name", { exact: true }).fill("Cohort with unassigned teacher");
  await page.getByLabel("Course language", { exact: true }).selectOption("ENG");
  await page.getByLabel("Start date", { exact: true }).fill(start);
  await page
    .getByLabel("Regular teaching ends (optional)", { exact: true })
    .fill(addDays(start, 1));
  await page.getByRole("button", { name: "Continue to timetables" }).click();
  await page.getByLabel("Subject", { exact: true }).fill("Speaking");
  await page
    .getByRole("button", {
      name: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][
        new Date(`${start}T12:00Z`).getUTCDay()
      ],
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: "Continue to students" }).click();
  await page.getByRole("button", { name: "Continue to payments" }).click();
  await page.getByLabel("Full cohort price", { exact: true }).fill("0");
  await page.getByRole("button", { name: "Review cohort", exact: true }).click();
  await page.getByRole("heading", { name: "Review these warnings", exact: true }).waitFor();
  assert.ok(
    await page.getByRole("button", { name: "Create & activate", exact: true }).isDisabled(),
  );
  await page.getByRole("checkbox", { name: "I have reviewed these warnings." }).check();
  assert.ok(await page.getByRole("button", { name: "Create & activate", exact: true }).isEnabled());
  await page.getByRole("button", { name: "Back to cohorts", exact: true }).click();
  await page.getByRole("alertdialog").waitFor();
  await page.getByRole("button", { name: "Save & leave setup", exact: true }).click();
  await page.getByRole("button", { name: "New cohort", exact: true }).waitFor();
  assert.equal(setupDrafts.size, 1, "intentional exit preserves unfinished setup");
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  await page.getByRole("button", { name: "Resume setup", exact: true }).click();
  await page.getByRole("heading", { name: "Review", exact: true }).waitFor();
  await page.getByRole("button", { name: "Update preview", exact: true }).click();
  await page.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  await page.getByRole("button", { name: "Back to cohorts", exact: true }).click();
  await page.getByRole("button", { name: "Save & leave setup", exact: true }).click();
  await page.getByRole("button", { name: "New cohort", exact: true }).click();
  await page.getByRole("button", { name: "Discard saved setup", exact: true }).click();
  await page.getByRole("button", { name: "Discard setup", exact: true }).click();
  await page.getByLabel("Cohort name", { exact: true }).waitFor();
  assert.equal(setupDrafts.size, 0, "discard removes only the selected setup");
  assert.ok(setupWrites > 10, "edits across all steps upload drafts");
  assert.equal(profiles.filter((p) => p.id === createdId).length, 1);
  assert.deepEqual(errors, []);
  await context.close();
  const demo = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: "Asia/Shanghai",
  });
  await demo.addInitScript(() => {
    localStorage.setItem("aura-preview-session", "admin");
    localStorage.setItem("aura-install-invitation:30000000-0000-0000-0000-000000000001", "never");
  });
  await demo.routeWebSocket("**", (socket) => socket.close());
  const demoWrites = [];
  await demo.route(`${backend}/**`, (route) => {
    if (
      route.request().method() === "POST" &&
      new URL(route.request().url()).pathname.includes("/functions/")
    )
      demoWrites.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  const demoPage = await demo.newPage();
  demoPage.on("pageerror", (error) => errors.push(error.message));
  await demoPage.goto(`${origin}/portal?view=classes`);
  await demoPage.getByRole("heading", { name: "Cohorts", exact: true }).waitFor();
  assert.equal(await demoPage.getByRole("button", { name: "New cohort", exact: true }).count(), 0);
  await demoPage.goto(`${origin}/portal?view=cohorts`);
  await demoPage.getByRole("button", { name: "New cohort", exact: true }).click();
  await demoPage.getByLabel("Cohort name", { exact: true }).fill("Preview guided cohort");
  await demoPage.getByLabel("Course language", { exact: true }).selectOption("ZHO");
  await demoPage.getByLabel("Start date", { exact: true }).fill(start);
  await demoPage.getByLabel("Regular teaching ends (optional)", { exact: true }).fill(end);
  await demoPage.getByRole("button", { name: "Continue to timetables" }).click();
  await demoPage.getByLabel("Subject", { exact: true }).fill("Speaking");
  await demoPage.getByRole("button", { name: "Monday", exact: true }).click();
  await demoPage.getByLabel("Elena Rossi", { exact: true }).check();
  await demoPage.getByRole("button", { name: "Continue to students" }).click();
  await demoPage.getByRole("button", { name: "Add Maya Chen", exact: true }).click();
  await demoPage.getByRole("button", { name: "Create new student", exact: true }).click();
  await demoPage.getByLabel("Full name", { exact: true }).fill("Preview New Student");
  await demoPage.getByLabel("Email", { exact: true }).fill("preview-new@example.invalid");
  await demoPage.getByLabel("Password", { exact: true }).fill("preview-password");
  await demoPage.getByRole("button", { name: "Create account & add", exact: true }).click();
  await demoPage.getByText("Account created", { exact: true }).waitFor();
  await demoPage.getByRole("button", { name: "Continue to payments" }).click();
  await demoPage.getByLabel("Full cohort price", { exact: true }).fill("100");
  await demoPage.getByLabel("Rate for Elena Rossi", { exact: true }).fill("50");
  await demoPage.getByRole("button", { name: "Review cohort", exact: true }).click();
  await demoPage.getByRole("heading", { name: "Lesson & payment preview", exact: true }).waitFor();
  await demoPage.getByRole("button", { name: "Create & activate", exact: true }).click();
  await demoPage.getByRole("heading", { name: "Preview guided cohort", exact: true }).waitFor();
  assert.deepEqual(demoWrites, [], "preview setup must not write live accounts or billing");
  assert.deepEqual(errors, []);
  await demo.close();
  console.log(
    "Cohort setup browser checks passed: multiple timetables, inline accounts, account error recovery, bulk enrollment, student tuition, receipts, lost-response retry, draft creation, warning acknowledgement, all entry points, mobile overflow, preview mode and clean runtime.",
  );
  console.log(`Screenshots: ${output}`);
} finally {
  await browser.close();
}
