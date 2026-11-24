// Test native Glisse 0.6.0 optics and deferred locale loading against the production app.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  backend,
  createFixture,
  fixtureHeaders,
  session,
  storageKey,
  studentId,
} from "./glisse-browser-fixture.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const browser = await chromium.launch({ channel: "chrome" });
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4272";
async function prepare(failure) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: "block",
  });
  await context.routeWebSocket("**", (socket) => socket.close());
  const fixture = createFixture();
  await context.route(`${backend}/**`, (route) => {
    const req = route.request();
    const data = fixture.respond(
      req.url(),
      req.method(),
      req.postData() ? req.postDataJSON() : undefined,
    );
    return route.fulfill({
      status: 200,
      headers: fixtureHeaders(data.count),
      body: JSON.stringify(data.body),
    });
  });
  await context.addInitScript(
    ({ session, storageKey, studentId, failure, origin }) => {
      if (location.origin !== origin) return;
      localStorage.setItem(storageKey, JSON.stringify(session));
      localStorage.setItem("gou-locale", "en");
      localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
      if (failure === "no-worker") Object.defineProperty(window, "Worker", { value: undefined });
      if (failure === "no-canvas")
        Object.defineProperty(window, "OffscreenCanvas", { value: undefined });
    },
    { session, storageKey, studentId, failure, origin: new URL(origin).origin },
  );
  const page = await context.newPage();
  const requests = [],
    errors = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${origin}/portal`);
  await page.locator('[data-widget-open="homework"]').waitFor();
  await page.waitForFunction(
    () => !document.querySelector('.widget-boundary[data-ready="true"] > .widget-cover'),
  );
  return { context, page, requests, errors };
}
try {
  const { context, page, requests, errors } = await prepare();
  await page.locator('.overview-widget-material[data-material-ready="true"]').first().waitFor();
  assert.ok(
    !requests.some((u) => /\/(?:ru|zh)-[^/]+\.js/.test(u)),
    "English startup must not download other portal catalogs",
  );
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 844 });
    // Distant panels prepare on approach; inspect each at its current size.
    const count = await page.locator(".overview-widget-material").count();
    for (let index = 0; index < count; index++) {
      await page.evaluate(
        (i) =>
          document.querySelectorAll(".overview-widget-material")[i]?.scrollIntoView({
            block: "center",
            behavior: "instant",
          }),
        index,
      );
      await page.waitForFunction((i) => {
        const node = document.querySelectorAll(".overview-widget-material")[i];
        if (!node) return false;
        const id = /#([^")]+)/.exec(node.style.getPropertyValue("--lg-filter"))?.[1];
        const filter = id ? document.getElementById(id) : null;
        return (
          Boolean(filter) &&
          /#glisse-backdrop-/.test(node.style.getPropertyValue("--lg-filter")) &&
          node.hasAttribute("data-rim") &&
          Number(filter.getAttribute("width")) === node.offsetWidth &&
          Number(filter.getAttribute("height")) === node.offsetHeight
        );
      }, index);
    }
  }
  console.log(
    "390/320/768px @2x: native Glisse 0.6.0 backdrop lenses & rims initialize and resize cleanly",
  );
  await page.evaluate(() => {
    window.originalWorkspace = document.querySelector(".student-workspace");
  });
  const denyRussian = (route) => route.abort();
  await context.route("**/ru-*.js", denyRussian);
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.waitForTimeout(600);
  await page.getByRole("menuitem", { name: /Русский/ }).click();
  await page.getByText("Could not complete this action. Try again.", { exact: true }).waitFor();
  assert.ok(await page.getByRole("button", { name: "Language", exact: true }).isVisible());
  assert.equal(await page.evaluate(() => localStorage.getItem("gou-locale")), "en");
  assert.ok(
    await page.evaluate(
      () => window.originalWorkspace === document.querySelector(".student-workspace"),
    ),
  );
  await context.unroute("**/ru-*.js", denyRussian);
  console.log(
    "A failed language download preserves the current language, saved preference and workspace; retry is available",
  );
  let release;
  const hold = new Promise((resolve) => {
    release = resolve;
  });
  await context.route("**/ru-*.js", async (route) => {
    await hold;
    await route.continue();
  });
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("menu", { name: "Language", exact: true }).waitFor();
  await page.waitForTimeout(600);
  await page.getByRole("menuitem", { name: /Русский/ }).click();
  await page.waitForTimeout(250);
  assert.ok(
    await page.evaluate(
      () =>
        window.originalWorkspace === document.querySelector(".student-workspace") &&
        window.originalWorkspace.isConnected,
    ),
  );
  release();
  await page.getByRole("button", { name: "Язык", exact: true }).waitFor();
  assert.ok(
    await page.evaluate(
      () => window.originalWorkspace === document.querySelector(".student-workspace"),
    ),
  );
  assert.ok(requests.some((u) => /\/ru-[^/]+\.js/.test(u)));
  assert.ok(!requests.some((u) => /\/zh-[^/]+\.js/.test(u)));
  await page.getByRole("button", { name: "Язык", exact: true }).click();
  await page.waitForTimeout(600);
  await page.getByRole("menuitem", { name: /简体中文/ }).click();
  await page.getByRole("button", { name: "语言", exact: true }).waitFor();
  assert.ok(requests.some((u) => /\/zh-[^/]+\.js/.test(u)));
  await context.setOffline(true);
  await page.getByRole("button", { name: "语言", exact: true }).click();
  await page.waitForTimeout(600);
  await page.getByRole("menuitem", { name: /English/ }).click();
  await page.getByRole("button", { name: "Language", exact: true }).waitFor();
  assert.ok(
    await page.evaluate(
      () => window.originalWorkspace === document.querySelector(".student-workspace"),
    ),
  );
  assert.deepEqual(errors, []);
  await context.close();
  console.log(
    "Catalogs load only when selected; a delayed language load preserves the workspace; a loaded language switches offline",
  );
  for (const failure of ["no-worker", "no-canvas"]) {
    const { context, page, errors } = await prepare(failure);
    assert.equal(await page.locator(".overview-widget-material").count(), 6);
    for (let index = 0; index < 6; index++) {
      await page.evaluate(
        (index) =>
          document
            .querySelectorAll(".overview-widget-material")
            [index].scrollIntoView({ block: "center", behavior: "instant" }),
        index,
      );
      await page.waitForFunction(
        (index) => {
          const node = document.querySelectorAll(".overview-widget-material")[index];
          return (
            /#glisse-backdrop-/.test(node.style.getPropertyValue("--lg-filter")) &&
            node.hasAttribute("data-rim")
          );
        },
        index,
      );
    }
    await page.locator('[data-widget-open="homework"]').click();
    await page.waitForURL(/view=assignments/);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${failure}: native Glisse lens initializes and the native widget control works`);
  }
} finally {
  await browser.close();
}
