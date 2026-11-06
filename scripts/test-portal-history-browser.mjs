// Real portal screens; synthetic accounts and every backend request intercepted.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import {
  backend,
  identity,
  snapshot,
  session,
  storageKey,
  studentId,
  fixtureHeaders,
} from "./glisse-browser-fixture.mjs";
import { filterCourseState, visibleCourseBalances } from "../src/lib/course-platform/access.ts";
import { scopePortalState } from "../src/lib/course-platform/read-scope.ts";
const { chromium } = createRequire(import.meta.url)(
  process.env.AURA_PLAYWRIGHT_PATH || "playwright",
);
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = "/tmp/aura-portal-history";
mkdirSync(output, { recursive: true });
const state = structuredClone(snapshot.state);
const upcomingOnly = process.argv.includes("--upcoming-enrollment");
if (upcomingOnly) {
  const cohort = state.courses[0];
  const start = new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10);
  cohort.start = start;
  for (const enrollment of state.enrollments)
    if (enrollment.courseId === cohort.id) enrollment.from = start;
  state.sessions = state.sessions.filter((l) => l.courseId !== cohort.id || l.date >= start);
}
const old = state.courses[1];
old.status = "finished";
const teacherId = snapshot.people.find((p) => p.role === "teacher").id;
const adminId = "30000000-0000-4000-8000-000000000001";
const oldClass = identity(old.id);
const homework = state.sessions.map((lesson) => ({
  lesson_id: identity(lesson.id),
  class_id: identity(lesson.courseId),
  class_name: state.courses.find((c) => c.id === lesson.courseId).name,
  class_subject_id: identity(`${lesson.courseId}/${lesson.subjectId}`),
  subject_name: "Subject",
  starts_at: lesson.startsAt,
  student_id: studentId,
  student_name: "Maya Chen",
  status: "completed",
}));
const report = {
  id: "history-version",
  report_id: "history-report",
  revision: 1,
  published_at: new Date().toISOString(),
  class_id: oldClass,
  class_name: old.name,
  student_id: studentId,
  snapshot: {
    month: "2026-09",
    class_id: oldClass,
    class_name: old.name,
    subjects: [
      {
        class_id: oldClass,
        class_name: old.name,
        subject_id: "history-subject",
        subject_name: "Historical subject",
        score: 20,
        note: "",
        teacher_name: "Teacher",
      },
    ],
  },
};
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
let debugPage, debugCalls, debugFailures;
try {
  for (const [role, width] of [
    ["student", 1440],
    ["teacher", 1440],
    ["admin", 1440],
    ["student", 390],
  ]) {
    if (upcomingOnly && role !== "student") continue;
    const id = role === "student" ? studentId : role === "teacher" ? teacherId : adminId;
    const profile = {
      id,
      role,
      full_name: role === "student" ? "Maya Chen" : "Staff",
      email: `${role}@example.invalid`,
      status: "active",
      class_enrollments: [],
      class_teachers: [],
    };
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
      locale: "en-US",
    });
    await context.routeWebSocket("**", (socket) => socket.close());
    const calls = [];
    let failHistory = false;
    let delayWorkspace = false;
    const failures = [];
    const page = await context.newPage();
    debugPage = page;
    debugCalls = calls;
    debugFailures = failures;
    page.on("pageerror", (error) => failures.push(error.message));
    await page.route(`${backend}/**`, async (route) => {
      const request = route.request(),
        url = new URL(request.url());
      const body = request.postData() ? JSON.parse(request.postData()) : {};
      const table = url.pathname.split("/").at(-1);
      const send = (value, count = Array.isArray(value) ? value.length : undefined) =>
        route.fulfill({
          status: 200,
          headers: fixtureHeaders(count),
          body: request.method() === "HEAD" ? "" : JSON.stringify(value),
        });
      if (request.method() === "OPTIONS") return send({});
      calls.push({ table, body, query: url.search });
      if (table === "user") return send({ ...session.user, ...profile });
      if (table === "token") return send({ ...session, user: { ...session.user, ...profile } });
      if (table === "profiles") {
        if (url.searchParams.has("id")) return send(profile);
        return send(
          [
            {
              ...profile,
              id: studentId,
              role: "student",
              class_enrollments: [],
              cohort_student_billing: [],
            },
            { ...profile, id: teacherId, role: "teacher", class_teachers: [] },
          ].filter(
            (p) => !url.searchParams.has("role") || url.searchParams.get("role") === `eq.${p.role}`,
          ),
        );
      }
      if (table === "course-platform") {
        if (delayWorkspace) await new Promise((resolve) => setTimeout(resolve, 1500));
        assert.equal(body.action, "load", "browser checks never mutate production or fixtures");
        if (failHistory && body.courseIds?.includes(oldClass)) {
          failHistory = false;
          return route.fulfill({
            status: 503,
            headers: fixtureHeaders(),
            body: JSON.stringify({ error: "History temporarily unavailable" }),
          });
        }
        const authorized = filterCourseState(state, id, role);
        const selected = body.courseIds
          ?.map((id) => authorized.courses.find((c) => c.id === id || identity(c.id) === id)?.id)
          .filter(Boolean);
        const scoped = scopePortalState(authorized, body.scope, selected);
        const deferred = new Set(scoped.deferredCourseIds);
        const response = {
          ...snapshot,
          ...scoped,
          balances: visibleCourseBalances(state, id, role, snapshot.now).filter(
            (a) => !deferred.has(a.courseId),
          ),
        };
        if (body.scope === "current") {
          assert.ok(!response.state.sessions.some((l) => l.courseId === old.id));
          assert.ok(!response.state.obligations.some((o) => o.courseId === old.id));
          assert.equal(response.state.audit.length, 0);
        }
        return send(response);
      }
      if (table === "portal_student_history_directory")
        return send(
          state.courses.map((c) => ({
            id: identity(c.id),
            name: c.name,
            level: c.level ?? "",
            status: c.status,
          })),
        );
      if (table === "classes")
        return send(
          state.courses.filter((c) => c.status === "active").map((c) => ({ id: identity(c.id) })),
        );
      if (table === "staff_homework_history")
        return send(homework.filter((h) => body.p_include_history || h.class_id !== oldClass));
      if (table === "lesson_homework_register")
        return send(
          homework.filter(
            (h) =>
              !url.searchParams.has("class_id") ||
              url.searchParams.get("class_id").includes(h.class_id),
          ),
        );
      if (table === "cohort_report_versions")
        return send(
          !url.searchParams.has("class_id") || url.searchParams.get("class_id").includes(oldClass)
            ? [report]
            : [],
        );
      if (table === "certificates")
        return send(
          url.searchParams.has("or") && !url.searchParams.get("or").includes(oldClass)
            ? []
            : [
                {
                  id: "history-certificate",
                  class_id: oldClass,
                  title: "History-only certificate",
                  issued_at: snapshot.now,
                  file_url: null,
                  classes: { name: old.name },
                },
              ],
        );
      if (table === "certificate_directory")
        return send({ courses: [], people: [], enrollments: [] });
      return send([]);
    });
    await context.addInitScript(
      ({ key, saved, profile, appOrigin }) => {
        if (location.origin !== appOrigin) return;
        const payload = btoa(
          JSON.stringify({
            sub: profile.id,
            role: "authenticated",
            exp: Math.floor(Date.now() / 1000) + 3600,
          }),
        );
        localStorage.setItem(
          key,
          JSON.stringify({
            ...saved,
            access_token: `e30.${payload}.test`,
            user: { ...saved.user, ...profile },
          }),
        );
        localStorage.setItem("gou-locale", "en");
        localStorage.setItem("aura-portal-appearance", "classic");
      },
      { key: storageKey, saved: session, profile, appOrigin: origin },
    );
    await page.goto(`${origin}/portal`);
    await page.locator('.widget-boundary[data-ready="true"]').first().waitFor({ timeout: 30000 });
    assert.ok(calls.some((c) => c.table === "course-platform" && c.body.scope === "current"));
    if (!upcomingOnly) {
      assert.ok(
        role === "student" ||
          !calls.some((c) => c.table === "course-platform" && c.body.scope === "history"),
        `${role}: staff history stays deferred`,
      );
      assert.ok(
        role === "student" ||
          !calls.some(
            (c) => c.table === "certificates" || c.table === "student_course_assessments",
          ),
      );
    }
    if (role !== "student")
      assert.ok(
        calls.some(
          (c) => c.table === "staff_homework_history" && c.body.p_include_history === false,
        ),
      );
    await page.screenshot({ path: `${output}/${role}-${width}-startup.png`, fullPage: true });
    if (upcomingOnly) {
      const next = state.sessions
        .filter((l) => l.courseId !== old.id && l.status === "planned")
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
      assert.ok(next, "fixture has a lesson after future enrollment begins");
      await page.getByRole("heading", { name: "Speaking", exact: true }).waitFor();
      assert.equal(await page.getByText("No lesson scheduled", { exact: true }).count(), 0);
      await page.getByText(state.courses[0].name, { exact: false }).first().waitFor();
      await page
        .getByRole("button", { name: /^Up next/ })
        .first()
        .click();
      await page.getByText("Attendance calendar", { exact: true }).waitFor();
      const day = new Date(next.startsAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      await page
        .getByRole("button", { name: new RegExp(day) })
        .first()
        .click();
      await page.getByText(state.courses[0].name, { exact: false }).first().waitFor();
      assert.deepEqual(failures, []);
      await page.screenshot({ path: `${output}/upcoming-${width}.png`, fullPage: true });
      console.log(
        `student ${width}px: future enrollment shows next lesson and attendance schedule`,
      );
      await context.close();
      continue;
    }
    if (role === "student") {
      // Preparation finishes without opening Attendance. Both destinations then
      // remain ready even when the network is slow or focus requests a refresh.
      await page.waitForFunction(() =>
        performance
          .getEntriesByType("resource")
          .some((entry) => entry.name.includes("/certificates")),
      );
      await page.waitForTimeout(800);
      const before = calls.filter((c) => c.table === "course-platform").length;
      await page.getByText("View schedule", { exact: true }).click();
      await page.getByText("Attendance calendar", { exact: true }).waitFor();
      await page.waitForFunction(() => !document.querySelector(".portal-app-snapshots"));
      await page.locator(".portal-overview-back").click();
      await page.waitForURL(/view=overview/);
      assert.equal(
        await page.locator('#portal-content [data-ready="false"]').count(),
        0,
        "returning overview never replaces loaded widgets with covers",
      );
      await page.waitForFunction(() => !document.querySelector(".portal-app-snapshots"));
      await page.getByText("View schedule", { exact: true }).click();
      await page.getByText("Attendance calendar", { exact: true }).waitFor();
      assert.equal(
        calls.filter((c) => c.table === "course-platform").length,
        before,
        "opening Attendance and returning reuse prepared data",
      );
      delayWorkspace = true;
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await page.waitForTimeout(500);
      assert.equal(
        await page.locator('#portal-content [data-ready="false"]').count(),
        0,
        "background revalidation keeps Attendance visible",
      );
      assert.ok(
        calls.filter((c) => c.table === "course-platform").length > before,
        "online invalidation still refreshes authoritative data",
      );
      delayWorkspace = false;
      await page.goto(`${origin}/portal?view=performance`);
      await page
        .getByRole("heading", { name: "Performance & certificates", exact: true })
        .waitFor({ timeout: 30000 });
      assert.ok(
        !calls
          .filter((c) => c.table === "course-platform")
          .some((c) => c.body.courseIds?.includes(oldClass)),
        "opening current performance must not prefetch old cohort detail",
      );
      failHistory = width === 1440;
      await page.getByRole("combobox", { name: "Performance class" }).selectOption(oldClass);
      if (width === 1440) {
        await page.getByRole("button", { name: "Try again", exact: true }).first().waitFor();
        assert.equal(await page.getByText("History-only certificate", { exact: true }).count(), 0);
        await page.getByRole("button", { name: "Try again", exact: true }).first().click();
      }
      await page
        .getByRole("heading", { name: "Performance & certificates", exact: true })
        .waitFor({ timeout: 30000 });
      await page.getByText("History-only certificate", { exact: true }).waitFor();
      await page.getByText("20%", { exact: true }).waitFor();
      await page.getByRole("button", { name: /performance report/ }).waitFor();
      await page.reload();
      await page.getByText("History-only certificate", { exact: true }).waitFor();
      await page.getByText("20%", { exact: true }).waitFor();
    } else {
      await page.goto(`${origin}/portal?view=classes`);
      await page.getByLabel("Show inactive cohorts", { exact: true }).check({ timeout: 30000 });
      await page.getByText(old.name, { exact: true }).first().waitFor();
    }
    assert.ok(calls.some((c) => c.table === "course-platform" && c.body.scope === "history"));
    assert.deepEqual(failures, []);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      "history view does not overflow",
    );
    await page.screenshot({ path: `${output}/${role}-${width}-history.png`, fullPage: true });
    console.log(
      `${role} ${width}px: retained student workspace and explicit cohort history checks passed`,
    );
    await context.close();
  }
} catch (error) {
  await debugPage?.screenshot({ path: `${output}/failure.png`, fullPage: true });
  console.error(
    JSON.stringify(
      {
        page: await debugPage?.locator("body").innerText(),
        calls: debugCalls?.slice(-16),
        failures: debugFailures,
      },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await browser.close();
}
