// Preview data only: no account credentials or backend writes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const url = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
let checks = 0;
const check = (value, message) => {
  assert.ok(value, message);
  checks++;
};
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addInitScript(() => localStorage.setItem("aura-preview-session", "student"));
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const visible = async (value) => {
  await page.waitForFunction(
    (value) => Boolean(document.querySelector('.surface-reveal[data-visible="true"]')) === value,
    value,
  );
};
const media = async (options) => {
  await page.emulateMedia(options);
  // Preference change events can arrive after the protocol command resolves.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
};
const hoveredLight = page.locator('.surface-reveal[data-hovered="true"]');
const position = () =>
  hoveredLight.locator(".surface-reveal-spot").evaluate((n) => {
    const matrix = new DOMMatrix(getComputedStyle(n).transform);
    return { x: matrix.m41, y: matrix.m42 };
  });
const move = async (card, x, y) => {
  const rect = await card.boundingBox();
  await page.mouse.move(rect.x + x - 1, rect.y + y);
  await page.mouse.move(rect.x + x, rect.y + y);
  await visible(true);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
};
try {
  await page.goto(`${url}/portal`);
  const card = page.locator(".portal-homework-widget");
  await card.waitFor();
  await page.waitForTimeout(700);
  const before = await card.boundingBox();
  const initialStyle = await card.getAttribute("style");
  await move(card, 45, 65);
  const first = await position();
  check(
    Math.abs(first.x - (45 - 181)) < 1 && Math.abs(first.y - (65 - 181)) < 1,
    "Interior light follows local pointer coordinates",
  );
  await move(card, 125, 105);
  const second = await position();
  check(
    Math.abs(second.x - first.x - 80) < 1 && Math.abs(second.y - first.y - 40) < 1,
    "Light follows both axes without lag",
  );
  check(
    JSON.stringify(before) === JSON.stringify(await card.boundingBox()),
    "Hover never lifts or resizes the card",
  );
  check(
    (await card.getAttribute("style")) === initialStyle,
    "Pointer tracking leaves card content and entrance styles untouched",
  );
  check(
    (await page.locator(".surface-reveal-host").count()) === 1,
    "Only one shared light controller exists",
  );
  check(
    await hoveredLight.evaluate(
      (n) =>
        n.inert &&
        n.getAttribute("aria-hidden") === "true" &&
        getComputedStyle(n).pointerEvents === "none",
    ),
    "Light is decorative and never captures interaction",
  );
  check(
    await hoveredLight
      .locator(".surface-reveal-rim")
      .evaluate((n) => /exclude|xor/.test(getComputedStyle(n).maskComposite)),
    "Reflection is masked to the rim",
  );
  check(
    (await hoveredLight.getAttribute("data-dark")) === "false",
    "Light widgets use the blue reflection",
  );
  const dark = page.locator(".portal-next-lesson");
  await move(dark, 30, 60);
  check(
    (await hoveredLight.getAttribute("data-dark")) === "true",
    "Dark widgets use the white/cyan reflection",
  );
  await page.mouse.move(0, 0);
  await visible(false);
  check(true, "Leaving a card clears the light");
  await move(card, 40, 60);
  await page.keyboard.press("Tab");
  await visible(false);
  check(true, "Keyboard navigation clears pointer decoration");
  await move(card, 40, 60);
  await media({ reducedMotion: "reduce" });
  await visible(false);
  await move(card, 50, 70);
  const reduced = await position();
  await move(card, 150, 120);
  check(
    JSON.stringify(reduced) === JSON.stringify(await position()),
    "Reduced motion keeps illumination stationary",
  );
  await media({ reducedMotion: "no-preference" });
  await visible(false);
  await move(card, 40, 60);
  await media({ forcedColors: "active" });
  await visible(false);
  check(
    await page
      .locator(".surface-reveal")
      .evaluateAll((nodes) => nodes.every((n) => getComputedStyle(n).display === "none")),
    "Forced colors disables decoration",
  );
  await media({ forcedColors: "none" });
  for (const [key, value] of [
    ["data-ready", "false"],
    ["data-resizing", "true"],
    ["inert", ""],
  ]) {
    await move(card, 45, 65);
    await card.evaluate((n, [key, value]) => n.setAttribute(key, value), [key, value]);
    await visible(false);
    await card.dispatchEvent("pointermove", {
      pointerType: "mouse",
      clientX: before.x + 60,
      clientY: before.y + 75,
    });
    await page.waitForTimeout(40);
    check(
      (await page.locator('.surface-reveal[data-visible="true"]').count()) === 0,
      `${key} prevents stale lighting`,
    );
    await card.evaluate(
      (n, key) => (key === "data-ready" ? n.setAttribute(key, "true") : n.removeAttribute(key)),
      key,
    );
  }
  await page.evaluate(() => {
    const wrap = document.createElement("div");
    wrap.id = "surface-glow-fixture";
    wrap.dataset.surfaceGlowGroup = "";
    wrap.style.cssText =
      "position:fixed;z-index:60;top:100px;left:300px;width:350px;height:130px;overflow:auto;background:white";
    wrap.innerHTML =
      '<div class="surface-hover" style="height:220px;padding:16px;border-radius:20px"><button class="surface-hover" style="padding:24px;border-radius:12px">Nested card</button></div>';
    document.body.append(wrap);
  });
  const nested = page.locator("#surface-glow-fixture button");
  await move(nested, 30, 30);
  const bounds = await nested.boundingBox();
  check(
    await hoveredLight.evaluate(
      (n, bounds) => Math.abs(n.getBoundingClientRect().width - bounds.width) < 1,
      bounds,
    ),
    "The innermost card owns the light",
  );
  await nested.evaluate((n) => (n.disabled = true));
  await visible(false);
  check(true, "Disabling a hovered card immediately clears the light");
  await nested.evaluate((n) => (n.disabled = false));
  await move(nested, 30, 30);
  await nested.evaluate((n) => n.append(document.createElement("span")));
  await visible(false);
  check(true, "Content changes clear stale light geometry");
  await move(nested, 30, 30);
  await nested.evaluate((n) => n.remove());
  await visible(false);
  check(true, "Removing a hovered card clears the light");
  const parent = page.locator("#surface-glow-fixture > div");
  await move(parent, 30, 110);
  check(
    await hoveredLight.evaluate((n) => parseFloat(getComputedStyle(n).clipPath.split(" ")[2]) > 0),
    "Glow respects the scroll container clipping",
  );
  await page.locator("#surface-glow-fixture").evaluate((n) => (n.scrollTop = 30));
  await visible(false);
  check(true, "Scrolling clears stale geometry");
  await page.locator("#surface-glow-fixture").evaluate((n) => n.remove());

  // Neighboring cards share one viewport-space light, even without a hovered card.
  await page.evaluate(() => {
    const group = document.createElement("div");
    group.id = "proximity-fixture";
    group.dataset.surfaceGlowGroup = "";
    group.style.cssText =
      "position:fixed;z-index:60;top:100px;left:300px;width:720px;height:220px;background:white";
    for (const [id, left] of [
      ["near-a", 10],
      ["near-b", 210],
      ["far", 510],
    ]) {
      const card = document.createElement("button");
      card.id = id;
      card.className = "surface-hover proximity-card";
      card.style.cssText = `position:absolute;left:${left}px;top:10px;width:180px;height:140px;border-radius:20px;border:1px solid #dde5ed;background:#fff`;
      card.textContent = id;
      group.append(card);
    }
    document.body.append(group);
  });
  const projected = () =>
    page.locator('.surface-reveal[data-visible="true"]').evaluateAll((nodes) =>
      nodes.map((n) => {
        const rect = n.getBoundingClientRect();
        const reflection = new DOMMatrix(
          getComputedStyle(n.querySelector(".surface-reveal-reflection")).transform,
        );
        return {
          left: rect.left,
          hovered: n.dataset.hovered === "true",
          wash: getComputedStyle(n.querySelector(".surface-reveal-wash")).opacity,
          sourceX: rect.left + reflection.m41 + 140,
          sourceY: rect.top + reflection.m42 + 140,
        };
      }),
    );
  await move(page.locator("#near-a"), 175, 70);
  let projection = await projected();
  check(projection.length === 2, "Hovered edge illuminates the neighboring card rim");
  check(
    projection.filter((n) => n.hovered).length === 1,
    "Only the hovered card has interior illumination",
  );
  await page.mouse.move(500, 180);
  await visible(true);
  await page.waitForTimeout(220);
  projection = await projected();
  check(
    projection.length === 2 && projection.every((n) => !n.hovered),
    "Both facing rims stay illuminated across the card gap",
  );
  check(
    projection.every((n) => Math.abs(n.sourceX - 500) < 1 && Math.abs(n.sourceY - 180) < 1),
    "Neighbor reflections align to the same light source",
  );
  check(
    projection.every((n) => n.wash === "0"),
    "Gap lighting preserves the unhovered card interiors",
  );
  check(
    projection.every((n) => n.left < 800),
    "Distant cards receive no stray light",
  );
  await move(page.locator("#near-a"), 10, 70);
  check(
    (await projected()).length === 1,
    "Neighbor rim illumination falls away outside the light radius",
  );
  await media({ reducedMotion: "reduce" });
  await move(page.locator("#near-a"), 175, 70);
  check((await projected()).length === 1, "Reduced motion keeps lighting on the hovered card only");
  await page.mouse.move(500, 180);
  await visible(false);
  check(true, "Reduced motion disables moving proximity light in the gaps");
  await media({ reducedMotion: "no-preference" });
  await page.evaluate(() => (document.querySelector("#near-b").disabled = true));
  await move(page.locator("#near-a"), 175, 70);
  check((await projected()).length === 1, "Disabled neighbors never receive proximity light");
  await page.evaluate(() => (document.querySelector("#near-b").disabled = false));
  await page.evaluate(() => document.querySelector("#near-b").setAttribute("data-ready", "false"));
  await move(page.locator("#near-a"), 175, 70);
  check((await projected()).length === 1, "Loading neighbors never receive proximity light");
  await page.evaluate(() => document.querySelector("#near-b").removeAttribute("data-ready"));
  await page.evaluate(() => {
    const dialog = document.createElement("div");
    dialog.id = "separate-glow-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.style.cssText = "position:absolute;left:400px;top:0;width:100px;height:200px";
    const other = document.createElement("button");
    other.className = "surface-hover";
    other.style.cssText =
      "position:absolute;left:-200px;top:10px;width:180px;height:140px;background:#fff";
    dialog.append(other);
    document.querySelector("#proximity-fixture").append(dialog);
  });
  await move(page.locator("#near-a"), 175, 70);
  check(
    (await projected()).length === 2,
    "Nearby surfaces in a separate dialog do not share the page light",
  );
  await page.locator("#separate-glow-dialog").evaluate((n) => n.remove());
  await move(page.locator("#near-a"), 175, 70);
  await page.evaluate(() => {
    window.__glowReads = 0;
    window.__glowBounds = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function () {
      if (this.matches(".proximity-card")) window.__glowReads++;
      return window.__glowBounds.call(this);
    };
  });
  for (const x of [495, 500, 505]) {
    await page.mouse.move(x, 180);
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
  check(
    await page.evaluate(() => window.__glowReads === 0),
    "Steady pointer movement reuses card geometry",
  );
  await page.evaluate(() => {
    Element.prototype.getBoundingClientRect = window.__glowBounds;
    document.querySelector("#proximity-fixture").remove();
  });
  await visible(false);
  check(true, "Removing a card group clears all neighboring reflections");

  const fades = await page.evaluate(async () => {
    const fixture = document.createElement("div");
    fixture.id = "fade-fixture";
    fixture.style.cssText = "position:fixed;z-index:60;top:100px;left:300px;display:flex;gap:40px";
    for (let i = 0; i < 2; i++) {
      const group = document.createElement("div");
      group.dataset.surfaceGlowGroup = "";
      group.innerHTML =
        '<button class="surface-hover" style="width:180px;height:140px;border-radius:20px;background:white">Fade check</button>';
      fixture.append(group);
    }
    document.body.append(fixture);
    const [a, b] = fixture.querySelectorAll("button");
    const tick = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const enter = (card) => {
      const bounds = card.getBoundingClientRect();
      card.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          pointerType: "mouse",
          clientX: bounds.x + 80,
          clientY: bounds.y + 60,
        }),
      );
    };
    const leave = () =>
      document.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse" }));
    const current = () =>
      document.querySelector('.surface-reveal[data-hovered="true"][data-visible="true"]');
    const opacity = (node) => Number(getComputedStyle(node).opacity);
    const until = async (predicate) => {
      for (let i = 0; i < 80; i++) {
        await tick();
        if (predicate()) return;
      }
      throw new Error("Glow fade did not settle");
    };
    enter(a);
    await until(() => current() && opacity(current()) > 0 && opacity(current()) < 1);
    const original = current();
    const entering = opacity(original);
    await until(() => opacity(original) === 1);
    leave();
    await until(() => original.isConnected && opacity(original) > 0.2 && opacity(original) < 0.75);
    const exiting = opacity(original);
    enter(a);
    await until(() => current());
    const reused = current() === original;
    const resumed = opacity(current());
    const resumedFrom = Number(current().getAnimations()[0]?.effect.getKeyframes()[0].opacity);
    await until(() => opacity(original) === 1);
    // A separate group must crossfade without deleting the outgoing texture.
    enter(b);
    await until(() => current() && current() !== original && opacity(current()) > 0);
    const incoming = current();
    const crossfade = original.isConnected && opacity(original) > 0 && opacity(incoming) < 1;
    await until(() => !original.isConnected && opacity(incoming) === 1);
    leave();
    await until(() => !incoming.isConnected);
    fixture.remove();
    return { entering, exiting, reused, resumed, resumedFrom, crossfade };
  });
  check(fades.entering > 0 && fades.entering < 1, "New glow layers visibly fade in");
  check(fades.exiting > 0 && fades.exiting < 1, "Glow layers visibly fade out");
  check(fades.reused, "Quick re-entry preserves the fading layer");
  check(
    fades.resumedFrom > 0 && fades.resumedFrom < 1 && fades.resumed >= fades.resumedFrom - 0.01,
    "Interrupted fades resume from their current brightness",
  );
  check(fades.crossfade, "Moving between groups crossfades outgoing and incoming glows");
  check(true, "Faded layers are removed after their opacity transition");

  await move(card, 45, 65);
  await page.setViewportSize({ width: 1400, height: 950 });
  await visible(false);
  check(true, "Resizing clears stale geometry");
  await move(card, 45, 65);
  await card.locator("button").click();
  await page.waitForURL(/view=assignments/);
  await visible(false);
  check(
    (await page
      .locator(".portal-app-snapshots .surface-reveal, .portal-app-source .surface-reveal")
      .count()) === 0,
    "Navigation snapshots never contain light layers",
  );
  check(
    await page
      .locator("#portal-content")
      .getByRole("heading", { name: "Homework history" })
      .isVisible(),
    "The glow preserves the widget click action",
  );
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await mobile.addInitScript(() => localStorage.setItem("aura-preview-session", "student"));
  const touch = await mobile.newPage();
  await touch.goto(`${url}/portal`);
  const touchCard = touch.locator(".portal-homework-widget");
  await touchCard.waitFor();
  await touchCard.dispatchEvent("pointermove", {
    pointerType: "touch",
    clientX: 100,
    clientY: 300,
  });
  check(
    await touch.locator(".surface-reveal-host").evaluate((n) => n.childElementCount === 0),
    "Touch devices never activate tracking",
  );
  check(errors.length === 0, `No browser errors: ${errors.join("; ")}`);
  console.log(`Surface glow: ${checks} browser assertions passed.`);
} finally {
  await browser.close();
}
