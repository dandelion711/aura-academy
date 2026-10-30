// Production build; all account traffic uses the shared synthetic fixture.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  backend,
  createFixture,
  fixtureHeaders,
  session,
  storageKey,
} from "./glisse-browser-fixture.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4272";
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  const fixture = createFixture();
  await context.route(`${backend}/**`, (route) => {
    const request = route.request();
    const response = fixture.respond(
      request.url(),
      request.method(),
      request.postData() ? JSON.parse(request.postData()) : undefined,
    );
    return route.fulfill({
      status: 200,
      headers: fixtureHeaders(response.count),
      body: JSON.stringify(response.body),
    });
  });
  await context.addInitScript(
    ({ origin, storageKey, session }) => {
      if (location.origin !== origin) return;
      localStorage.setItem("gou-locale", "en");
      localStorage.setItem(storageKey, JSON.stringify(session));
    },
    { origin, storageKey, session },
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let requested = false;
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route("**/assets/StudentWorkflow-*.js", async (route) => {
    requested = true;
    await gate;
    await route.continue();
  });
  await page.goto(`${origin}/portal`);
  await page.locator('[data-widget-open="homework"]').waitFor();
  await page.locator(".aura-startup-overlay").waitFor({ state: "detached" });
  assert.equal(requested, false, "Overview must not download detailed workflows");
  await page.evaluate(() => {
    window.__originalWorkspace = document.querySelector(".student-workspace");
  });
  await page.locator('[data-widget-open="homework"]').click();
  await page.waitForTimeout(500);
  assert.equal(requested, true);
  assert.equal(
    await page.evaluate(
      () => window.__originalWorkspace === document.querySelector(".student-workspace"),
    ),
    true,
    "Slow workflow loading keeps the shell mounted",
  );
  assert.equal(
    new URL(page.url()).search,
    "",
    "The overview stays visible until the destination code is ready",
  );
  release();
  await page.waitForURL("**/portal?view=assignments");
  await page.getByRole("heading", { name: "Homework history", exact: true }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();
  console.log(
    "Overview skips detail downloads; delayed workflow resolves within the mounted shell.",
  );
} finally {
  await browser.close();
}
