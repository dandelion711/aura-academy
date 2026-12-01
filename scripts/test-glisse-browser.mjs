import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { backend, createFixture, fixtureHeaders } from "./glisse-browser-fixture.mjs";

const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4172";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-glisse-browser";
mkdirSync(output, { recursive: true });
const engine = process.env.AURA_TEST_BROWSER || "chromium";
const browser =
  engine === "webkit"
    ? await webkit.launch()
    : await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      // Synthetic backend routing must bypass the worker cache in both engines.
      serviceWorkers: "block",
      reducedMotion: width === 320 ? "reduce" : "no-preference",
    });
    await context.routeWebSocket("**", (socket) => socket.close());
    const fixture = createFixture();
    await context.route(`${backend}/**`, async (route) => {
      const request = route.request();
      const response = fixture.respond(
        request.url(),
        request.method(),
        request.postData() ? request.postDataJSON() : undefined,
      );
      return route.fulfill({
        status: 200,
        headers: fixtureHeaders(response.count),
        body: JSON.stringify(response.body),
      });
    });
    const page = await context.newPage();
    await context.addInitScript((origin) => {
      if (location.origin === origin) localStorage.setItem("gou-locale", "en");
    }, new URL(origin).origin);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    try {
      await page.goto(`${origin}/login`);
      const login = page.getByRole("button", { name: "Sign in", exact: true });
      await page.locator('button[type="submit"].lg-button').waitFor();
      assert.match(await login.getAttribute("class"), /lg-button/);
      await page
        .getByLabel("Email address", { exact: true })
        .fill("glisse-student@example.invalid");
      await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
      await login.click();
      await page.locator(".student-workspace").waitFor();
      await page.locator(".widget-boundary[data-ready='true']").first().waitFor();
      const sidebarSelector = ".student-glass-workspace .lg-sidebar-panel.portal-sidebar";
      assert.equal(await page.locator(sidebarSelector).count(), 1);
      assert.equal(await page.locator(".student-workspace .student-sidebar-glass").count(), 0);
      const sidebarState = await page.locator(sidebarSelector).evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          backdrop: style.backdropFilter || style.webkitBackdropFilter || "",
          drawnWhole: node.getAttribute("data-drawn") === "whole" && Boolean(node.querySelector(".lg-drawn > canvas")),
        };
      });
      assert.ok(
        sidebarState.drawnWhole || /blur\(\d+(\.\d+)?px\)/.test(sidebarState.backdrop),
        `expected WebGL drawn glass or lightweight blur, got ${JSON.stringify(sidebarState)}`,
      );
      assert.ok(
        !sidebarState.backdrop.includes("url("),
        `expected no SVG backdrop-filter on sidebar, got ${sidebarState.backdrop}`,
      );
      const nonFocalSvgBackdrops = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".student-glass-workspace .lg-sidebar-panel, .student-glass-workspace .lg-sidebar-trigger, .student-glass-workspace .lg-toolbar-group, .student-glass-workspace .lg-tab-bar-glass, .student-glass-workspace .portal-nav-indicator, .student-glass-workspace .aura-action-menu .lg-menu > .lg-button",
          ),
        ]
          .map((node) => getComputedStyle(node).backdropFilter || "")
          .filter((value) => value.includes("url(")),
      );
      assert.deepEqual(nonFocalSvgBackdrops, []);
      const totalRestingSvgBackdrops = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".student-glass-workspace .lg-sidebar-panel, .student-glass-workspace .lg-sidebar-trigger, .student-glass-workspace .lg-toolbar-group, .student-glass-workspace .lg-tab-bar-glass, .student-glass-workspace .portal-nav-indicator, .student-glass-workspace .student-location-material, .student-glass-workspace .aura-action-menu .lg-menu > .lg-button",
          ),
        ]
          .filter((node) => {
            const style = getComputedStyle(node);
            const rect = node.getBoundingClientRect();
            return style.display !== "none" && rect.width > 0 && rect.height > 0 && (style.backdropFilter || "").includes("url(");
          })
          .length,
      );
      assert.ok(
        totalRestingSvgBackdrops <= 1,
        `expected at most 1 resting SVG lens to stay below Chrome Dawn stall cliff, got ${totalRestingSvgBackdrops}`,
      );
      const language = page.getByRole("button", { name: "Language", exact: true });
      await language.click();
      await page.getByRole("menuitem", { name: "Русский" }).click();
      await page.locator('[role="menu"]').waitFor({ state: "detached" });
      await page.getByRole("button", { name: "Язык", exact: true }).click();
      await page.getByRole("menuitem", { name: "English" }).click();
      await page.locator('[role="menu"]').waitFor({ state: "detached" });
      await language.focus();
      await page.keyboard.press("Enter");
      await page.getByRole("menu").waitFor();
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        () => document.activeElement?.getAttribute("aria-label") === "Language",
      );
      await page.getByRole("button", { name: /Open notifications/ }).click();
      await page.getByRole("menuitem", { name: /Your class update/ }).waitFor();
      assert.match(
        await page.getByRole("menu", { name: /Open notifications/ }).getAttribute("class"),
        /lg-menu-card/,
      );
      await page.getByRole("menu", { name: /Open notifications/ }).evaluate(async (element) => {
        await Promise.all(
          element.getAnimations().map((animation) => animation.finished.catch(() => {})),
        );
      });
      await page.screenshot({ path: `${output}/${engine}-notifications-${width}.png` });
      await page
        .getByRole("menuitem", { name: "Mark all notifications as read", exact: true })
        .click();
      await page.getByRole("button", { name: "Open notifications", exact: true }).waitFor();
      await page.getByRole("menu").waitFor({ state: "detached" });
      assert.ok(fixture.calls.some((call) => call.path === "/rest/v1/rpc/mark_notifications_read"));
      await page.getByRole("button", { name: "Your account", exact: true }).click();
      await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
      await page.getByRole("dialog").waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByRole("menu").waitFor({ state: "detached" });
      if (width < 1024) {
        const preloadedLogo = page.locator('img[aria-hidden="true"][sizes="96px"]');
        await preloadedLogo.waitFor();
        assert.ok(
          await preloadedLogo.evaluate((image) => image.complete && image.naturalWidth > 0),
        );
        const preloadedSource = await preloadedLogo.evaluate((image) => image.currentSrc);
        await page.getByRole("button", { name: "Portal navigation", exact: true }).click();
        const menu = page.getByRole("menu");
        assert.equal(
          await menu.locator("img").evaluate((image) => image.currentSrc),
          preloadedSource,
        );
        const selected = menu.locator('[aria-current="page"]');
        assert.equal(await selected.textContent(), "Overview");
        assert.notEqual(
          await selected.evaluate(
            (item) => getComputedStyle(item.closest('[role="menuitem"]')).backgroundColor,
          ),
          "rgba(0, 0, 0, 0)",
        );
        assert.equal(
          await menu
            .locator('[role="menuitem"]')
            .first()
            .evaluate((item) => item.nextElementSibling?.getAttribute("role")),
          "menuitem",
        );
        assert.equal(await page.locator('[role="menu"].lg-menu-card').count(), 1);
        await page
          .getByRole("menu")
          .getByRole("menuitem", { name: "Attendance", exact: true })
          .click();
      } else {
        await page
          .getByRole("navigation", { name: "Portal navigation" })
          .getByRole("button", { name: "Attendance", exact: true })
          .click();
      }
      await page.getByRole("button", { name: "Subscribe to calendar", exact: true }).click();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Enable calendar subscription", exact: true })
        .click();
      await page.getByRole("link", { name: "Subscribe in Apple Calendar", exact: true }).waitFor();
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await page.locator(".portal-overview-back").click();
      await page.waitForURL(
        (url) => !url.searchParams.has("view") || url.searchParams.get("view") === "overview",
      );
      await page.goto(`${origin}/portal?view=performance`);
      const pickByLabel = async (select, pattern) => {
        const value = await select.evaluate(
          (node, source) =>
            [...node.options].find((option) => new RegExp(source).test(option.textContent))?.value,
          pattern.source,
        );
        assert.ok(value, `expected an option matching ${pattern}`);
        await select.selectOption(value);
      };
      const performance = page.getByLabel("Performance class", { exact: true });
      assert.equal(await performance.evaluate((node) => node.tagName), "SELECT");
      assert.equal(await performance.evaluate((node) => Boolean(node.closest(".lg-select"))), true);
      await pickByLabel(performance, /English B2 · Autumn/);
      assert.match(
        await performance.evaluate((node) => node.selectedOptions[0].textContent),
        /English B2/,
      );
      assert.ok(new URL(page.url()).searchParams.has("cohort"));
      await pickByLabel(performance, /English B1/);
      assert.match(
        await performance.evaluate((node) => node.selectedOptions[0].textContent),
        /English B1/,
      );
      await page.screenshot({
        path: `${output}/${engine}-performance-${width}.png`,
        fullPage: true,
      });
      await page.goto(`${origin}/portal?view=billing`);
      const billing = page.getByLabel("Class", { exact: true });
      await pickByLabel(billing, /English B1 · Second cohort/);
      assert.match(
        await billing.evaluate((node) => node.selectedOptions[0].textContent),
        /English B1/,
      );
      await page.goto(`${origin}/portal?view=notifications`);
      await page
        .getByRole("button", { name: "Mark all notifications as read", exact: true })
        .waitFor();
      assert.equal(
        await page
          .getByRole("button", { name: "Mark all notifications as read", exact: true })
          .isDisabled(),
        true,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        "No page overflow",
      );
      assert.deepEqual(errors, []);
      console.log(
        `${engine}: all nine student Glisse controls passed at ${width}px, including keyboard focus and class selection`,
      );
    } catch (error) {
      await page.screenshot({ path: `${output}/${engine}-failure-${width}.png`, fullPage: true });
      throw error;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
