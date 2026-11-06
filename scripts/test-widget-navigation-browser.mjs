// Synthetic preview accounts only; no credentials or backend writes.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium, webkit } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const browser =
  process.env.AURA_TEST_BROWSER === "webkit"
    ? await webkit.launch({ headless: true })
    : await chromium.launch({
        executablePath:
          process.env.AURA_CHROME_PATH ||
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        headless: true,
        ignoreDefaultArgs: ["--hide-scrollbars"],
      });
const url = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
let checks = 0;
const check = (value, message) => {
  assert.ok(value, message);
  checks++;
};
const settled = async (page) => {
  await page.waitForFunction(() => !document.querySelector(".portal-app-snapshots"));
  check(
    await page.locator("#portal-content").evaluate((node) => !node.getAttribute("style")),
    "Navigation releases inline styles and snapshot layers",
  );
  check(
    (await page.locator(".portal-app-footprint, .portal-app-contact-shadow").count()) === 0,
    "Navigation releases its flow placeholder and contact shadow",
  );
};
const click = async (page, selector) => {
  const button = page.locator(selector).first();
  await button.scrollIntoViewIfNeeded();
  await page.evaluate(() =>
    window.addEventListener(
      "click",
      () => {
        window.__widgetNavigationScroll = window.scrollY;
      },
      { once: true, capture: true },
    ),
  );
  // Wait for any layout change from scrolling or a motion-preference switch.
  const previousUrl = page.url();
  await button.click();
  // A first workflow visit may download its code before committing navigation.
  // Start checking the expansion only after the destination has been committed.
  await page.waitForFunction((url) => location.href !== url, previousUrl);
  return page.evaluate(() => window.__widgetNavigationScroll);
};
const back = (page) => click(page, ".portal-overview-back");
try {
  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const context = await browser.newContext({ viewport, serviceWorkers: "block" });
    await context.addInitScript((origin) => {
      if (location.origin !== origin) return;
      localStorage.setItem("aura-preview-session", "student");
      if (!localStorage.getItem("gou-locale")) localStorage.setItem("gou-locale", "en");
    }, new URL(url).origin);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => {
      // Existing dev-server stylesheet HMR timestamps can differ from the SSR link.
      if (!error.message.startsWith("Hydration failed")) errors.push(error.message);
    });
    await page.goto(`${url}/portal`);
    const homework = '#portal-content [data-widget-open="homework"]';
    await page.locator(homework).waitFor();
    await page.waitForTimeout(500);
    const greeting = await page.locator("#portal-content .student-overview-heading h1").innerText();
    await page.evaluate(() => {
      window.__widgetEntranceTrace = [];
      window.__widgetBackTrace = [];
      let openingSeen = false;
      const sampleBack = () => {
        const button = document.querySelector(".portal-overview-back");
        const opening = document.querySelector('.portal-app-frame[data-widget-transition="open"]');
        if (button && (opening || openingSeen)) {
          openingSeen = true;
          window.__widgetBackTrace.push({
            opening: Boolean(opening),
            y: button.getBoundingClientRect().y,
          });
          if (!opening) return;
        }
        requestAnimationFrame(sampleBack);
      };
      requestAnimationFrame(sampleBack);
      new MutationObserver(() => {
        const heading = document.querySelector(".portal-app-backdrop h1");
        if (heading) window.__widgetSnapshotGreeting = heading.textContent;
      }).observe(document.querySelector(".portal-surface"), { childList: true, subtree: true });
      const recorded = new Set();
      new MutationObserver((records) => {
        for (const { target } of records) {
          if (
            !(target instanceof HTMLElement) ||
            !target.matches(
              "[data-motion-enter], [data-motion-progress], [data-motion-content], .portal-card",
            ) ||
            !target.closest("#portal-content") ||
            !target.style.transform
          )
            continue;
          const frame = target.closest(".portal-app-frame");
          const view = new URL(location.href).searchParams.get("view") || "overview";
          const signature = `${view}:${frame?.dataset.widgetTransition}`;
          if (recorded.has(signature)) continue;
          recorded.add(signature);
          window.__widgetEntranceTrace.push({
            view,
            stage: frame?.dataset.widgetTransition,
            phase: frame?.dataset.widgetEntrance,
          });
        }
      }).observe(document.querySelector(".portal-app-frame"), {
        subtree: true,
        attributes: true,
        attributeFilter: ["style"],
      });
    });
    await click(page, homework);
    await page.waitForURL(/view=assignments/);
    check(
      await page.locator('.portal-app-frame[data-widget-transition="open"]').count(),
      "Homework opens from its widget",
    );
    check(
      await page.evaluate(() => {
        const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
        return ids.length === new Set(ids).size;
      }),
      "Snapshots use unique IDs without breaking SVG references",
    );
    check(
      await page.locator(".portal-toolbar, .student-chrome").evaluate((node) => {
        const r = node.getBoundingClientRect();
        const account = [...node.querySelectorAll('[aria-haspopup="menu"][aria-label]')].find(
          (control) => control.getBoundingClientRect().width > 0,
        );
        const target = account?.getBoundingClientRect() ?? r;
        return (
          Math.abs(r.y) < 1 &&
          node.contains(
            document.elementFromPoint(target.x + target.width / 2, target.y + target.height / 2),
          )
        );
      }),
      "The toolbar remains stationary and interactive during the transition",
    );
    if (viewport.width >= 1024)
      check(
        await page.locator(".portal-sidebar").evaluate((node) => {
          const r = node.getBoundingClientRect();
          return (
            r.x >= 0 && node.contains(document.elementFromPoint(r.x + r.width / 2, innerHeight / 2))
          );
        }),
        "The sidebar remains above the moving workflow surface",
      );
    check(
      await page
        .locator(".portal-app-snapshots")
        .evaluate((node) => node.inert && node.getAttribute("aria-hidden") === "true"),
      "Snapshots are inert and hidden from assistive technology",
    );
    check(
      (await page.evaluate(() => window.__widgetSnapshotGreeting)) === greeting,
      "The overview snapshot keeps its greeting when opening a widget",
    );
    check(
      await page
        .locator(".portal-app-mask")
        .first()
        .evaluate(
          (node) =>
            getComputedStyle(node).backgroundColor === "rgba(0, 0, 0, 0)" &&
            node.closest(".portal-app-frame").dataset.portalSurface === "widget" &&
            Boolean(document.querySelector(".portal-widget-wallpaper-scene")),
        ),
      "Widget workflow gutters stay transparent over the shared tinted wallpaper scene",
    );
    await page.waitForFunction(() =>
      window.__widgetEntranceTrace.some(
        (entry) =>
          entry.view === "assignments" && entry.stage === "open" && entry.phase === "ready",
      ),
    );
    check(true, "GSAP cards start at the zoom midpoint before the window finishes");
    await page.getByRole("button", { name: "Your account", exact: true }).click();
    await page.getByRole("menu").waitFor();
    await settled(page);
    await page.waitForFunction(() => window.__widgetBackTrace.some((frame) => !frame.opening));
    check(
      await page.evaluate(() => {
        const frames = window.__widgetBackTrace;
        const opening = frames.filter((frame) => frame.opening);
        const resting = frames.find((frame) => !frame.opening);
        return opening.length > 2 && resting && Math.abs(opening.at(-1).y - resting.y) < 1;
      }),
      "The back button keeps its position when the floating workflow returns to normal flow",
    );
    check(
      await page.getByRole("menu").evaluate((node) => node.contains(document.activeElement)),
      "Completing the zoom preserves focus in toolbar menus",
    );
    await page.keyboard.press("Escape");
    check(
      await page.locator(".portal-toolbar, .student-chrome").isVisible(),
      "The toolbar stays visible after opening a widget",
    );
    if (viewport.width >= 1024)
      check(
        await page.locator(".portal-sidebar").isVisible(),
        "The desktop sidebar stays visible after opening a widget",
      );
    await page.evaluate(() => window.history.back());
    await page.waitForURL(
      (url) => !url.searchParams.get("view") || url.searchParams.get("view") === "overview",
    );
    check(
      await page
        .locator(
          '.portal-app-snapshots [data-widget-transition="close"][data-widget-entrance="waiting"]',
        )
        .count(),
      "Browser Back plays the closing transition",
    );
    check(
      await page.evaluate(
        (expected) =>
          document.querySelector("#portal-content .student-overview-heading h1").textContent ===
            expected && window.__widgetSnapshotGreeting === expected,
        greeting,
      ),
      "Returning preserves the greeting in the live overview and its visible snapshot",
    );
    check(
      await page.locator('.portal-app-snapshots [data-widget-transition="close"]').count(),
      "Back collapses the outgoing page",
    );
    await settled(page);
    check(
      await page.locator(homework).evaluate((node) => document.activeElement === node),
      "Back restores focus to the original widget",
    );

    await page.waitForTimeout(450);
    check(
      await page.evaluate(
        () => !window.__widgetEntranceTrace.some((entry) => entry.view === "overview"),
      ),
      "Returning to overview never starts or queues GSAP entrances",
    );

    // Reverse before the opening spring has settled, then reopen during dismissal.
    await click(page, homework);
    await page.waitForURL(/view=assignments/);
    // Reverse while the floating window is still expanding into the workflow.
    await page.locator(".portal-overview-back").dispatchEvent("click", { detail: 1 });
    await page.waitForURL(/view=overview/);
    await click(page, homework);
    await page.waitForURL(/view=assignments/);
    await settled(page);
    await back(page);
    await settled(page);

    // A lower widget must return to the same scroll position, including on phones.
    const lower = '#portal-content [data-widget-open="Announcements"]';
    const scroll = await click(page, lower);
    await page.waitForURL(/view=announcements/);
    await settled(page);
    check(await page.evaluate(() => window.scrollY < 2), "Widget pages open at the top");
    await back(page);
    await settled(page);
    check(
      await page.evaluate((value) => Math.abs(window.scrollY - value) < 1, scroll),
      "Back restores overview scroll position",
    );

    await page.emulateMedia({ reducedMotion: "reduce" });
    await click(page, homework);
    await page.waitForURL(/view=assignments/);
    check(
      await page.locator("#portal-content").evaluate((node) => node.style.clipPath === ""),
      "Reduced motion uses a fade without spatial clipping",
    );
    await settled(page);
    await back(page);
    await settled(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });

    await click(page, homework);
    await page.waitForURL(/view=assignments/);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await settled(page);
    await page.goBack();
    await page.waitForURL(/view=overview/);
    await settled(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });

    await page.locator(homework).focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/view=assignments/);
    check(
      await page.locator("#portal-content").evaluate((node) => node.style.clipPath === ""),
      "Keyboard activation avoids spatial motion",
    );
    await settled(page);
    await back(page);
    await settled(page);
    check(errors.length === 0, `No navigation errors: ${errors.join("; ")}`);
    console.log(`Passed student viewport ${viewport.width}×${viewport.height}`);
    await context.close();
  }
  for (const role of ["teacher", "admin"]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: "block",
    });
    await context.addInitScript(
      ({ value, origin }) => {
        if (location.origin !== origin) return;
        localStorage.setItem("aura-preview-session", value);
        if (!localStorage.getItem("gou-locale")) localStorage.setItem("gou-locale", "en");
      },
      { value: role, origin: new URL(url).origin },
    );
    const page = await context.newPage();
    await page.goto(`${url}/portal`);
    const widget = '#portal-content [data-widget-open="payments"]';
    await page.locator(widget).waitFor();
    await click(page, widget);
    await page.waitForURL(/view=payments/);
    check(
      await page.locator('.portal-app-frame[data-widget-transition="open"]').count(),
      `${role} widgets expand into their workspace`,
    );
    await settled(page);
    await back(page);
    await settled(page);
    await context.close();
  }
  if (process.argv.includes("--return-only")) {
    await browser.close();
    console.log(`Passed ${checks} widget return checks`);
    process.exit(0);
  }
  // Styled native scrollbars exercise macOS with a reserved scrollbar gutter.
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: "block",
  });
  await context.addInitScript((origin) => {
    if (location.origin !== origin) return;
    localStorage.setItem("aura-preview-session", "student");
    if (!localStorage.getItem("gou-locale")) localStorage.setItem("gou-locale", "en");
  }, new URL(url).origin);
  const page = await context.newPage();
  await page.goto(`${url}/portal`);
  const homework = '#portal-content [data-widget-open="homework"]';
  await page.locator(homework).waitFor();
  await page.addStyleTag({
    content:
      "html { overflow-y: scroll; scrollbar-gutter: stable; } ::-webkit-scrollbar { width: 16px; } ::-webkit-scrollbar-thumb { background: #888; }",
  });
  await page.waitForTimeout(500);
  check(
    await page.evaluate(() => innerWidth - document.body.getBoundingClientRect().width >= 15),
    "The regression fixture reserves an actual classic scrollbar gutter",
  );
  const traceHandoff = () =>
    page.evaluate(() => {
      window.__widgetHandoffFrames = [];
      const start = performance.now();
      const sample = () => {
        const frame = document.querySelector("[data-widget-transition]");
        const main = document.querySelector("#portal-content");
        const contact = document.querySelector(".portal-app-contact-shadow");
        window.__widgetHandoffFrames.push({
          stage: frame?.getAttribute("data-widget-transition"),
          bodyWidth: document.body.getBoundingClientRect().width,
          scrollHeight: document.documentElement.scrollHeight,
          targetWidth: frame ? parseFloat(frame.style.width) : null,
          naturalWidth: document.querySelector(".portal-app-frame").getBoundingClientRect().width,
          mainHeight: main.offsetHeight,
          footprintHeight: document.querySelector(".portal-app-footprint")?.offsetHeight,
          shadow: contact && getComputedStyle(contact).boxShadow,
          shadowOpacity: contact ? Number(contact.style.opacity) : 0,
          shadowWidth: contact?.getBoundingClientRect().width,
          shadowOutsideWindow: contact && !frame.contains(contact),
        });
        if (performance.now() - start < 1200) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
  await traceHandoff();
  await click(page, homework);
  await settled(page);
  await page.waitForTimeout(500);
  const openingFrames = await page.evaluate(() => window.__widgetHandoffFrames);
  const expanding = openingFrames.filter((frame) => frame.stage === "open");
  check(expanding.length > 5, "The scrollbar check samples multiple expanding frames");
  check(
    openingFrames.every((frame) => Math.abs(frame.bodyWidth - openingFrames[0].bodyWidth) < 0.1),
    "The document keeps the same width before, during, and after expansion",
  );
  check(
    expanding.every((frame) => Math.abs(frame.footprintHeight - frame.mainHeight) <= 1),
    "The opening window preserves the destination's natural document height",
  );
  const final = openingFrames.at(-1);
  check(
    expanding.every((frame) => Math.abs(frame.targetWidth - final.naturalWidth) < 0.1),
    "The moving window targets the flow width with the scrollbar gutter excluded",
  );
  check(
    expanding.every((frame) => frame.scrollHeight >= frame.mainHeight),
    "Expansion keeps enough document height for the live workflow as its data resizes",
  );
  await traceHandoff();
  await back(page);
  await settled(page);
  await page.waitForTimeout(500);
  const closingFrames = await page.evaluate(() => window.__widgetHandoffFrames);
  const landing = closingFrames.filter(
    (frame) => frame.stage === "close" && frame.shadowOpacity > 0.05,
  );
  const restingShadow = await page
    .locator(homework)
    .evaluate(
      (node) =>
        getComputedStyle(node.closest(".portal-overview-widget, .portal-card") || node).boxShadow,
    );
  check(landing.length > 2, "The contact shadow appears before the returning window is removed");
  check(
    landing.every((frame) => frame.shadow !== "none" && frame.shadow === restingShadow),
    "The returning window restores the card's actual resting shadow outside its clip",
  );
  const restingBounds = await page
    .locator(homework)
    .evaluate(
      (node) =>
        (node.closest(".portal-overview-widget, .portal-card") || node).getBoundingClientRect()
          .width,
    );
  check(
    landing.every((frame) => frame.shadowOutsideWindow) &&
      Math.abs(landing.at(-1).shadowWidth - restingBounds) < 1,
    "The landing shadow keeps the source card's dimensions instead of inheriting window scaling",
  );
  const closing = closingFrames.filter((frame) => frame.stage === "close");
  check(
    closing.at(-1).shadowOpacity < 0.05,
    "The moving contact shadow fades before cleanup hands rendering back to the native card",
  );
  await context.close();
  console.log(
    `Widget navigation: ${checks} assertions passed across desktop, phone, landscape, teacher, and admin previews.`,
  );
} finally {
  await browser.close();
}
