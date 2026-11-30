// Real overview widgets with an intercepted synthetic student, never a live backend.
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
const { chromium, webkit } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const engine = process.env.AURA_TEST_BROWSER || "chromium";
const browser = await (engine === "webkit"
  ? webkit.launch()
  : chromium.launch({ channel: "chrome" }));
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4180";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-overview-glass";
mkdirSync(output, { recursive: true });
const cards = ".student-overview-grid > .portal-overview-widget";
const settled = (page) =>
  page.waitForFunction(() => !document.querySelector(".portal-app-snapshots"));

async function prepare(width, { appearance = "glass", locale = "en" } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    serviceWorkers: "block",
  });
  await context.routeWebSocket("**", (socket) => socket.close());
  const fixture = createFixture();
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
    ({ appearance, locale, session, storageKey, studentId, origin }) => {
      if (location.origin !== origin) return;
      localStorage.setItem(storageKey, JSON.stringify(session));
      localStorage.setItem("aura-portal-appearance", appearance);
      if (!localStorage.getItem("gou-locale")) localStorage.setItem("gou-locale", locale);
      localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
    },
    { appearance, locale, session, storageKey, studentId, origin: new URL(origin).origin },
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/portal`);
  await page.locator('[data-widget-open="homework"]').waitFor();
  await page.waitForFunction(
    () => !document.querySelector('.widget-boundary[data-ready="true"] > .widget-cover'),
  );
  return { context, page, errors };
}

try {
  for (const width of [1440, 768, 390, 320]) {
    const { context, page, errors } = await prepare(width);
    try {
      await page.waitForFunction(
        (cards) => document.querySelectorAll(`${cards} .overview-widget-material`).length === 6,
        cards,
      );
      assert.equal(await page.locator(`${cards} .overview-widget-material.lg-glass`).count(), 0);
      const surfaces = await page.locator(cards).evaluateAll((nodes) =>
        nodes.map((node) => {
          const material = node.querySelector(".overview-widget-material");
          const surface = getComputedStyle(material);
          const rect = node.getBoundingClientRect();
          const face = material.getBoundingClientRect();
          return {
            background: getComputedStyle(node).backgroundColor,
            blur: surface.backdropFilter || surface.webkitBackdropFilter,
            radius: surface.borderRadius,
            decorative: material.getAttribute("aria-hidden"),
            hitTest: surface.pointerEvents,
            fits:
              Math.abs(rect.width - face.width - 2) < 1 &&
              Math.abs(rect.height - face.height - 2) < 1,
            inViewport: rect.left >= 0 && rect.right <= innerWidth,
          };
        }),
      );
      assert.equal(surfaces.length, 6);
      for (const surface of surfaces) {
        assert.equal(surface.background, "rgba(0, 0, 0, 0)");
        assert.match(surface.blur, /blur\((?:6|8)px\)/);
        assert.ok(!surface.blur.includes("url("), `expected lightweight blur, got ${surface.blur}`);
        assert.equal(surface.radius, "28px");
        assert.equal(surface.decorative, "true");
        assert.equal(surface.hitTest, "none");
        assert.ok(surface.fits && surface.inViewport);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      // Keyboard focus stays on the native launcher, outside the decorative layer.
      const homework = page.locator('[data-widget-open="homework"]');
      await homework.focus();
      assert.ok(await homework.evaluate((node) => node === document.activeElement));
      assert.equal(
        await homework.evaluate(
          (node) => getComputedStyle(node.closest(".portal-overview-widget")).outlineStyle,
        ),
        "solid",
      );
      await homework.press("Enter");
      await page.waitForURL(/view=assignments/);
      await settled(page);
      assert.equal(await page.locator("#portal-content .overview-widget-material").count(), 0);
      await page.locator(".student-location-back:not([data-pressed])").click();
      await settled(page);

      for (const [selector, view] of [
        ['[data-widget-open="Up next"]', "attendance"],
        ['[data-widget-open="Attendance"]', "attendance"],
        ['[data-widget-open^="performance:"]', "performance"],
        ['[data-widget-open="Announcements"]', "announcements"],
        ['[data-widget-open="Billing"]', "billing"],
      ]) {
        await page.locator(selector).first().click();
        await page.waitForURL(new RegExp(`view=${view}`));
        await settled(page);
        await page.locator(".student-location-back:not([data-pressed])").click();
        await settled(page);
      }
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({ path: `${output}/${engine}-${width}.png`, fullPage: true });

      await page.emulateMedia({ contrast: "more", reducedMotion: "reduce" });
      await page.waitForFunction(() => matchMedia("(prefers-contrast: more)").matches);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      assert.ok(
        await page.locator(cards).evaluateAll((nodes) =>
          nodes.every((node) => {
            const material = node.querySelector(".overview-widget-material");
            return (
              getComputedStyle(material).display === "none" &&
              ["rgb(255, 255, 255)", "rgb(23, 60, 90)"].includes(
                getComputedStyle(node).backgroundColor,
              )
            );
          }),
        ),
        JSON.stringify(
          await page.locator(cards).evaluateAll((nodes) =>
            nodes.map((node) => ({
              background: getComputedStyle(node).backgroundColor,
              material: getComputedStyle(node.querySelector(".overview-widget-material")).display,
              contrast: matchMedia("(prefers-contrast: more)").matches,
            })),
          ),
        ),
      );
      if (engine === "chromium") {
        const cdp = await context.newCDPSession(page);
        await cdp.send("Emulation.setEmulatedMedia", {
          features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
        });
        assert.ok(
          await page
            .locator(`${cards} .overview-widget-material`)
            .evaluateAll((nodes) =>
              nodes.every((node) => getComputedStyle(node).display === "none"),
            ),
        );
      }
      assert.deepEqual(errors, []);
      console.log(
        `${engine} ${width}px: six glass widgets, all launch/return flows, keyboard focus, solid accessibility fallback`,
      );
    } finally {
      await context.close();
    }
  }
  for (const options of [
    { appearance: "classic", locale: "en" },
    { appearance: "glass", locale: "ru" },
    { appearance: "glass", locale: "zh" },
  ]) {
    const { context, page, errors } = await prepare(320, options);
    try {
      if (options.appearance === "classic") {
        assert.equal(await page.locator(".overview-widget-material, .lg-glass").count(), 0);
        assert.ok(
          await page
            .locator(cards)
            .evaluateAll((nodes) =>
              nodes.every((node) => getComputedStyle(node).backgroundColor !== "rgba(0, 0, 0, 0)"),
            ),
        );
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      await page.screenshot({
        path: `${output}/${engine}-${options.appearance}-${options.locale}-320.png`,
        fullPage: true,
      });
      console.log(
        `${engine} 320px ${options.appearance}/${options.locale}: intact overview, no overflow`,
      );
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
