import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4173";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-location-capsule";
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1440, 768, 390, 320]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      serviceWorkers: "block",
    });
    await context.addInitScript((origin) => {
      if (location.origin !== origin) return;
      localStorage.setItem("aura-preview-session", "student");
      localStorage.setItem("gou-locale", "en");
    }, new URL(origin).origin);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/portal?view=performance`, { waitUntil: "domcontentloaded" });
    await page.locator(".student-location-material.lg-glass").waitFor();
    await page.waitForTimeout(2000);
    for (const selector of [".student-location-control svg", ".student-location-current"]) {
      const box = await page.locator(selector).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 4);
      await page.waitForTimeout(180);
      const stretch = await page.locator(".student-location-capsule").evaluate((root) => ({
        scale: getComputedStyle(root).scale,
        buttons: root.querySelectorAll(".student-location-control:not([inert])").length,
        childScale: getComputedStyle(root.querySelector(".student-location-control")).scale,
      }));
      assert.equal(stretch.buttons, 1);
      assert.notEqual(stretch.scale, "1", "The whole island follows presses on arrow and label");
      assert.equal(stretch.childScale, "1", "No separate stretch on the inner button");
      await page.mouse.move(0, 700);
      await page.mouse.up();
      await page.waitForTimeout(750);
    }
    const result = await page.locator(".student-location-capsule").evaluate(async (root) => {
      const label = root.querySelector(".student-location-current");
      const face = root.querySelector(".student-location-face");
      const wait = () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const settle = async () => {
        const deadline = performance.now() + 2000;
        while (root.dataset.resizing && performance.now() < deadline) await wait();
        if (root.dataset.resizing) throw new Error("Glass spring did not settle");
      };
      const measure = () => ({
        width: root.getBoundingClientRect().width,
        textFits: label.scrollWidth <= label.clientWidth + 1,
        textTransform: getComputedStyle(label).transform,
      });
      const original = label.textContent;
      const initial = measure();
      label.textContent = "A longer learning progress overview";
      await wait();
      const expanded = measure();
      const animating = root.dataset.resizing === "true";
      const faceTransform = getComputedStyle(face).transform;
      const visibleBefore = face.getBoundingClientRect().width;
      label.textContent = "Billing";
      await wait();
      const visibleAfter = face.getBoundingClientRect().width;
      await settle();
      const contracted = measure();
      label.textContent = "通知";
      await wait();
      await settle();
      const chinese = measure();
      label.textContent = original;
      await wait();
      await settle();
      return {
        initial,
        expanded,
        contracted,
        chinese,
        animating,
        faceTransform,
        visibleBefore,
        visibleAfter,
      };
    });
    assert.ok(result.initial.textFits, `Original label fits at ${width}px`);
    assert.ok(
      result.expanded.width > result.contracted.width + 20,
      `Fits changing text at ${width}px`,
    );
    assert.ok(result.animating, `Glass resizes at ${width}px`);
    assert.equal(result.expanded.textTransform, "none");
    assert.equal(result.faceTransform, "none", "Menu-style sizing preserves rounded glass edges");
    assert.ok(result.contracted.textFits && result.chinese.textFits);
    assert.ok(
      Math.abs(result.visibleBefore - result.visibleAfter) < 100,
      "Interrupted resize stays continuous",
    );
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: `${output}/capsule-${width}.png` });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(50);
    assert.equal(
      await page.locator(".student-location-capsule").evaluate(async (root) => {
        root.querySelector(".student-location-current").textContent = "Reduced motion resize";
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const face = root.querySelector(".student-location-face");
        return !root.dataset.resizing && Math.abs(face.offsetWidth - root.offsetWidth) <= 1;
      }),
      true,
    );
    await page.locator(".student-location-control").focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(
      (url) => !url.searchParams.has("view") || url.searchParams.get("view") === "overview",
    );
    assert.equal(await page.locator(".portal-overview-back").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${width}px: content sizing, glass resize, interruption, reduced motion, keyboard return`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
