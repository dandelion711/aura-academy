// Synthetic account data; exercises the real built app without touching live records.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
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
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4173";
const output = "/tmp/aura-chinese-localization";
mkdirSync(output, { recursive: true });
try {
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      locale: "zh-CN",
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    const errors = [];
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin);
    await page.getByRole("button", { name: "语言", exact: true }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    await page.screenshot({ path: `${output}/entry-${width}.png`, fullPage: true });
    await page.goto(`${origin}/courses`);
    await page.getByRole("heading", { name: "英语强化课程", exact: true }).waitFor();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `No public course overflow at ${width}`,
    );
    await page.screenshot({ path: `${output}/courses-${width}.png`, fullPage: true });
    await page.goto(`${origin}/login`);
    await page.getByLabel("密码", { exact: true }).waitFor();
    await page.locator(".aura-startup").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "语言", exact: true }).click();
    await page.getByRole("menuitem", { name: "English", exact: true }).click();
    await page.getByLabel("Password", { exact: true }).waitFor();
    await page.reload();
    await page.getByLabel("Password", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("menuitem", { name: "简体中文", exact: true }).click();
    await page.getByLabel("密码", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("gou-locale")), "zh");
    await page.screenshot({ path: `${output}/login-${width}.png`, fullPage: true });
    const fixture = createFixture();
    await context.routeWebSocket("**", (socket) => socket.close());
    await context.route(`${backend}/**`, (route) => {
      const req = route.request();
      const response = fixture.respond(
        req.url(),
        req.method(),
        req.postData() ? req.postDataJSON() : undefined,
      );
      return route.fulfill({
        status: 200,
        headers: fixtureHeaders(response.count),
        body: JSON.stringify(response.body),
      });
    });
    await context.addInitScript(
      ({ key, session, studentId }) => {
        localStorage.setItem(key, JSON.stringify(session));
        localStorage.setItem("aura-portal-appearance", "glass");
        localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
      },
      { key: storageKey, session, studentId },
    );
    await page.goto(`${origin}/portal`);
    await page.locator(".aura-startup").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "语言", exact: true }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    assert.match(await page.title(), /学习中心/);
    await page.getByRole("button", { name: "语言", exact: true }).click();
    await page.getByRole("menuitem", { name: "Русский", exact: true }).click();
    await page.getByRole("button", { name: "Язык", exact: true }).click();
    await page.getByRole("menuitem", { name: "简体中文", exact: true }).click();
    await page.reload();
    await page.locator(".aura-startup").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "语言", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem("gou-locale")), "zh");
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      `No page overflow at ${width}`,
    );
    await page.screenshot({ path: `${output}/portal-${width}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      `Chinese entry, public courses, login, student overview and language persistence passed at ${width}px`,
    );
  }
} finally {
  await browser.close();
}
