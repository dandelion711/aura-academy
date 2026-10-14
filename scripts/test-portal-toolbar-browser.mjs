// Preview data only: reproduce the sticky-toolbar regression without a live account.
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
  for (const viewport of [
    { width: 1440, height: 600 },
    { width: 390, height: 644 },
    { width: 844, height: 390 },
  ]) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${process.env.AURA_TEST_URL || "http://127.0.0.1:8080"}/login`);
    await page.locator("summary").click();
    await page.getByRole("button", { name: "Student", exact: true }).click();
    const toolbar = page.locator(".portal-toolbar");
    await toolbar.waitFor();
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, 300);
    });
    const scrollY = await page.evaluate(() => window.scrollY);
    assert.ok(scrollY > 50, "The regression requires a scrolled page");
    const initialBounds = await toolbar.boundingBox();
    const assertStable = async (label, expectedScrollY = scrollY) => {
      const bounds = await toolbar.boundingBox();
      assert.ok(Math.abs(bounds.y) < 1, `${label}: toolbar stays at the viewport top`);
      assert.ok(Math.abs(bounds.x - initialBounds.x) < 1, `${label}: no horizontal shift`);
      assert.ok(Math.abs(bounds.width - initialBounds.width) < 1, `${label}: no width shift`);
      assert.equal(
        await page.evaluate(() => window.scrollY),
        expectedScrollY,
        `${label}: scroll preserved`,
      );
    };
    const account = page.getByRole("button", { name: "Your account", exact: true });
    await account.click();
    await page.getByRole("menu").waitFor();
    await assertStable("Profile menu open");
    // Non-modal menus dismiss on page scroll; settings dialogs still lock it.
    await page.mouse.move(viewport.width / 2, viewport.height - 20);
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(100);
    await page.getByRole("menu").waitFor({ state: "hidden" });
    const afterMenuScroll = await page.evaluate(() => window.scrollY);
    assert.ok(afterMenuScroll < scrollY, "The non-modal menu allows page scrolling");
    await assertStable("Profile menu dismissed on scroll", afterMenuScroll);
    await page.evaluate((value) => window.scrollTo(0, value), scrollY);
    await assertStable("Scroll restored after menu dismissal");

    await account.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("menu").waitFor();
    await assertStable("Keyboard profile menu open");
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    await assertStable("Settings dialog open");
    await page.mouse.move(viewport.width - 10, viewport.height - 20);
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(100);
    await assertStable("Settings dialog scroll lock");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.waitForFunction(() => !document.body.hasAttribute("data-scroll-locked"));
    await assertStable("Settings dialog closed");
    await page.mouse.wheel(0, -100);
    await page.waitForFunction((previous) => window.scrollY < previous, scrollY);
    await page.close();
  }
  console.log(
    "Portal toolbar passed: scrolled desktop/mobile, pointer/keyboard profile menu, settings, scroll locking and restoration.",
  );
} finally {
  await browser.close();
}
