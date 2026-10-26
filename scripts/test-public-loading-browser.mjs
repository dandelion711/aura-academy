// Run against a production build. Backend requests are synthetic; no live accounts are used.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});

async function createContext(options = {}) {
  const context = await browser.newContext({ reducedMotion: "reduce", ...options });
  await context.routeWebSocket("**", (socket) => socket.close());
  if (backend) {
    await context.route(`${backend}/**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: "[]",
      }),
    );
  }
  return context;
}

try {
  for (const path of ["/courses", "/about", "/how-it-works"]) {
    const context = await createContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const scripts = [];
    const errors = [];
    page.on("request", (request) => {
      if (request.resourceType() === "script") scripts.push(request.url());
    });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin + path);
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole("heading", { level: 1 }).waitFor();
    const logo = page.locator("header img");
    await logo.evaluate((image) => image.decode());
    assert.match(
      await logo.evaluate((image) => image.currentSrc),
      /aura-university-logo-144.*\.webp$/,
    );
    assert.equal(await logo.getAttribute("width"), "720");
    assert.equal(await logo.getAttribute("height"), "355");
    assert.equal(await page.locator('link[rel="preload"][as="font"]').count(), 2);
    assert.equal(
      scripts.some((url) =>
        /\/(?:guide|portal-messages|PwaUi|StudentPortal|StaffPortal)-/.test(url),
      ),
      false,
      `${path} should not load the handbook, portal translations, or app dialogs`,
    );

    // Offline feedback must work without attempting to download a deferred dialog.
    await context.setOffline(true);
    await page.getByRole("status").filter({ hasText: "You’re offline." }).waitFor();
    assert.equal(
      scripts.some((url) => /\/PwaUi-/.test(url)),
      false,
    );
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`${path}: small images, font preloads, deferred portal code, and offline feedback`);
  }

  // The entry page restores the account once and sends signed-out visitors straight to login.
  const context = await createContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const scripts = [];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (request.resourceType() === "script") scripts.push(request.url());
  });
  await page.goto(origin);
  await page.waitForURL(`${origin}/login`);
  await page.getByLabel("Email address", { exact: true }).waitFor();
  assert.equal(
    scripts.some((url) => /\/(?:portal-(?!messages-)|StudentPortal-|StaffPortal-)/.test(url)),
    false,
  );
  const mascot = page.locator(".pwa-login-mascot");
  await mascot.evaluate((image) => image.decode());
  assert.match(
    await mascot.evaluate((image) => image.currentSrc),
    /mascot-lean-greet-320.*\.webp$/,
  );
  assert.equal(await mascot.getAttribute("fetchpriority"), "high");
  assert.equal(await page.title(), "Sign in — Aura Academy");
  assert.deepEqual(errors, []);
  await context.close();
  console.log("Entry page: direct sign-in navigation with a responsive, prioritized mascot");

  for (const locale of ["en", "ru"]) {
    const context = await createContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript((locale) => {
      if (!localStorage.getItem("gou-locale")) localStorage.setItem("gou-locale", locale);
    }, locale);
    const page = await context.newPage();
    const requests = [];
    const errors = [];
    page.on("request", (request) => requests.push(request.url()));
    page.on("pageerror", (error) => errors.push(error.message));
    await context.route("**/auth/v1/token**", (route) =>
      route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ code: "invalid_credentials", message: "Invalid login credentials" }),
      }),
    );
    await page.goto(`${origin}/login`);
    const email = page.getByLabel(locale === "ru" ? "Электронная почта" : "Email address", {
      exact: true,
    });
    await email.waitFor();
    await page
      .getByRole("button", { name: locale === "ru" ? "Язык" : "Language", exact: true })
      .waitFor();
    if (locale === "en") {
      await page.getByRole("button", { name: "Language", exact: true }).click();
      await page.getByRole("menuitem", { name: "Русский", exact: true }).click();
      await page.getByLabel("Электронная почта", { exact: true }).waitFor();
      await page.reload();
      await page.getByLabel("Электронная почта", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Язык", exact: true }).click();
      await page.getByRole("menuitem", { name: "English", exact: true }).click();
      await email.waitFor();
    }
    await email.fill("student@example.invalid");
    await page.locator("#password").fill("synthetic-password");
    await page.locator("button[type=submit]").click();
    await page
      .getByRole("alert")
      .filter({
        hasText: locale === "ru" ? "Неверная почта или пароль" : "Invalid login credentials",
      })
      .waitFor();
    assert.equal(
      requests.some((url) => /\/(?:portal-messages|I18nProvider)-/.test(url)),
      false,
      "Login and its errors should not load portal or marketing catalogs",
    );
    assert.equal(
      requests.some((url) => url.includes("/rpc/get_web_push_public_key")),
      false,
      "Signed-out login should not discover notification configuration",
    );

    // Unknown errors retain useful offline diagnostics without downloading an error component.
    await context.route("**/auth/v1/token**", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ code: "unexpected_failure", message: "Synthetic sign-in failure" }),
      }),
    );
    await page.locator("button[type=submit]").click();
    const alert = page.getByRole("alert").filter({
      hasText: locale === "ru" ? "Не удалось войти." : "Unable to sign in.",
    });
    await alert.waitFor();
    await context.setOffline(true);
    await alert.locator("summary").click();
    await alert.getByText("Synthetic sign-in failure", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      `Login (${locale}): lightweight catalogs, localized failures, offline diagnostics, no push discovery`,
    );
  }

  for (const role of ["student", "teacher", "admin"]) {
    const context = await createContext();
    await context.addInitScript((role) => {
      localStorage.setItem("aura-preview-session", role);
      localStorage.setItem("gou-locale", "ru");
    }, role);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(origin);
    await page.waitForURL(`${origin}/portal`);
    await page.locator("#portal-content").waitFor();
    await page.locator(".aura-startup-overlay").waitFor({ state: "detached" });
    assert.equal(
      await page.locator("html").getAttribute("lang"),
      role === "admin" ? "en-GB" : "ru-RU",
    );
    await page
      .getByRole("button", { name: role === "admin" ? "Settings" : "Настройки", exact: true })
      .click();
    await page.getByRole("dialog").waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /App settings|Настройки приложения/ })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("heading", { name: /App settings|Настройки приложения/, exact: true })
      .waitFor();
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`Entry page: restores the ${role} preview, document language, and app settings`);
  }

  const guideContext = await createContext();
  const guide = await guideContext.newPage();
  await guide.goto(`${origin}/guide?article=course.timezone`);
  await guide.getByRole("heading", { level: 2, name: "Change cohort timezone" }).waitFor();
  await guide.goto(`${origin}/guide?article=unknown-article`);
  await guide.getByRole("heading", { level: 2, name: "Start here" }).waitFor();
  await guideContext.close();
  console.log("Handbook: deferred content and article validation remain available");
} finally {
  await browser.close();
}
