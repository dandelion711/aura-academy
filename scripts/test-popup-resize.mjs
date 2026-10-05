// Uses the preview portal; no live account or writes are needed.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  for (const { width, height } of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(`${process.env.AURA_TEST_URL || "http://127.0.0.1:8080"}/login`);
    await page.locator("summary").click();
    await page.getByRole("button", { name: "Admin", exact: true }).click();
    await page.getByRole("button", { name: "Your account", exact: true }).click();
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await page.waitForTimeout(300);
    const original = await dialog.elementHandle();
    const start = (await dialog.boundingBox()).height;
    // Capture animation frames in-page so automation latency cannot hide a snap.
    await page.evaluate(() => {
      window.popupHeights = [];
      const sample = () => {
        window.popupHeights.push(
          document.querySelector(".ui-modal").getBoundingClientRect().height,
        );
        if (window.popupHeights.length < 30) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await dialog.getByRole("button", { name: /^App settings/ }).click();
    await page.waitForTimeout(550);
    const end = (await dialog.boundingBox()).height;
    const frames = await page.evaluate(() => window.popupHeights);
    assert.ok(end > start + 10, "App settings should grow the window");
    assert.ok(
      frames.some((h) => h > start + 3 && h < end - 3),
      "Resize must include intermediate heights",
    );
    await dialog.getByRole("button", { name: "Settings", exact: true }).click();
    // Interrupt the shrink with another view: it must stay in the same window.
    await dialog.getByRole("button", { name: /^Account settings/ }).click();
    assert.ok(
      await original.evaluate((el) => el === document.querySelector(".ui-modal")),
      "Account settings must reuse the dialog",
    );
    assert.equal(await page.getByRole("dialog").count(), 1);
    await dialog.getByRole("button", { name: /^Change password/ }).click();
    await page.waitForTimeout(350);
    assert.equal(await dialog.getAttribute("data-resizing"), null);
    const bounds = await dialog.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height + 1);
    if (height < 500) {
      const scroll = await dialog.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
        return { top: el.scrollTop, overflow: el.scrollHeight - el.clientHeight };
      });
      assert.ok(
        scroll.overflow > 0 && scroll.top > 0,
        "Long forms remain scrollable after resizing",
      );
    }
    await dialog.getByRole("button", { name: "Account settings", exact: true }).click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await dialog.getByRole("button", { name: /^Change email/ }).click();
    await page.waitForTimeout(30);
    assert.equal(await dialog.getAttribute("data-resizing"), null);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.close();
  }
  console.log(
    "Popup resize passed: intermediate frames, interrupted transitions, one settings window, mobile bounds, reduced motion and Escape.",
  );
} finally {
  await browser.close();
}
