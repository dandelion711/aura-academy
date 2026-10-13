// Start Vite first. Link checks are synthetic and never sign in or consume a link.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-login-layout";
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});

async function mascotBounds(page) {
  const mascot = page.locator(".pwa-login-mascot");
  await mascot.waitFor();
  assert.equal(await mascot.count(), 1);
  await mascot.evaluate((image) => image.decode());
  return mascot.evaluate((image) => {
    const bounds = image.getBoundingClientRect();
    const card = image.previousElementSibling;
    const cardBounds = card.getBoundingClientRect();
    return {
      outsideCard: card.classList.contains("pwa-login-card"),
      top: bounds.top - cardBounds.top,
      right: bounds.right - cardBounds.right,
      width: bounds.width,
      height: bounds.height,
    };
  });
}

try {
  for (const viewport of [
    { width: 360, height: 800 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 600 },
    { width: 1440, height: 900 },
    { width: 1920, height: 958 },
  ]) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
    let state = "valid";
    let finishChecking;
    let checkingGate = Promise.resolve();
    const errors = [];
    await context.route("**/functions/v1/student-login-link", async (route) => {
      if (route.request().method() === "OPTIONS") {
        return route.fulfill({
          status: 204,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
          },
        });
      }
      assert.equal(route.request().postDataJSON().action, "inspect");
      if (state === "checking") await checkingGate;
      return route.fulfill({
        status: state === "error" ? 503 : 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({
          state: state === "checking" ? "valid" : state,
          display_name: "Jim Oliver",
        }),
      });
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/login`);
    const baseline = await mascotBounds(page);
    assert.equal(baseline.outsideCard, true);
    await page.screenshot({ path: `${output}/login-${viewport.width}.png`, fullPage: true });
    for (const [nextState, heading, path = "/sign-in"] of [
      ["checking", "Checking your sign-in link…"],
      ["valid", "Welcome to Aura"],
      ["invalid", "This sign-in link isn't valid."],
      ["expired", "This link has expired."],
      ["error", "We couldn't check your link."],
      ["expired", "This link has expired.", "/sign-in/browser"],
    ]) {
      state = nextState;
      if (state === "checking") {
        checkingGate = new Promise((resolve) => (finishChecking = resolve));
      }
      await page.goto(`${origin}${path}?layout=${state}#token=${"x".repeat(43)}`);
      await page.getByRole("heading", { name: heading, exact: true }).waitFor();
      assert.deepEqual(
        await mascotBounds(page),
        baseline,
        `${path} ${state} at ${viewport.width}px must match the login mascot`,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        "The mascot must not add horizontal scrolling",
      );
      if (state === "valid") {
        await page.screenshot({ path: `${output}/link-${viewport.width}.png`, fullPage: true });
      }
      if (nextState === "checking") {
        finishChecking?.();
        await page.getByRole("heading", { name: "Welcome to Aura", exact: true }).waitFor();
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Login and link mascot layout matches at ${viewport.width}×${viewport.height}`);
  }
} finally {
  await browser.close();
}
