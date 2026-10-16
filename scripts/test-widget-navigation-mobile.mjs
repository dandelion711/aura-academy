// Preview accounts only. Desktop WebKit cannot reproduce Safari's browser bars, so
// inject their resize/scroll side effects while exercising the real widget navigation.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const browser =
  process.env.AURA_TEST_BROWSER === "chromium"
    ? await chromium.launch({
        executablePath:
          process.env.AURA_CHROME_PATH ||
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        headless: true,
      })
    : await webkit.launch({ headless: true });
const url = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const windowSelector = '.portal-app-frame[data-widget-transition="open"]';
const settled = (page) =>
  page.waitForFunction(() => !document.querySelector(".portal-app-snapshots"));

try {
  for (const standalone of [false, true]) {
    const context = await browser.newContext({
      ...devices["iPhone 13"],
      viewport: { width: 390, height: 844 },
    });
    await context.addInitScript((installed) => {
      localStorage.setItem("aura-preview-session", "student");
      if (installed)
        Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    }, standalone);
    const page = await context.newPage();
    await page.goto(`${url}/portal`);
    await page.locator('#portal-content [data-widget-open="homework"]').waitFor();
    await page.waitForTimeout(500);

    for (const key of ["homework", "Announcements"]) {
      const widget = page.locator(`#portal-content [data-widget-open="${key}"]`).first();
      await widget.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      const sourceScroll = await page.evaluate(() => scrollY);
      if (key === "Announcements") assert.ok(sourceScroll > 100, "Use a scrolled source widget");

      // Resize events can arrive before the first expanded frame, including when
      // Safari reports the same viewport dimensions after a scroll reset.
      await page.evaluate(() => {
        window.__widgetResizeSurvived = undefined;
        const observer = new MutationObserver(() => {
          const frame = document.querySelector('.portal-app-frame[data-widget-transition="open"]');
          if (!frame) return;
          observer.disconnect();
          const transform = frame.style.transform;
          window.dispatchEvent(new Event("resize"));
          window.__widgetResizeSurvived =
            frame.dataset.widgetTransition === "open" && frame.style.transform === transform;
        });
        observer.observe(document.querySelector(".portal-app-frame"), { attributes: true });
      });
      await widget.tap();
      await page.waitForFunction(() => window.__widgetResizeSurvived !== undefined);
      assert.equal(
        await page.evaluate(() => window.__widgetResizeSurvived),
        true,
        `${key}: a browser resize must not skip the opening animation (standalone=${standalone})`,
      );

      // Changing only height models the address bar expanding after scrollTo(0).
      await page.setViewportSize({ width: 390, height: 924 });
      await page.waitForFunction(() => {
        const frame = document.querySelector('[data-widget-transition="open"]');
        const toolbar = document.querySelector(".portal-toolbar");
        return (
          frame &&
          Math.abs(
            parseFloat(frame.style.height) - (innerHeight - toolbar.getBoundingClientRect().bottom),
          ) < 1
        );
      });
      assert.equal(
        await page.locator(windowSelector).count(),
        1,
        "Height changes keep the spring alive",
      );

      // A short destination can clamp the source page's scroll asynchronously.
      // Produce real scroll events without a wheel/touch/key scrolling gesture.
      await page.evaluate(async () => {
        const spacer = document.createElement("div");
        spacer.style.height = "200vh";
        document.body.append(spacer);
        window.scrollTo({ top: 32, behavior: "instant" });
        await new Promise((resolve) => requestAnimationFrame(resolve));
        spacer.remove();
        window.scrollTo({ top: 0, behavior: "instant" });
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });
      assert.equal(
        await page.locator(windowSelector).count(),
        1,
        "Layout scrolls keep the spring alive",
      );
      await settled(page);
      assert.ok(await page.evaluate(() => scrollY < 2), "The destination opens at the top");
      assert.equal(
        await page.locator(".portal-app-footprint, .portal-app-contact-shadow").count(),
        0,
        "The completed spring releases temporary layers",
      );
      await page.locator("#portal-content > button").tap();
      await settled(page);
      assert.ok(
        await page.evaluate(
          (scroll) =>
            Math.abs(
              scrollY - Math.min(scroll, document.documentElement.scrollHeight - innerHeight),
            ) < 1,
          sourceScroll,
        ),
        "Returning restores the source scroll within the resized viewport's scroll range",
      );
      await page.setViewportSize({ width: 390, height: 844 });
    }

    const openHomework = async () => {
      await page.locator('#portal-content [data-widget-open="homework"]').tap();
      await page.locator(windowSelector).waitFor();
    };
    const back = async () => {
      await page.locator("#portal-content > button").tap();
      await settled(page);
    };
    await openHomework();
    await page.evaluate(() => window.dispatchEvent(new Event("touchmove")));
    await settled(page);
    await back();
    await openHomework();
    await page.setViewportSize({ width: 844, height: 390 });
    await settled(page);
    assert.equal(
      await page.locator(".portal-app-footprint").count(),
      0,
      "Rotation releases fixed geometry",
    );
    await back();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openHomework();
    await settled(page);
    assert.equal(
      await page.locator("#portal-content").evaluate((node) => node.style.transform),
      "",
      "Reduced motion releases spatial transforms",
    );
    console.log(`Mobile widget navigation passed (standalone=${standalone})`);
    await context.close();
  }
} finally {
  await browser.close();
}
