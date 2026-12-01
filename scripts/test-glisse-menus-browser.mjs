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
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4173";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-glisse-menus";
mkdirSync(output, { recursive: true });

async function prepare(width, mode = "glass", notices = { mode: "normal" }) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    hasTouch: width === 320,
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
    if (new URL(req.url()).pathname === "/rest/v1/notifications" && req.method() === "GET") {
      if (notices.mode === "error")
        return route.fulfill({
          status: 500,
          headers: fixtureHeaders(),
          body: JSON.stringify({ message: "Synthetic inbox unavailable" }),
        });
      if (notices.mode === "empty") {
        response.body = [];
        response.count = 0;
      }
      if (notices.mode === "long") {
        response.body = Array.from({ length: 20 }, (_, index) => ({
          ...response.body[0],
          id: `notice-${index}`,
          title: `Your class update ${index + 1}`,
        }));
        response.count = 20;
      }
    }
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
  return { context, page, errors, fixture };
}

async function closed(page) {
  await page
    .locator('.aura-action-menu .lg-menu-card:not([data-phase="ahead"])')
    .waitFor({ state: "detached" });
}

async function triggerHandoff(menu) {
  const geometry = await menu.evaluate((card) => {
    const trigger = card.parentElement.querySelector(":scope > button");
    const glyph = card.querySelector(".lg-menu-glyph");
    // Inspect the spring's destination, independent of the current frame.
    const transform = glyph.style.transform;
    glyph.style.transform = "none";
    const resting = trigger.firstElementChild.getBoundingClientRect();
    const closing = glyph.firstElementChild.getBoundingClientRect();
    glyph.style.transform = transform;
    return {
      dx: closing.x - resting.x,
      dy: closing.y - resting.y,
      scale: getComputedStyle(trigger).scale,
      translate: getComputedStyle(trigger).translate,
      color: getComputedStyle(glyph).color,
      triggerColor: getComputedStyle(trigger).color,
    };
  });
  assert.ok(Math.abs(geometry.dx) < 0.6 && Math.abs(geometry.dy) < 0.6, JSON.stringify(geometry));
  assert.equal(geometry.scale, "1");
  assert.equal(geometry.translate, "none");
  assert.equal(geometry.color, geometry.triggerColor);
}

async function glassMaterial(menu) {
  const material = menu.locator(".lg-menu-surface.lg-glass");
  await material.waitFor();
  await menu.page().waitForTimeout(500);
  await triggerHandoff(menu);
  // Chromium must receive Glisse's real lens (when under VAST area) and real optical rim.
  if (engine === "chromium")
    await material.evaluate(
      (node) =>
        new Promise((resolve, reject) => {
          const deadline = performance.now() + 5000;
          const ready = () => {
            const area = node.offsetWidth * node.offsetHeight;
            const hasRim =
              node.hasAttribute("data-rim") && node.style.getPropertyValue("--lg-rim").length > 0;
            const hasLens =
              area > 80_000 || node.style.getPropertyValue("--lg-filter").includes("url(");
            if (hasRim && hasLens) resolve();
            else if (performance.now() > deadline)
              reject(new Error("Glisse native menu rim/lens did not initialize"));
            else requestAnimationFrame(ready);
          };
          ready();
        }),
    );
  const style = await material.evaluate((node) => {
    const computed = getComputedStyle(node);
    return {
      background: computed.backgroundColor,
      backgroundImage: computed.backgroundImage,
      backdrop: computed.backdropFilter,
      rim: node.hasAttribute("data-rim"),
    };
  });
  assert.equal(style.background, "rgba(252, 254, 255, 0.6)");
  assert.notEqual(style.backgroundImage, "none");
  assert.match(style.backdrop, /blur\(12px\)/);
  assert.equal(style.rim, true);
}
try {
  for (const width of [1440, 768, 390, 320]) {
    const { context, page, errors, fixture } = await prepare(width);
    page.setDefaultTimeout(12000);
    await page.goto(`${origin}/portal`, { waitUntil: "domcontentloaded" });
    await page.locator(".aura-menu-language .lg-menu > button").waitFor();
    await page.waitForTimeout(1800);
    const language = page.getByRole("button", { name: "Language", exact: true });
    await language.focus();
    await page.keyboard.press("ArrowDown");
    const menu = page.getByRole("menu", { name: "Language", exact: true });
    await menu.waitFor();
    assert.equal(await menu.locator(".lg-menu-surface").count(), 1);
    await glassMaterial(menu);
    if (width === 1440) {
      await page.screenshot({ path: `${output}/language-${width}.png` });
      await page.emulateMedia({ contrast: "more" });
      const accessible = await menu.locator(".lg-menu-surface.lg-glass").evaluate((node) => {
        const style = getComputedStyle(node);
        return { background: style.backgroundColor, backdrop: style.backdropFilter };
      });
      assert.equal(accessible.background, "rgb(242, 247, 251)");
      assert.equal(accessible.backdrop, "none");
      await page.emulateMedia({ contrast: "no-preference" });
    }
    await page.keyboard.press("End");
    await page.keyboard.press("Home");
    await page.keyboard.press("End");
    await page.keyboard.press("e");
    assert.match(await page.evaluate(() => document.activeElement?.textContent), /English/);
    await page.keyboard.press("Escape");
    await closed(page);
    assert.equal(await language.evaluate((node) => node === document.activeElement), true);
    await language.click();
    await page.waitForTimeout(500);
    await page.getByRole("menuitem", { name: "Русский", exact: true }).click();
    await closed(page);
    await page.getByRole("button", { name: "Язык", exact: true }).click();
    await page.waitForTimeout(500);
    await page.getByRole("menuitem", { name: "English", exact: true }).click();
    await closed(page);
    await language.click();
    await page.keyboard.press("Tab");
    await closed(page);
    assert.equal(
      await page.evaluate(() => Boolean(document.activeElement?.closest(".lg-menu-card"))),
      false,
    );
    await page.getByRole("button", { name: /Open notifications/ }).click();
    const notifications = page.getByRole("menu", { name: /Open notifications/ });
    await notifications.getByRole("menuitem", { name: /Your class update/ }).waitFor();
    await glassMaterial(notifications);
    await page.waitForTimeout(500);
    const rect = await notifications.boundingBox();
    assert.ok(rect.x >= 11 && rect.x + rect.width <= width - 11, JSON.stringify(rect));
    await page.screenshot({ path: `${output}/notifications-${width}.png` });
    const markRead = notifications.getByRole("menuitem", {
      name: "Mark all notifications as read",
      exact: true,
    });
    if (width === 320) await markRead.tap();
    else await markRead.click();
    await closed(page);
    assert.ok(fixture.calls.some((call) => call.path === "/rest/v1/rpc/mark_notifications_read"));
    await page.getByRole("button", { name: "Your account", exact: true }).click();
    await glassMaterial(page.getByRole("menu", { name: "Your account", exact: true }));
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await closed(page);
    if (width < 1024) {
      await page.getByRole("button", { name: "Portal navigation", exact: true }).click();
      const navigation = page.getByRole("menu", { name: "Portal navigation" });
      await glassMaterial(navigation);
      await navigation.getByRole("menuitem", { name: "Attendance", exact: true }).click();
      await page.waitForURL(/view=attendance/);
      await closed(page);
    }
    await language.click();
    await page.evaluate(() => window.dispatchEvent(new Event("scroll")));
    await closed(page);
    await language.click();
    await page.getByRole("heading").first().click();
    await closed(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await language.click();
    await page.keyboard.press("Escape");
    await closed(page);
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${width}px: Glisse menus, language, keyboard, notification read, account settings, mobile navigation, reduced motion`,
    );
    await context.close();
  }
  for (const width of [1440, 320]) {
    const { context, page, errors } = await prepare(width, "classic");
    await page.goto(`${origin}/portal`, { waitUntil: "domcontentloaded" });
    await page.locator(".student-classic-workspace").waitFor();
    await page.waitForTimeout(1800);
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("menuitem", { name: "Русский", exact: true }).waitFor();
    assert.equal(await page.locator(".aura-menu-engine").count(), 0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Your account", exact: true }).click();
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
    await page.getByRole("dialog").waitFor();
    assert.deepEqual(errors, []);
    console.log(`PASS classic ${width}px: existing menus and settings`);
    await context.close();
  }
  for (const state of ["long", "error"]) {
    const notices = { mode: state };
    const { context, page, errors } = await prepare(320, "glass", notices);
    await page.setViewportSize({ width: 320, height: 420 });
    await page.goto(`${origin}/portal`, { waitUntil: "domcontentloaded" });
    await page.locator(".aura-menu-notifications .lg-menu > button").waitFor();
    await page.waitForTimeout(1800);
    await page.getByRole("button", { name: /Open notifications/ }).tap();
    const menu = page.getByRole("menu", { name: /Open notifications/ });
    if (state === "long") {
      await menu.getByRole("menuitem", { name: /Your class update 20/ }).waitFor();
      await page.waitForFunction(() => {
        const content = document.querySelector(".lg-menu-content");
        return content && getComputedStyle(content).filter === "none";
      });
      const touch = await context.newCDPSession(page);
      const area = await menu.boundingBox();
      await touch.send("Input.synthesizeScrollGesture", {
        x: Math.round(area.x + area.width / 2),
        y: Math.round(area.y + area.height / 2),
        yDistance: -220,
        gestureSourceType: "touch",
      });
      await page.waitForFunction(() => document.querySelector(".lg-menu-content")?.scrollTop > 0);
      await touch.detach();
      await page.keyboard.press("End");
      assert.ok(await menu.locator(".lg-menu-content").evaluate((node) => node.scrollTop > 0));
      assert.equal(await menu.getAttribute("data-phase"), "open");
      const rect = await menu.boundingBox();
      assert.ok(rect.y + rect.height <= 409);
      await page.screenshot({ path: `${output}/long-notifications-320.png` });
    } else {
      await menu.getByRole("alert").waitFor();
      notices.mode = "empty";
      await menu.getByRole("menuitem", { name: "Try again", exact: true }).tap();
      await closed(page);
      await page.getByRole("button", { name: /Open notifications/ }).tap();
      await page.getByRole("menuitem", { name: "No notifications yet.", exact: true }).waitFor();
      assert.equal(await page.getByRole("menuitem", { name: "Try again", exact: true }).count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log(`PASS ${state}: notification content, short-screen scrolling or retry`);
    await context.close();
  }
} finally {
  await browser.close();
}
