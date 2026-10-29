// Exercise layout and motion in the real app with intercepted synthetic data.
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
const browser =
  engine === "webkit"
    ? await webkit.launch()
    : await chromium.launch({
        channel: "chrome",
        ignoreDefaultArgs: ["--hide-scrollbars"],
        args: ["--disable-features=OverlayScrollbar"],
      });
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4180";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-glass-polish";
mkdirSync(output, { recursive: true });

async function prepare(width, mode = "glass") {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    // Keep synthetic request routing independent of the browser worker cache.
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
    ({ key, session, mode, studentId, origin }) => {
      if (location.origin !== origin) return;
      localStorage.setItem(key, JSON.stringify(session));
      localStorage.setItem("aura-portal-appearance", mode);
      localStorage.setItem("gou-locale", "en");
      localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
    },
    { key: storageKey, session, mode, studentId, origin: new URL(origin).origin },
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, errors };
}

try {
  for (const width of [1440, 768, 390, 320]) {
    const { context, page, errors } = await prepare(width);
    try {
      await page.goto(`${origin}/portal`);
      await page
        .locator(".student-glass-workspace .student-location-material.lg-glass")
        .waitFor({ state: "attached" });
      if (width < 1024) {
        assert.equal(await page.locator(".student-location-overview").isVisible(), false);
        assert.equal(
          await page
            .getByRole("button", { name: "Portal navigation", exact: true })
            .locator(".aura-button-face")
            .count(),
          1,
        );
      }
      await page.waitForFunction(
        () => !document.querySelector('.widget-boundary[data-ready="true"] > .widget-cover'),
      );
      assert.equal(
        await page.locator(".portal-toolbar").count(),
        0,
        "Glass chrome has no full-width toolbar",
      );
      assert.equal(
        await page
          .locator(".portal-page-heading")
          .first()
          .evaluate((node) => getComputedStyle(node).backgroundColor),
        "rgba(0, 0, 0, 0)",
      );
      await page.screenshot({ path: `${output}/${engine}-overview-${width}.png`, fullPage: true });

      // A sustained press must animate the face without moving Popper's anchor.
      const trigger = page.getByRole("button", { name: "Language", exact: true });
      await trigger.evaluate((node) => {
        window.__anchorSamples = [];
        window.__samplingAnchor = true;
        const sample = () => {
          const rect = node.getBoundingClientRect();
          const popup = document.querySelector("[data-radix-popper-content-wrapper]");
          window.__anchorSamples.push({
            x: rect.x,
            y: rect.y,
            width: rect.width,
            scale: node.querySelector(".aura-button-visual")?.style.scale,
            popupX: popup?.getBoundingClientRect().x,
          });
          if (window.__samplingAnchor) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      const rect = await trigger.boundingBox();
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
      await page.mouse.down();
      await page.getByRole("menu").waitFor();
      await page.waitForTimeout(260);
      await page.mouse.move(rect.x + rect.width / 2 + 3, rect.y + rect.height / 2 + 2);
      await page.waitForTimeout(100);
      await page.mouse.up();
      await page.waitForTimeout(180);
      const samples = await page.evaluate(() => {
        window.__samplingAnchor = false;
        return window.__anchorSamples;
      });
      for (const key of ["x", "y", "width"])
        assert.ok(
          Math.max(...samples.map((row) => row[key])) -
            Math.min(...samples.map((row) => row[key])) <
            0.2,
          `Stable ${key} at ${width}px`,
        );
      assert.ok(
        new Set(samples.map((row) => row.scale).filter(Boolean)).size > 2,
        "The face still jiggles",
      );
      const positioned = samples
        .slice(8)
        .map((row) => row.popupX)
        .filter((value) => typeof value === "number" && value >= 0);
      assert.ok(
        positioned.length > 2 && Math.max(...positioned) - Math.min(...positioned) < 0.5,
        "Popup avoids subpixel anchor chasing",
      );
      await page.keyboard.press("Escape");
      await page.getByRole("menu").waitFor({ state: "detached" });

      // Interrupt a widget opening while its floating window is still moving.
      const widget = page.locator('[data-widget-open^="performance"]').first();
      await widget.scrollIntoViewIfNeeded();
      await widget.click();
      await page.waitForURL(/view=performance/);
      const back = page.getByRole("button", { name: "Back to overview", exact: true });
      assert.equal(await back.evaluate((node) => node.closest(".portal-app-frame") === null), true);
      assert.equal(
        await back.evaluate((node) => {
          const box = node.getBoundingClientRect();
          return node.contains(
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2),
          );
        }),
        true,
        "Back is clickable during opening",
      );
      await back.click();
      await page.waitForURL((url) => url.searchParams.get("view") === "overview");
      await page.waitForFunction(() => !document.querySelector(".portal-app-snapshots"));

      for (const [view, label] of [
        ["performance", "Performance class"],
        ["billing", "Class"],
      ]) {
        await page.goto(`${origin}/portal?view=${view}`);
        if (width === 1440)
          await page.addStyleTag({
            content:
              "html { overflow-y: scroll; scrollbar-gutter: stable; } ::-webkit-scrollbar { width: 16px; }",
          });
        const select = page.getByRole("combobox", { name: label, exact: true });
        await select.waitFor();
        assert.equal(
          await page
            .locator(".student-location-current")
            .evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
          true,
          "The current screen name stays readable on narrow phones",
        );
        await page.waitForFunction(
          () => !document.querySelector('.widget-boundary[data-ready="true"] > .widget-cover'),
        );
        assert.equal(
          await select.evaluate(
            (node) =>
              Boolean(node.closest(".student-page-heading")) && !node.closest(".portal-card"),
          ),
          true,
          "Class control belongs to the heading",
        );
        const layout = await page.evaluate(() => ({
          body: document.body.getBoundingClientRect().width,
          main: document.querySelector("#portal-content").getBoundingClientRect().x,
          viewport: document.documentElement.clientWidth,
        }));
        await select.click();
        await page.getByRole("listbox").waitFor();
        const openLayout = await page.evaluate(() => ({
          body: document.body.getBoundingClientRect().width,
          main: document.querySelector("#portal-content").getBoundingClientRect().x,
          viewport: document.documentElement.clientWidth,
        }));
        assert.deepEqual(
          openLayout,
          layout,
          "Opening the select must not add a scrollbar gap or move the page",
        );
        await page.screenshot({ path: `${output}/${engine}-${view}-${width}.png` });
        await page.getByRole("option", { name: /English B1 · Second cohort/ }).click();
        await page.getByRole("listbox").waitFor({ state: "detached" });
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          true,
        );
      }
      assert.deepEqual(errors, []);
      console.log(
        `${engine} ${width}px: transparent headings, floating chrome, immediate back, stable bouncing anchor, no scrollbar shift, inline class controls`,
      );
    } catch (error) {
      console.error("Browser errors:", errors);
      await page
        .screenshot({ path: `${output}/${engine}-failure-${width}.png`, fullPage: true })
        .catch(() => {});
      throw error;
    } finally {
      await context.close();
    }
  }

  for (const width of [1440, 320]) {
    const { context, page, errors } = await prepare(width, "classic");
    const requests = [];
    page.on("request", (request) => requests.push(request.url()));
    try {
      await page.goto(`${origin}/portal?view=performance`);
      await page.locator(".student-classic-workspace .portal-toolbar").waitFor();
      await page
        .getByRole("combobox", { name: "Performance class" })
        .selectOption({ label: "English B2 · Autumn · Current" });
      assert.equal(await page.locator(".lg-glass").count(), 0, "Classic has no glass surfaces");
      assert.equal(
        requests.some((url) => /portal-glass-material/.test(url)),
        false,
        "Classic does not request the glass module",
      );
      await page.getByRole("button", { name: "Language", exact: true }).click();
      assert.equal(
        await page.getByRole("menu").evaluate((node) => node.classList.contains("lg-glass")),
        false,
      );
      await page.keyboard.press("Escape");
      await page.screenshot({ path: `${output}/${engine}-classic-${width}.png`, fullPage: true });
      assert.deepEqual(errors, []);
      console.log(
        `${engine} ${width}px: original toolbar, native selection and plain menus retained; glass module not requested`,
      );
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
