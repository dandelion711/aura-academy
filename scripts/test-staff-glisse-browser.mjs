// Exercise Teacher and Admin Glisse Liquid Glass portals with synthetic Supabase interception.
// Never contacts a live backend.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { emptyState, execute, balances, addDays } from "../src/lib/course-platform/domain.ts";
import { demoAnalytics } from "../src/lib/analytics/demo.ts";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for synthetic request interception");

const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4172";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-staff-glisse-browser";
mkdirSync(output, { recursive: true });

const storageKey = `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`;
const now = new Date().toISOString();
const today = now.slice(0, 10);

const adminId = "30000000-0000-4000-8000-000000000001";
const teacherId = "20000000-0000-4000-8000-000000000001";
const secondTeacherId = "20000000-0000-4000-8000-000000000002";
const studentIds = [
  "10000000-0000-4000-8000-000000000001",
  "10000000-0000-4000-8000-000000000002",
  "10000000-0000-4000-8000-000000000003",
];

function identity(value) {
  const hash = createHash("md5").update(`aura/course-platform/${value}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20)}`;
}

function buildState() {
  let rev = 0;
  const commands = [];
  const specs = [
    {
      id: "staff-cohort-0",
      name: "English B2 · Autumn",
      level: "B2",
      lang: "ENG",
      currency: "AED",
    },
    {
      id: "staff-cohort-1",
      name: "Mandarin A2 · Evening",
      level: "A2",
      lang: "ZHO",
      currency: "USD",
    },
  ];
  for (const [index, spec] of specs.entries()) {
    const push = (type, data) =>
      commands.push({
        id: `staff-fix-${++rev}`,
        type,
        courseId: type === "course.create" ? undefined : spec.id,
        reason: "Synthetic staff QA",
        data,
      });
    push("course.create", {
      id: spec.id,
      name: spec.name,
      level: spec.level,
      languageCode: spec.lang,
      start: addDays(today, -21),
      end: addDays(today, 49),
      timezone: "UTC",
      subjects: [
        { id: "speaking", name: "Speaking" },
        { id: "grammar", name: "Grammar" },
      ],
    });
    push("plan.set", {
      series: `weekly-${index}`,
      subjectId: "speaking",
      from: addDays(today, -21),
      days: [0, 1, 2, 3, 4, 5, 6],
      time: index === 0 ? "10:00" : "14:30",
      minutes: 60,
      teachers: [index === 0 ? teacherId : secondTeacherId],
    });
    for (const sid of studentIds.slice(0, index === 0 ? 3 : 2)) {
      push("enrollment.set", { studentId: sid, from: addDays(today, -21) });
    }
    push("tuition.set", { from: addDays(today, -21), amount: 12000, currency: spec.currency });
    push("rate.set", {
      teacherId: index === 0 ? teacherId : secondTeacherId,
      from: addDays(today, -21),
      amount: 5500,
      currency: spec.currency,
      basis: "lesson",
    });
    push("course.status", { status: "active" });
  }
  const state = execute(
    emptyState(),
    commands,
    { id: adminId, role: "admin", active: true },
    `${addDays(today, -22)}T00:00:00Z`,
    0,
  );
  for (const lesson of state.sessions) {
    if (Date.parse(lesson.startsAt) < Date.parse(now)) {
      lesson.status = "delivered";
      lesson.attendance = {
        [studentIds[0]]: { status: "present", charge: true },
        [studentIds[1]]: { status: "late", charge: true },
      };
    }
  }
  return state;
}

const baseState = buildState();
const baseBalances = balances(baseState, now);
const allProfiles = [
  {
    id: adminId,
    role: "admin",
    full_name: "Hannah Lin",
    email: "admin-glisse@example.invalid",
    status: "active",
    birth_date: "1989-04-12",
  },
  {
    id: teacherId,
    role: "teacher",
    full_name: "Elena Rossi",
    email: "teacher-glisse@example.invalid",
    status: "active",
    birth_date: "1991-09-20",
    class_teachers: [{ class_id: identity("staff-cohort-0") }],
  },
  {
    id: secondTeacherId,
    role: "teacher",
    full_name: "Daniel Brooks",
    email: "daniel-glisse@example.invalid",
    status: "active",
    birth_date: "1988-02-11",
    class_teachers: [{ class_id: identity("staff-cohort-1") }],
  },
  {
    id: studentIds[0],
    role: "student",
    full_name: "Maya Chen",
    email: "maya@example.invalid",
    status: "active",
    birth_date: "2002-05-14",
    class_enrollments: [
      { class_id: identity("staff-cohort-0"), status: "active", classes: { level: "B2" } },
      { class_id: identity("staff-cohort-1"), status: "active", classes: { level: "A2" } },
    ],
  },
  {
    id: studentIds[1],
    role: "student",
    full_name: "Noah Williams",
    email: "noah@example.invalid",
    status: "active",
    birth_date: "2001-11-02",
    class_enrollments: [
      { class_id: identity("staff-cohort-0"), status: "active", classes: { level: "B2" } },
    ],
  },
  {
    id: studentIds[2],
    role: "student",
    full_name: "Sofia Petrova",
    email: "sofia@example.invalid",
    status: "active",
    birth_date: "2003-07-30",
    class_enrollments: [
      { class_id: identity("staff-cohort-0"), status: "active", classes: { level: "B2" } },
    ],
  },
];

const identityKeys = [
  ...baseState.courses.map((c) => c.id),
  ...baseState.courses.flatMap((c) => c.subjects.map((s) => `${c.id}/${s.id}`)),
  ...baseState.sessions.map((s) => s.id),
];
const baseSnapshot = {
  state: baseState,
  balances: baseBalances,
  now,
  identities: Object.fromEntries(identityKeys.map((k) => [k, identity(k)])),
  people: allProfiles.map((p) => ({
    id: p.id,
    name: p.full_name,
    email: p.email,
    role: p.role,
    status: p.status,
  })),
  meetingUrls: {},
  studentBilling: baseBalances,
};

function makeSession(role) {
  const activeProfile = role === "admin" ? allProfiles[0] : allProfiles[1];
  const expiry = Math.floor(Date.now() / 1000) + 86400;
  const user = {
    id: activeProfile.id,
    email: activeProfile.email,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: now,
  };
  return {
    profile: activeProfile,
    user,
    session: {
      access_token: `e30.${Buffer.from(
        JSON.stringify({ sub: activeProfile.id, role: "authenticated", exp: expiry }),
      ).toString("base64url")}.test`,
      refresh_token: "synthetic-refresh",
      token_type: "bearer",
      expires_in: 86400,
      expires_at: expiry,
      user,
    },
  };
}

function fixtureHeaders(count) {
  return {
    "access-control-allow-origin": "*",
    "access-control-allow-headers":
      "authorization, apikey, content-type, accept-profile, content-profile, prefer, range, range-unit, x-client-info, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
    "access-control-allow-methods": "GET,POST,PATCH,DELETE,HEAD,OPTIONS",
    "access-control-expose-headers": "content-range",
    ...(count === undefined ? {} : { "content-range": count ? `0-${count - 1}/${count}` : "*/0" }),
    "content-type": "application/json",
  };
}

function createStaffFixture(role) {
  const auth = makeSession(role);
  let notificationsRead = false;
  let calendarEnabled = false;
  const announcements = [
    {
      id: "ann-1",
      title: "Midterm speaking rubric updated",
      body: "Updated oral scoring guidelines are live for this term.",
      audience: "all",
      class_id: null,
      author_id: adminId,
      created_at: now,
      published_at: now,
      pinned: true,
    },
    {
      id: "ann-2",
      title: "Friday workshop room change",
      body: "Evening conversation studio moves to Online Room B.",
      audience: "students",
      class_id: identity("staff-cohort-0"),
      author_id: teacherId,
      created_at: now,
      published_at: now,
      pinned: false,
    },
  ];
  return {
    auth,
    respond(url, method, body) {
      const parsed = new URL(url);
      const path = parsed.pathname;
      if (method === "OPTIONS") return { body: {} };
      if (path === "/auth/v1/token") return { body: auth.session };
      if (path === "/auth/v1/user") return { body: auth.user };
      if (path === "/rest/v1/profiles") {
        if (parsed.searchParams.has("id")) return { body: auth.profile };
        const roleFilter = parsed.searchParams.get("role")?.replace("eq.", "");
        const list = roleFilter ? allProfiles.filter((p) => p.role === roleFilter) : allProfiles;
        return { body: list, count: list.length };
      }
      if (path === "/functions/v1/course-platform") {
        if (body?.action === "preview") {
          return {
            body: {
              token: "synthetic-token",
              lessons: [],
              before: baseBalances,
              after: baseBalances,
              teacherBefore: [],
              teacherAfter: [],
              issues: [],
            },
          };
        }
        return { body: baseSnapshot };
      }
      if (path === "/functions/v1/admin-analytics") {
        if (body?.action === "rup-rate") {
          return { body: { rate: 3.6725, asOf: today, source: "Synthetic" } };
        }
        return { body: demoAnalytics(body || { month: today.slice(0, 7) }) };
      }
      if (path === "/functions/v1/calendar-feed") {
        if (body?.action === "enable") calendarEnabled = true;
        if (body?.action === "revoke") calendarEnabled = false;
        return {
          body: {
            url: calendarEnabled
              ? `${backend}/functions/v1/calendar-feed/v1.${auth.profile.id}.${"b".repeat(64)}.ics`
              : null,
          },
        };
      }
      if (path === "/rest/v1/rpc/mark_notifications_read") {
        notificationsRead = true;
        return { body: null };
      }
      if (path === "/rest/v1/notifications") {
        const items = [
          {
            id: "staff-notice-1",
            kind: "announcement",
            title: "Cohort schedule synced",
            body: "English B2 · Autumn lessons are ready for attendance.",
            target: { view: "attendance" },
            created_at: now,
            read_at: notificationsRead ? now : null,
            resolved_at: null,
          },
        ];
        const unreadOnly = parsed.searchParams.has("read_at");
        return {
          body: unreadOnly && notificationsRead ? [] : items,
          count: unreadOnly ? (notificationsRead ? 0 : 1) : items.length,
        };
      }
      if (path === "/rest/v1/announcements") {
        if (method === "POST" && body) {
          const created = {
            id: `ann-${announcements.length + 1}`,
            created_at: now,
            author_id: auth.profile.id,
            ...body,
          };
          announcements.unshift(created);
          return { body: created };
        }
        return { body: announcements, count: announcements.length };
      }
      if (path === "/rest/v1/rpc/certificate_directory") {
        return { body: { courses: [], people: allProfiles, enrollments: [] } };
      }
      return { body: [] };
    },
  };
}

async function openStaffContext(
  browser,
  { role, width, height, colorScheme, appearance = "glass" },
) {
  const fixture = createStaffFixture(role);
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme,
    serviceWorkers: "block",
  });
  await context.routeWebSocket("**", (socket) => socket.close());
  await context.route(`${backend}/**`, async (route) => {
    const req = route.request();
    let parsedBody;
    try {
      parsedBody = req.postData() ? req.postDataJSON() : undefined;
    } catch {
      parsedBody = undefined;
    }
    const res = fixture.respond(req.url(), req.method(), parsedBody);
    return route.fulfill({
      status: 200,
      headers: fixtureHeaders(res.count),
      body: JSON.stringify(res.body),
    });
  });
  await context.addInitScript(
    ({ expectedOrigin, key, sessionValue, mode }) => {
      if (location.origin !== expectedOrigin) return;
      localStorage.setItem("gou-locale", "en");
      localStorage.setItem("aura-portal-appearance", mode);
      localStorage.setItem(key, JSON.stringify(sessionValue));
    },
    {
      expectedOrigin: new URL(origin).origin,
      key: storageKey,
      sessionValue: fixture.auth.session,
      mode: appearance,
    },
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, errors, fixture };
}

async function waitForGlassShell(page) {
  await page.locator(".staff-glass-workspace.portal-glass-workspace").waitFor({ timeout: 15000 });
  await page
    .getByText("Opening your learning center...")
    .waitFor({ state: "detached", timeout: 10000 })
    .catch(() => {});
  await page.waitForTimeout(450);
}

async function assertSidebarAndSvgBudget(page, label) {
  const sidebar = page.locator(".staff-glass-workspace .lg-sidebar-panel.portal-sidebar");
  assert.equal(await sidebar.count(), 1, `${label}: expected .lg-sidebar-panel.portal-sidebar`);
  const sidebarState = await sidebar.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      backdrop: style.backdropFilter || style.webkitBackdropFilter || "",
      drawnWhole:
        node.getAttribute("data-drawn") === "whole" &&
        Boolean(node.querySelector(".lg-drawn > canvas")),
    };
  });
  assert.ok(
    sidebarState.drawnWhole || /blur\(\d+(\.\d+)?px\)/.test(sidebarState.backdrop),
    `${label}: expected WebGL drawn glass or blur on sidebar, got ${JSON.stringify(sidebarState)}`,
  );
  assert.ok(
    !sidebarState.backdrop.includes("url("),
    `${label}: expected no SVG backdrop-filter on sidebar, got ${sidebarState.backdrop}`,
  );
  const restingSvgCount = await page.evaluate(() => {
    const candidates = document.querySelectorAll(
      ".portal-glass-workspace .lg-glass, .portal-glass-workspace .lg-sidebar-panel, .portal-glass-workspace .lg-sidebar-trigger, .portal-glass-workspace .lg-toolbar-group, .portal-glass-workspace .lg-tab-bar-glass, .portal-glass-workspace .portal-nav-indicator, .portal-glass-workspace .overview-widget-material, .portal-glass-workspace .aura-action-menu .lg-menu > .lg-button",
    );
    let count = 0;
    for (const node of candidates) {
      if (node.closest(".lg-menu-surface, dialog[open]")) continue;
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const bf = style.backdropFilter || style.webkitBackdropFilter || "";
      if (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 0 &&
        rect.height > 0 &&
        bf.includes("url(")
      ) {
        count++;
      }
    }
    return count;
  });
  assert.ok(
    restingSvgCount <= 1,
    `${label}: Chrome Dawn GPU cliff invariant violated — resting SVG backdrop-filter count is ${restingSvgCount} (expected <= 1)`,
  );
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `${label}: horizontal overflow detected (${metrics.scrollWidth} > ${metrics.innerWidth})`,
  );
}

async function assertMobileTabBar(page, label) {
  const tabBar = page.locator(".lg-tab-bar");
  await tabBar.waitFor({ state: "visible", timeout: 10000 });
  const { tabCount, labels } = await tabBar.evaluate((bar) => {
    const tabCount = bar.querySelectorAll('[role="tab"], button.lg-tab').length;
    const labels = [...bar.querySelectorAll(".lg-tab-label")].map((el) => ({
      text: el.textContent?.trim() || "",
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    return { tabCount, labels };
  });
  assert.equal(tabCount, 5, `${label}: expected 5 mobile tabs, got ${tabCount}`);
  assert.ok(labels.length >= 5, `${label}: expected visible tab labels`);
  for (const tab of labels) {
    assert.ok(
      tab.scrollWidth <= tab.clientWidth + 1,
      `${label}: tab label "${tab.text}" truncated (${tab.scrollWidth} > ${tab.clientWidth})`,
    );
  }
}

const browser = await chromium.launch({ channel: "chrome", headless: true });

try {
  // 1. Desktop (1440x900) Light & Dark for Teacher and Admin
  for (const role of ["teacher", "admin"]) {
    for (const colorScheme of ["light", "dark"]) {
      const { context, page, errors } = await openStaffContext(browser, {
        role,
        width: 1440,
        height: 900,
        colorScheme,
      });
      try {
        await page.goto(`${origin}/portal?view=overview`);
        await waitForGlassShell(page);
        await assertSidebarAndSvgBudget(page, `${role} overview ${colorScheme}`);
        await assertNoHorizontalOverflow(page, `${role} overview ${colorScheme}`);
        await page.screenshot({ path: `${output}/${role}-overview-desktop-${colorScheme}.png` });

        // Role-gated Language menu
        const languageBtn = page.getByRole("button", { name: "Language", exact: true });
        if (role === "teacher") {
          assert.equal(await languageBtn.count(), 1, "Teacher must show Language glass menu");
          if (colorScheme === "light") {
            await languageBtn.click();
            await page.getByRole("menuitem", { name: "Русский" }).click();
            await page.locator('[role="menu"]').waitFor({ state: "detached" });
            await page.getByRole("button", { name: "Язык", exact: true }).click();
            await page.getByRole("menuitem", { name: "English" }).click();
            await page.locator('[role="menu"]').waitFor({ state: "detached" });
          }
        } else {
          assert.equal(await languageBtn.count(), 0, "Admin must NOT show Language menu");
        }

        // Notifications & Account glass menus + Settings GlassModal (light pass)
        if (colorScheme === "light") {
          await page.getByRole("button", { name: /Open notifications/ }).click();
          await page.getByRole("menuitem", { name: /Cohort schedule synced/ }).waitFor();
          assert.match(
            await page.getByRole("menu", { name: /Open notifications/ }).getAttribute("class"),
            /lg-menu-card/,
          );
          await page
            .getByRole("menuitem", { name: "Mark all notifications as read", exact: true })
            .click();
          await page.getByRole("menu").waitFor({ state: "detached" });

          await page.getByRole("button", { name: "Your account", exact: true }).click();
          await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
          const settingsDialog = page.getByRole("dialog");
          await settingsDialog.waitFor();
          if (role === "teacher") {
            await page.screenshot({ path: `${output}/staff-modal-settings-light.png` });
          }
          await page.getByRole("button", { name: "Close", exact: true }).click();
          await settingsDialog.waitFor({ state: "detached" });
        }

        // Admin Analytics screenshots + SVG budget check
        if (role === "admin") {
          await page.goto(`${origin}/portal?view=analytics`);
          await waitForGlassShell(page);
          await page.locator(".analytics-metric").first().waitFor({ timeout: 15000 });
          await page.waitForTimeout(300);
          await assertSidebarAndSvgBudget(page, `admin analytics ${colorScheme}`);
          await assertNoHorizontalOverflow(page, `admin analytics ${colorScheme}`);
          await page.screenshot({ path: `${output}/admin-analytics-desktop-${colorScheme}.png` });
        }

        // Staff modals + Radix Popover inside GlassModal
        if (role === "teacher" && colorScheme === "light") {
          // Create announcement GlassModal
          await page.goto(`${origin}/portal?view=announcements`);
          await waitForGlassShell(page);
          await page.getByRole("button", { name: "New announcement", exact: true }).click();
          await page.getByRole("dialog").waitFor();
          await page.waitForTimeout(200);
          await page.screenshot({ path: `${output}/staff-modal-announcement-light.png` });
          await page
            .getByRole("dialog")
            .getByRole("button", { name: "Close", exact: true })
            .click();
          await page.getByRole("dialog").waitFor({ state: "detached" });
        }

        if (role === "admin" && colorScheme === "dark") {
          // Add student GlassModal
          await page.goto(`${origin}/portal?view=students`);
          await waitForGlassShell(page);
          await assertSidebarAndSvgBudget(page, "admin students dark");
          await page.getByRole("button", { name: "Add student", exact: true }).click();
          const addStudentDialog = page.getByRole("dialog");
          await addStudentDialog.waitFor();
          await addStudentDialog.getByLabel("Full name", { exact: true }).waitFor();
          await addStudentDialog.getByRole("button", { name: "Close", exact: true }).click();
          await addStudentDialog.waitFor({ state: "detached" });

          // Admin Payments view (dark mode + SVG budget)
          await page.goto(`${origin}/portal?view=payments`);
          await waitForGlassShell(page);
          await assertSidebarAndSvgBudget(page, "admin payments dark");
          await page.screenshot({ path: `${output}/admin-payments-desktop-dark.png` });

          // Record payment GlassModal (inside Cohort management) + Radix Popover interactivity inside top-layer <dialog>
          await page.goto(`${origin}/portal?view=cohorts`);
          await waitForGlassShell(page);
          await assertSidebarAndSvgBudget(page, "admin cohorts dark");
          await page
            .getByRole("button", { name: /English B2/ })
            .first()
            .click();
          await page.getByRole("button", { name: "Record payment", exact: true }).click();
          const paymentDialog = page.getByRole("dialog");
          await paymentDialog.waitFor();
          await page.waitForTimeout(200);
          // Test SearchPicker Radix Popover inside GlassModal
          await paymentDialog.getByRole("button", { name: "Student", exact: true }).click();
          const studentChoice = page.getByRole("button", { name: "Maya Chen", exact: true });
          await studentChoice.waitFor({ state: "visible", timeout: 5000 });
          await studentChoice.click();
          // Test CurrencySelect Radix Popover inside GlassModal
          await paymentDialog.getByRole("button", { name: "Currency", exact: true }).click();
          await page.getByLabel("Search currencies", { exact: true }).fill("EUR");
          const currencyOption = page.getByRole("option").filter({ hasText: "EUR" }).first();
          await currencyOption.waitFor({ state: "visible", timeout: 5000 });
          await page.waitForTimeout(220);
          await page.screenshot({ path: `${output}/staff-modal-record-payment-dark.png` });
          await currencyOption.click();
          assert.match(
            await paymentDialog.getByRole("button", { name: "Currency", exact: true }).innerText(),
            /EUR/,
          );
          await paymentDialog.getByRole("button", { name: "Cancel", exact: true }).click();
          await paymentDialog.waitFor({ state: "detached" });
        }

        // Full workflow navigation with zero pageerrors + SVG budget checks on key views
        if (colorScheme === "light") {
          const views =
            role === "teacher"
              ? [
                  "overview",
                  "classes",
                  "students",
                  "attendance",
                  "assignments",
                  "performance",
                  "announcements",
                  "payments",
                  "cohorts",
                ]
              : [
                  "overview",
                  "analytics",
                  "classes",
                  "students",
                  "teachers",
                  "attendance",
                  "assignments",
                  "performance",
                  "announcements",
                  "payments",
                  "cohorts",
                ];
          const budgetViews = new Set([
            "overview",
            "analytics",
            "classes",
            "cohorts",
            "students",
            "teachers",
            "payments",
          ]);
          for (const view of views) {
            await page.goto(`${origin}/portal?view=${view}`);
            await waitForGlassShell(page);
            if (budgetViews.has(view)) {
              await assertSidebarAndSvgBudget(page, `${role} ${view} light`);
            }
            if (role === "admin" && view === "classes") {
              const cohortCard = page.getByRole("heading", { name: /English B2/ }).first();
              if (await cohortCard.count()) {
                await cohortCard.click();
                await page
                  .getByText("Cohort workspace", { exact: true })
                  .waitFor({ timeout: 5000 });
                await assertSidebarAndSvgBudget(page, "admin cohort workspace light");
              }
            }
            await assertNoHorizontalOverflow(page, `${role} ${view} light`);
          }
        }

        assert.deepEqual(errors, [], `${role} desktop ${colorScheme}: unexpected pageerrors`);
        console.log(
          `PASS: ${role} desktop 1440px (${colorScheme}) — glass shell, menus, modals, popovers, navigation`,
        );
      } finally {
        await context.close();
      }
    }
  }

  // 2. Mobile 390x844 (light & dark) and Narrow Mobile 320x844 (light) for Teacher and Admin
  for (const role of ["teacher", "admin"]) {
    for (const [width, colorScheme] of [
      [390, "light"],
      [390, "dark"],
      [320, "light"],
    ]) {
      const { context, page, errors } = await openStaffContext(browser, {
        role,
        width,
        height: 844,
        colorScheme,
      });
      try {
        await page.goto(`${origin}/portal?view=overview`);
        await waitForGlassShell(page);
        await assertMobileTabBar(page, `${role} ${width}px ${colorScheme}`);
        await assertNoHorizontalOverflow(page, `${role} ${width}px ${colorScheme}`);
        if (width === 390) {
          await page.screenshot({ path: `${output}/${role}-mobile-390-${colorScheme}.png` });
        }
        assert.deepEqual(
          errors,
          [],
          `${role} mobile ${width}px ${colorScheme}: unexpected pageerrors`,
        );
        console.log(
          `PASS: ${role} mobile ${width}px (${colorScheme}) — 5 non-truncated tabs, zero overflow`,
        );
      } finally {
        await context.close();
      }
    }
  }

  // 3. Classic mode fallback for Teacher and Admin (1440px & 390px)
  for (const role of ["teacher", "admin"]) {
    for (const width of [1440, 390]) {
      const { context, page, errors } = await openStaffContext(browser, {
        role,
        width,
        height: 844,
        colorScheme: "light",
        appearance: "classic",
      });
      try {
        await page.goto(`${origin}/portal?view=overview`);
        await page.locator(".staff-classic-workspace").waitFor({ timeout: 15000 });
        assert.equal(await page.locator(".staff-glass-workspace").count(), 0);
        await assertNoHorizontalOverflow(page, `${role} classic ${width}px`);
        assert.deepEqual(errors, [], `${role} classic ${width}px: unexpected pageerrors`);
        console.log(`PASS: ${role} classic fallback ${width}px — .staff-classic-workspace clean`);
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
