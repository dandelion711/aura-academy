// Synthetic student data only. Inspect every transition frame, not just its endpoints.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import puppeteer from "puppeteer";
import {
  backend,
  createFixture,
  fixtureHeaders,
  session,
  storageKey,
  studentId,
} from "./glisse-browser-fixture.mjs";

const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4173";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-widget-wallpaper";
mkdirSync(output, { recursive: true });
const browser = await puppeteer.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const widget = '#portal-content [data-widget-open="homework"]';
const back = ".portal-overview-back";
const settled = async (page) => {
  await page.waitForFunction(
    () =>
      !document.querySelector(".portal-app-snapshots") &&
      !document.querySelector("[data-widget-transition]"),
  );
  // Scroll restoration dispatches after the snapshot is removed. Let it finish
  // before opening a menu that deliberately dismisses itself on scroll.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
};
const sidebar = async (page, label, keyboard = false) => {
  const mobile = await page.evaluate(() => innerWidth < 1024);
  if (mobile) {
    await page.waitForFunction(
      () => !document.querySelector(".aura-menu-navigation .lg-menu-card"),
    );
    await page.click('button[aria-label="Portal navigation"]');
    await page.waitForSelector('[role="menu"]', { visible: true });
    // Glisse's shape spring is driven by JavaScript, so getAnimations() does
    // not wait for its clipped, moving rows to become stable pointer targets.
    await page.waitForFunction(() => {
      const content = document.querySelector(".aura-menu-navigation .lg-menu-content");
      return !content || content.style.transform === "";
    });
    await page.$eval('[role="menu"]', async (node) => {
      await Promise.all(
        node
          .getAnimations({ subtree: true })
          .map((animation) => animation.finished.catch(() => {})),
      );
    });
  }
  const button = await page.evaluateHandle(
    (selector, name) =>
      [...document.querySelectorAll(selector)].find((node) => node.textContent.trim() === name),
    mobile ? '[role="menu"] [role="menuitem"]' : ".portal-sidebar button",
    label,
  );
  await button.asElement().scrollIntoView();
  if (keyboard) {
    await button.asElement().focus();
    await page.keyboard.press("Enter");
  } else await button.asElement().click();
  if (mobile) {
    await page.waitForSelector('[role="menu"]', { hidden: true });
    await page.waitForFunction(
      () => !document.querySelector(".aura-menu-navigation .lg-menu-card"),
    );
  }
  const views = {
    Overview: "overview",
    Homework: "assignments",
    Attendance: "attendance",
    Performance: "performance",
    Announcements: "announcements",
    Billing: "billing",
    Notifications: "notifications",
    Payments: "payments",
    Classes: "classes",
    "Cohort management": "cohorts",
  };
  await page.waitForFunction(
    (view) => (new URLSearchParams(location.search).get("view") ?? "overview") === view,
    {},
    views[label],
  );
  await settled(page);
};
const scene = (page) =>
  page.$eval(".portal-app-frame", (node) => ({
    surface: node.dataset.portalSurface,
    wallpaper: node.dataset.widgetWallpaper,
    tint: node.querySelector(".portal-widget-wallpaper")?.lastElementChild.style.backgroundColor,
  }));
const switchWorkflow = async (page, label) => {
  await page.evaluate(() => {
    const trace = { overview: false, opening: false, snapshots: false };
    const inspect = (node) => {
      if (!(node instanceof Element)) return;
      for (const [key, selector] of Object.entries({
        overview: ".student-overview-heading",
        opening: '[data-widget-transition="open"]',
        snapshots: ".portal-app-snapshots",
      })) {
        if (node.matches(selector) || node.querySelector(selector)) trace[key] = true;
      }
    };
    window.workflowSwitchTrace = trace;
    window.workflowSwitchObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes") inspect(record.target);
        else record.addedNodes.forEach(inspect);
      }
    });
    window.workflowSwitchObserver.observe(document.querySelector(".portal-surface"), {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-widget-transition"],
    });
  });
  await sidebar(page, label);
  const trace = await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.workflowSwitchObserver.disconnect();
    return window.workflowSwitchTrace;
  });
  assert.deepEqual(
    trace,
    { overview: false, opening: false, snapshots: false },
    `${label}: direct switch never mounts Overview or an opening animation`,
  );
  assert.equal((await scene(page)).surface, "widget");
};
// Compare pixels across the two boundaries shown in the user's screenshots.
const verifySeams = async (page) => {
  const screenshot = await page.screenshot({ encoding: "base64" });
  const differences = await page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const top = Math.round(
      document.querySelector(".student-chrome").getBoundingClientRect().bottom,
    );
    const sidebar = document.querySelector(".portal-sidebar");
    const sidebarRight = sidebar ? Math.round(sidebar.getBoundingClientRect().right) : 0;
    const left = Math.round(
      document.querySelector(".portal-app-frame").getBoundingClientRect().left,
    );
    const seamStart = Math.max(sidebarRight + 16, Math.round(innerWidth * 0.4));
    const pairs = [
      [
        [seamStart, top - 2],
        [seamStart, top + 2],
      ],
      [
        [Math.round(innerWidth * 0.6), top - 2],
        [Math.round(innerWidth * 0.6), top + 2],
      ],
    ];
    if (left > sidebarRight + 4)
      pairs.push([
        [left - 2, Math.round(innerHeight * 0.6)],
        [left + 2, Math.round(innerHeight * 0.6)],
      ]);
    return pairs.map(([a, b]) => {
      const first = ctx.getImageData(...a, 1, 1).data,
        second = ctx.getImageData(...b, 1, 1).data;
      return Math.max(...[0, 1, 2].map((i) => Math.abs(first[i] - second[i])));
    });
  }, screenshot);
  assert.ok(
    differences.every((delta) => delta < 12),
    `Continuous material across toolbar/sidebar edges: ${differences}`,
  );
};
const trace = (page) =>
  page.evaluate(() => {
    window.wallpaperTrace = [];
    window.wallpaperTraceRunning = true;
    const clipProbe = document.createElement("canvas").getContext("2d");
    const sample = () => {
      if (!window.wallpaperTraceRunning) return;
      const shell = document.querySelector(".student-workspace");
      const host = document.querySelector(".portal-app-snapshots");
      const backdrop = host?.querySelector(".portal-app-backdrop");
      const root = document.querySelector("#portal-content");
      const moving = document.querySelector("[data-widget-transition]");
      const wallpaper = getComputedStyle(shell, "::before");
      window.wallpaperTrace.push({
        direction: moving?.dataset.widgetTransition,
        snapshotOpacity: host ? Number(getComputedStyle(host).opacity) : 0,
        windowOpacity: moving ? Number(getComputedStyle(moving).opacity) : 0,
        shadowOpacity: host
          ? Number(getComputedStyle(host.querySelector(".portal-app-contact-shadow")).opacity)
          : 0,
        backdropVisibility: backdrop && getComputedStyle(backdrop).visibility,
        handoff: (() => {
          const rect = (node) => {
            const r = node?.getBoundingClientRect();
            return r && { x: r.x, y: r.y, width: r.width, height: r.height };
          };
          return {
            live: rect(
              root.querySelector('[data-widget-open="homework"]')?.closest(".portal-card"),
            ),
            copy: rect(
              backdrop?.querySelector('[data-widget-open="homework"]')?.closest(".portal-card"),
            ),
            source: rect(moving?.querySelector(".portal-app-source")),
            sourceBorder:
              moving && getComputedStyle(moving.querySelector(".portal-app-source")).border,
            liveBorder: (() => {
              const card = root
                .querySelector('[data-widget-open="homework"]')
                ?.closest(".portal-card");
              return card && getComputedStyle(card).border;
            })(),
            liveChildren: [
              ...(root
                .querySelector('[data-widget-open="homework"]')
                ?.closest(".portal-card")
                ?.querySelectorAll("svg, h3, p") ?? []),
            ].map(rect),
            sourceChildren: [
              ...(moving?.querySelector(".portal-app-source")?.querySelectorAll("svg, h3, p") ??
                []),
            ].map(rect),
          };
        })(),
        wallpaper: wallpaper.backgroundImage,
        wallpaperPosition: wallpaper.position,
        wallpaperBounds: [wallpaper.top, wallpaper.right, wallpaper.bottom, wallpaper.left],
        plane:
          moving &&
          (() => {
            const plane = moving.querySelector(".portal-widget-wallpaper");
            const rect = plane?.getBoundingClientRect();
            return (
              plane && {
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height,
                tint: plane.lastElementChild.style.backgroundColor,
                filter: plane.firstElementChild.style.filter,
              }
            );
          })(),
        canvases:
          host &&
          [
            host,
            backdrop,
            moving.querySelector(".portal-app-mask"),
            moving.querySelector("main"),
          ].map((node) => getComputedStyle(node).backgroundColor),
        scrim: host && Number(getComputedStyle(host.querySelector(".portal-app-depth")).opacity),
        overviewWallpaper: (() => {
          const plane = backdrop?.querySelector(".portal-overview-wallpaper");
          const image = plane?.firstElementChild;
          return image
            ? {
                background: getComputedStyle(image).backgroundImage,
                filter: getComputedStyle(image).filter,
                x: plane.getBoundingClientRect().x,
                y: plane.getBoundingClientRect().y,
              }
            : null;
        })(),
        overviewClip: backdrop?.style.clipPath,
        workflowOccluded: (() => {
          const d = backdrop?.style.clipPath.match(/"(.*)"/)?.[1];
          if (!d || !moving) return null;
          const box = moving.getBoundingClientRect(),
            area = host.getBoundingClientRect();
          return !clipProbe.isPointInPath(
            new Path2D(d),
            box.x + box.width / 2 - area.x,
            box.y + box.height / 2 - area.y,
            "evenodd",
          );
        })(),
        mobile: innerWidth < 1024,
        localVisibility:
          moving && getComputedStyle(moving.querySelector(".portal-widget-wallpaper")).visibility,
        sceneClip: document.querySelector(".portal-widget-wallpaper-scene")?.style.clipPath,
        sceneOpacity: Number(
          document.querySelector(".portal-widget-wallpaper-scene")?.style.opacity,
        ),
        overviewOpacity: backdrop && Number(getComputedStyle(backdrop).opacity),
        spatial: Boolean(moving?.style.transform),
        contentOpacity: moving && Number(getComputedStyle(moving.querySelector("main")).opacity),
        liveOpacity: Number(getComputedStyle(root).opacity),
      });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
const verify = async (page, direction) => {
  const frames = await page.evaluate(() => {
    window.wallpaperTraceRunning = false;
    return window.wallpaperTrace;
  });
  const moving = frames.filter((frame) => frame.direction === direction);
  if (direction === "close" && moving.at(-1).spatial) {
    const last = moving.at(-1).handoff;
    const resting = frames.at(-1).handoff;
    assert.equal(last.sourceBorder, resting.liveBorder, "Snapshot keeps the native tile border");
    for (const [copy, live] of [
      [last.source, resting.live],
      ...last.sourceChildren.map((child, index) => [child, resting.liveChildren[index]]),
    ]) {
      for (const edge of ["x", "y", "width", "height"])
        assert.ok(
          Math.abs(copy[edge] - live[edge]) < 0.02,
          `Closing handoff ${edge}: ${copy[edge]} versus ${live[edge]}`,
        );
    }
  }
  assert.ok(moving.length > 3, `Sample multiple ${direction} frames`);
  assert.ok(
    frames.every(
      (frame) => frame.wallpaper === frames[0].wallpaper && frame.wallpaperPosition === "fixed",
    ),
  );
  assert.ok(frames.every((frame) => frame.wallpaperBounds.every((edge) => parseFloat(edge) < 0)));
  assert.ok(
    moving.every((frame) => frame.canvases.every((color, index) => color === "rgba(0, 0, 0, 0)")),
    "The host and workflow canvases reveal the matched wallpaper plane",
  );
  assert.ok(
    moving.every((frame) => frame.scrim === 0),
    "Wallpaper brightness stays constant",
  );
  assert.ok(
    moving.every((frame) => !frame.spatial || frame.overviewOpacity === 1),
    "Keep neighboring overview widgets fully visible until the window covers them",
  );
  assert.ok(
    moving.every((frame) => !frame.spatial || frame.workflowOccluded),
    "The rounded moving window cuts a hole in the overview so workflow text cannot overlap it",
  );
  assert.ok(
    moving.every((frame) => !frame.spatial || frame.overviewClip.startsWith("path(evenodd,")),
  );
  assert.ok(
    moving.every(
      (frame) =>
        frame.overviewWallpaper &&
        frame.overviewWallpaper.background === frame.wallpaper &&
        frame.overviewWallpaper.filter === "none" &&
        Math.abs(frame.overviewWallpaper.x) < 1 &&
        Math.abs(frame.overviewWallpaper.y) < 1,
    ),
    "Glass can sample aligned raw wallpaper inside the clip from the first transition frame",
  );
  if (direction === "close") {
    assert.ok(
      moving.every((frame) => frame.liveOpacity === 1 && frame.snapshotOpacity === 1),
      "Native overview and its parent never fade, keeping neighboring widgets steady",
    );
    assert.ok(
      moving.every((frame) => frame.backdropVisibility === "hidden"),
      "Dismissal paints no cloned overview above the native widgets",
    );
    assert.ok(
      moving.some((frame) => frame.windowOpacity > 0 && frame.windowOpacity < 1),
      "Only the closing window blends into its native tile",
    );
    assert.ok(
      moving.at(-1).windowOpacity < 0.001 && moving.at(-1).sceneOpacity < 0.001,
      "Cleanup removes invisible local window and material layers",
    );
    assert.ok(
      moving.at(-1).shadowOpacity < 0.001,
      "The moving contact shadow is invisible before cleanup above the native resting shadow",
    );
    assert.ok(
      moving.every((frame) => frame.shadowOpacity <= frame.windowOpacity + 0.0001),
      "Contact shadow retires with the window rather than disappearing at cleanup",
    );
  }
  assert.ok(
    moving.every(
      (frame) => frame.plane && Math.abs(frame.plane.x) < 1 && Math.abs(frame.plane.y) < 1,
    ),
    "Wallpaper stays aligned to the viewport during motion",
  );
  assert.ok(
    moving.every(
      (frame) =>
        frame.plane.tint === "rgba(246, 251, 255, 0.84)" &&
        frame.plane.filter === "blur(24px) saturate(1.5)",
    ),
    `Use actual source tint and blur: ${JSON.stringify(moving[0].plane)}`,
  );
  assert.ok(
    moving.every((frame) => frame.localVisibility === "hidden"),
    "Every viewport uses a single scene background throughout the animation, without an independently tinted window",
  );
  if (moving[0].spatial) {
    assert.ok(
      moving.every(
        (frame) =>
          (frame.sceneOpacity === 1 || (direction === "close" && frame.windowOpacity < 1)) &&
          frame.sceneClip.startsWith("inset("),
      ),
      "One opaque surface expands from the widget across the whole scene",
    );
    assert.ok(
      new Set(moving.map((frame) => frame.sceneClip)).size > 3,
      "Sample the expanding surface across multiple frames",
    );
  }
  assert.equal(await page.$eval("#portal-content", (node) => node.style.cssText), "");
  assert.equal(
    await page.$eval(".portal-app-frame", (node) => getComputedStyle(node).backgroundColor),
    "rgba(0, 0, 0, 0)",
    "The settled page keeps the correct surface after the moving window is released",
  );
  assert.equal(
    await page.$eval("#portal-content", (node) => getComputedStyle(node).visibility),
    "visible",
  );
  assert.equal(
    await page.$$(".portal-widget-wallpaper-scene").then((nodes) => nodes.length),
    direction === "open" ? 1 : 0,
  );
  if (direction === "open")
    assert.equal(
      await page.$eval(".portal-widget-wallpaper-scene", (node) => Number(node.style.opacity)),
      1,
    );
  if (direction === "open") {
    assert.equal(
      await page.$eval(".portal-widget-wallpaper-scene", (node) => node.style.clipPath),
      "none",
    );
    assert.ok(
      await page.$eval(".portal-widget-wallpaper-scene", (node) => {
        const rect = node.getBoundingClientRect();
        const layoutWidth = document.body.getBoundingClientRect().width;
        return (
          rect.x === 0 &&
          rect.y === 0 &&
          (rect.width === innerWidth || Math.abs(rect.width - layoutWidth) < 1) &&
          rect.height === innerHeight
        );
      }),
      "The final surface covers sidebar and toolbar as well as workflow content",
    );
  }
  console.log(
    `  ${direction}: ${moving.length} frames; stationary wallpaper, matched tinted wallpaper, clean handoff`,
  );
};

try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ].filter(
    ({ width }) => !process.env.AURA_TEST_WIDTH || width === Number(process.env.AURA_TEST_WIDTH),
  )) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const fixture = createFixture();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewport(viewport);
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    await page.setBypassServiceWorker(true);
    await page.setRequestInterception(true);
    page.on("request", (request) => {
      if (!request.url().startsWith(backend)) return request.continue();
      const response = fixture.respond(
        request.url(),
        request.method(),
        request.postData() ? JSON.parse(request.postData()) : undefined,
      );
      return request.respond({
        status: 200,
        headers: fixtureHeaders(response.count),
        body: JSON.stringify(response.body),
      });
    });
    await page.evaluateOnNewDocument(
      (key, value, studentId, origin) => {
        if (location.origin !== origin) return;
        localStorage.setItem(key, JSON.stringify(value));
        localStorage.setItem("gou-locale", "en");
        localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
      },
      storageKey,
      session,
      studentId,
      new URL(origin).origin,
    );
    await page.goto(`${origin}/portal`, { waitUntil: "networkidle0" });
    await page.waitForSelector('.student-workspace .widget-boundary[data-ready="true"]');
    await page.waitForSelector(".overview-widget-material");
    await page.waitForFunction(() => {
      const card = document
        .querySelector('#portal-content [data-widget-open="homework"]')
        ?.closest(".widget-boundary");
      return card?.getAttribute("data-ready") === "true" && !card.querySelector(".widget-cover");
    });
    console.log(`${viewport.width}×${viewport.height}`);
    await trace(page);
    await page.click(widget);
    await page.waitForSelector('[data-widget-transition="open"]');
    await page.screenshot({ path: `${output}/${viewport.width}-opening.png` });
    await settled(page);
    await verify(page, "open");
    await verifySeams(page);
    await page.screenshot({ path: `${output}/${viewport.width}-opened.png` });
    await trace(page);
    await page.click(back);
    await page.waitForSelector('[data-widget-transition="close"]');
    await page.waitForFunction(() => {
      const frame = document.querySelector('[data-widget-transition="close"]');
      return frame && Number(getComputedStyle(frame).opacity) < 0.01;
    });
    const neighborBoxes = await page.evaluate(() =>
      [...document.querySelectorAll("#portal-content [data-widget-open]")]
        .filter((node) => node.dataset.widgetOpen !== "homework")
        .map((node) => {
          const r = node.closest(".portal-card").getBoundingClientRect();
          return {
            x: Math.max(0, r.left + 12),
            y: Math.max(0, r.top + 12),
            right: Math.min(innerWidth, r.right - 12),
            bottom: Math.min(innerHeight, r.bottom - 12),
          };
        })
        .filter((r) => r.right - r.x > 20 && r.bottom - r.y > 20),
    );
    const shadowBoxes = await page.$eval(widget, (node) => {
      const r = node.closest(".portal-card").getBoundingClientRect();
      return [
        {
          x: Math.max(0, r.left + 28),
          y: r.bottom + 2,
          right: Math.min(innerWidth, r.right - 28),
          bottom: Math.min(innerHeight, r.bottom + 20),
        },
        {
          x: Math.max(0, r.left - 20),
          y: Math.max(0, r.top + 28),
          right: r.left - 2,
          bottom: Math.min(innerHeight, r.bottom - 28),
        },
      ].filter((box) => box.right - box.x > 5 && box.bottom - box.y > 5);
    });
    neighborBoxes.push(...shadowBoxes);
    const before = await page.screenshot({
      encoding: "base64",
      path: `${output}/${viewport.width}-handoff.png`,
    });
    await settled(page);
    const after = await page.screenshot({ encoding: "base64" });
    const pixelChange = await page.evaluate(
      async ({ before, after, boxes }) => {
        const pixels = async (png) => {
          const image = new Image();
          image.src = `data:image/png;base64,${png}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(image, 0, 0);
          return {
            data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
            width: canvas.width,
          };
        };
        const a = await pixels(before),
          b = await pixels(after);
        return boxes.map((box) => {
          let difference = 0,
            count = 0;
          for (let y = Math.ceil(box.y); y < box.bottom; y++)
            for (let x = Math.ceil(box.x); x < box.right; x++)
              for (let c = 0; c < 3; c++) {
                const i = (y * a.width + x) * 4 + c;
                difference += Math.abs(a.data[i] - b.data[i]);
                count++;
              }
          return difference / count;
        });
      },
      { before, after, boxes: neighborBoxes },
    );
    assert.ok(
      pixelChange.length > 0 && pixelChange.every((delta) => delta < 1),
      `Neighbors and outside shadow strips stay steady across cleanup: ${JSON.stringify(pixelChange)}`,
    );
    console.log(
      `  neighbor/shadow pixel change: ${pixelChange.map((n) => n.toFixed(3)).join(", ")}`,
    );
    await verify(page, "close");
    assert.equal(await page.$eval(widget, (node) => node === document.activeElement), true);

    if (process.env.AURA_TEST_TRANSITIONS_ONLY === "1") {
      assert.deepEqual(errors, []);
      await context.close();
      continue;
    }

    // Selecting the active menu item preserves the expanded widget scene.
    await page.click(widget);
    await page.waitForSelector('[data-widget-transition="open"]');
    const widgetScene = await scene(page);
    await sidebar(page, "Homework");
    assert.deepEqual(await scene(page), widgetScene);
    for (const label of [
      "Attendance",
      "Notifications",
      "Performance",
      "Notifications",
      "Announcements",
      "Notifications",
      "Billing",
      "Notifications",
      "Homework",
    ]) {
      await switchWorkflow(page, label);
      if (label === "Performance")
        assert.ok(
          new URL(page.url()).searchParams.get("cohort"),
          "Switching preserves Performance's cohort selection",
        );
      await verifySeams(page);
    }
    await sidebar(page, "Overview");
    assert.equal((await scene(page)).surface, "page");
    assert.equal(await page.$$(".portal-widget-wallpaper").then((nodes) => nodes.length), 0);
    console.log("  sidebar: all five workflows switch through Notifications without reopening");

    for (const [label, selector] of [
      ["Homework", widget],
      ["Attendance", '#portal-content [data-widget-open="Attendance"]'],
      ["Performance", '#portal-content [data-widget-open^="performance:"]'],
      ["Announcements", '#portal-content [data-widget-open="Announcements"]'],
      ["Billing", '#portal-content [data-widget-open="Billing"]'],
    ]) {
      await page.$eval(selector, (node) =>
        node.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      const box = await page.$eval(selector, (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: Math.min(r.top + 36, r.bottom - 12) };
      });
      await page.mouse.click(box.x, box.y);
      await settled(page);
      const expected = await scene(page);
      const expectedSearch = new URL(page.url()).search;
      await page.click(back);
      await settled(page);
      await sidebar(page, label);
      assert.deepEqual(await scene(page), expected, `${label}: menu and widget use the same scene`);
      assert.equal(
        new URL(page.url()).search,
        expectedSearch,
        `${label}: menu preserves the widget destination`,
      );
      await verifySeams(page);
      await page.click(back);
      await settled(page);
    }
    // Switching from a route loaded directly must also find the live widget.
    await page.goto(`${origin}/portal?view=assignments`, { waitUntil: "networkidle0" });
    await sidebar(page, "Billing");
    assert.equal((await scene(page)).surface, "widget");
    await switchWorkflow(page, "Notifications");
    assert.equal((await scene(page)).wallpaper, "light");
    await verifySeams(page);
    await page.screenshot({ path: `${output}/${viewport.width}-notifications.png` });
    await switchWorkflow(page, "Homework");
    // A direct inbox load has no cached Overview launcher or widget origin.
    await page.goto(`${origin}/portal?view=notifications`, { waitUntil: "networkidle0" });
    await page.waitForSelector(".portal-widget-wallpaper-scene");
    assert.equal((await scene(page)).wallpaper, "light");
    await verifySeams(page);
    await switchWorkflow(page, "Homework");
    await switchWorkflow(page, "Notifications");
    await sidebar(page, "Overview");
    await sidebar(page, "Notifications");
    assert.equal((await scene(page)).wallpaper, "light");
    await switchWorkflow(page, "Homework");
    await sidebar(page, "Overview");
    await page.click('#portal-content [data-widget-open="Up next"]');
    await page.waitForFunction(
      () => new URLSearchParams(location.search).get("view") === "attendance",
    );
    await settled(page);
    await switchWorkflow(page, "Notifications");
    assert.equal((await scene(page)).wallpaper, "light");
    await verifySeams(page);
    await sidebar(page, "Overview");
    assert.equal(await page.$$(".portal-widget-wallpaper").then((nodes) => nodes.length), 0);
    console.log(
      "  five menu workflows match widget scenes; direct inbox, Overview entry and Up next-to-inbox switches work",
    );
    if (process.env.AURA_TEST_NOTIFICATIONS_ONLY) {
      assert.deepEqual(errors, []);
      await context.close();
      continue;
    }

    if (viewport.width >= 1024) {
      await trace(page);
      await sidebar(page, "Homework", true);
      assert.equal((await scene(page)).surface, "widget");
      assert.equal(await page.evaluate(() => wallpaperTrace.some((frame) => frame.spatial)), false);
      await page.click(back);
      await settled(page);
      console.log("  keyboard menu selection opens the widget without spatial motion");
    }

    // Reverse the expanding window, then interrupt dismissal with a viewport change.
    await page.click(widget);
    await page.waitForSelector('[data-widget-transition="open"]');
    await page.$eval(back, (node) =>
      node.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })),
    );
    await page.waitForSelector('[data-widget-transition="close"]');
    await page.setViewport({ ...viewport, width: viewport.width - 2 });
    await settled(page);
    assert.equal(await page.$eval("#portal-content", (node) => node.style.cssText), "");
    await page.setViewport(viewport);

    await page.emulateMediaFeatures([
      { name: "prefers-color-scheme", value: "light" },
      { name: "prefers-reduced-motion", value: "reduce" },
    ]);
    await trace(page);
    await page.click(widget);
    await page.waitForSelector('[data-widget-transition="open"]');
    await settled(page);
    await verify(page, "open");
    await page.click(back);
    await settled(page);
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);

    // Up next keeps its dark launcher, while all expanded workflows use a light material.
    for (const selector of [
      '[data-widget-open="Up next"]',
      '[data-widget-open="Attendance"]',
      '[data-widget-open^="performance:"]',
      '[data-widget-open="Announcements"]',
      '[data-widget-open="Billing"]',
    ]) {
      const source = await page.$eval(`#portal-content ${selector}`, (node) => {
        const card = node.closest(".portal-card");
        return {
          tint: "rgba(246, 251, 255, 0.84)",
          dark: card.classList.contains("portal-next-lesson"),
        };
      });
      await page.$eval(`#portal-content ${selector}`, (node) =>
        node.scrollIntoView({ block: "center", behavior: "instant" }),
      );
      const box = await page.$eval(`#portal-content ${selector}`, (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: Math.min(r.top + 36, r.bottom - 12) };
      });
      await page.mouse.click(box.x, box.y);
      await page.waitForFunction(
        () =>
          Boolean(document.querySelector(".portal-app-frame .portal-widget-wallpaper")) &&
          !document.querySelector(".portal-app-snapshots") &&
          !document.querySelector("[data-widget-transition]"),
      );
      await settled(page);
      assert.equal(
        await page.$eval(
          ".portal-app-frame .portal-widget-wallpaper",
          (node) => node.lastElementChild.style.backgroundColor,
        ),
        source.tint,
      );
      assert.equal(
        await page.$eval(".portal-app-frame", (node) => node.dataset.widgetWallpaper),
        "light",
      );
      await verifySeams(page);
      if (source.dark)
        await page.screenshot({ path: `${output}/${viewport.width}-dark-opened.png` });
      if (source.dark) {
        const contrast = await page.createCDPSession();
        await contrast.send("Emulation.setEmulatedMedia", {
          features: [{ name: "prefers-contrast", value: "more" }],
        });
        assert.equal(
          await page.$eval(".portal-widget-wallpaper", (node) => getComputedStyle(node).display),
          "none",
        );
        assert.equal(
          await page.$eval(".portal-page-heading h1", (node) => getComputedStyle(node).color),
          "rgb(19, 44, 66)",
        );
        await contrast.send("Emulation.setEmulatedMedia", { features: [] });
        await contrast.detach();
        await switchWorkflow(page, "Homework");
        assert.equal((await scene(page)).wallpaper, "light");
        await verifySeams(page);
      }
      await page.click(back);
      await settled(page);
      assert.equal(
        await page.$eval(".portal-app-frame", (node) => node.hasAttribute("data-widget-wallpaper")),
        false,
      );
      assert.equal(await page.$$(".portal-widget-wallpaper").then((nodes) => nodes.length), 0);
    }
    console.log("  all six launchers: source tint retained, dismissal cleans up material");

    const cdp = await page.createCDPSession();
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
    });
    assert.equal(
      await page.$eval(".student-workspace", (node) => getComputedStyle(node, "::before").display),
      "none",
    );
    await page.click(widget);
    await page.waitForSelector('[data-widget-transition="open"]');
    assert.equal(
      await page.$eval(".portal-app-snapshots", (node) => getComputedStyle(node).backgroundColor),
      "rgb(243, 246, 250)",
    );
    await settled(page);
    await page.click(back);
    await settled(page);
    assert.equal(await page.$eval("#portal-content", (node) => node.style.cssText), "");
    assert.deepEqual(errors, []);
    await context.close();
  }
  for (const role of ["teacher", "admin"]) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.setBypassServiceWorker(true);
    await page.evaluateOnNewDocument(
      ({ role, origin }) => {
        if (location.origin !== origin) return;
        localStorage.setItem("aura-preview-session", role);
        localStorage.setItem("gou-locale", "en");
      },
      { role, origin: new URL(origin).origin },
    );
    await page.goto(`${origin}/portal`, { waitUntil: "networkidle0" });
    await page.click('#portal-content [data-widget-open="payments"]');
    await settled(page);
    const expected = await scene(page);
    await page.click(back);
    await settled(page);
    await sidebar(page, "Payments");
    assert.deepEqual(await scene(page), expected);
    await switchWorkflow(page, role === "admin" ? "Cohort management" : "Cohorts");
    await page.click(back);
    await settled(page);
    console.log(`  ${role}: menu launches match Payments and class-management widgets`);
    await context.close();
  }
} finally {
  await browser.close();
}
