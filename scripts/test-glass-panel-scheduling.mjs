// Production fixture: measure actual worker requests, then exercise scroll/resize.
import assert from "node:assert/strict";
import puppeteer from "puppeteer";
import {
  backend,
  createFixture,
  fixtureHeaders,
  session,
  storageKey,
  studentId,
} from "./glisse-browser-fixture.mjs";

const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:4172";
const baseline = process.env.AURA_SCHEDULING_BASELINE === "1";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const results = [];
try {
  for (const width of [390, 320, 1440]) {
    for (const withoutObserver of [false, true]) {
      const context = await browser.createBrowserContext();
      try {
        const page = await context.newPage();
        await page.setViewport({ width, height: 844, deviceScaleFactor: 2, isMobile: width < 500 });
        await page.emulateCPUThrottling(4);
        const fixture = createFixture();
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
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
          ({ origin, storageKey, session, studentId, withoutObserver }) => {
            if (location.origin !== origin) return;
            localStorage.setItem(storageKey, JSON.stringify(session));
            localStorage.setItem("gou-locale", "en");
            localStorage.setItem("aura-portal-appearance", "glass");
            localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
            if (withoutObserver) window.IntersectionObserver = undefined;
            window.panelRequests = [];
            const post = Worker.prototype.postMessage;
            Worker.prototype.postMessage = function (message, ...rest) {
              if (message.width && message.height) window.panelRequests.push(message);
              return post.call(this, message, ...rest);
            };
          },
          { origin, storageKey, session, studentId, withoutObserver },
        );
        await page.goto(`${origin}/portal`);
        await page.waitForSelector('[data-widget-open="homework"]');
        await page.waitForFunction(
          () => document.querySelectorAll(".overview-widget-material.lg-glass").length === 6,
        );
        await page.waitForFunction(
          () => !document.querySelector('.widget-cover, [data-resizing="true"]'),
        );
        await new Promise((resolve) => setTimeout(resolve, 1800));
        const initial = await page.evaluate(() => ({
          requests: window.panelRequests.length,
          pixels: window.panelRequests.reduce(
            (sum, item) => sum + item.width * item.height * item.density ** 2,
            0,
          ),
          ready: [...document.querySelectorAll(".overview-widget-material")].filter(
            (node) => node.dataset.materialReady === "true",
          ).length,
          distant: [...document.querySelectorAll(".overview-widget-material")]
            .filter((node) => node.getBoundingClientRect().top > innerHeight + 150)
            .map((node) => node.dataset.materialReady),
        }));
        if (!baseline && !withoutObserver && width < 500) {
          if (width === 320) assert.ok(initial.distant.length > 0);
          assert.ok(
            initial.distant.every((value) => value === "false"),
            "Distant panels must not rasterize at startup",
          );
        }
        if (withoutObserver)
          assert.equal(initial.ready, 6, "Missing observer retains eager rendering");
        for (let index = 0; index < 6; index++) {
          await page.evaluate(
            (index) =>
              document
                .querySelectorAll(".overview-widget-material")
                [index].scrollIntoView({ block: "center" }),
            index,
          );
          await page.waitForFunction(
            (index) =>
              document.querySelectorAll(".overview-widget-material")[index].dataset
                .materialReady === "true",
            {},
            index,
          );
        }
        await page.setViewport({ width: width + 40, height: 844, deviceScaleFactor: 2 });
        await new Promise((resolve) => setTimeout(resolve, 500));
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForFunction(() => {
          const node = document.querySelector(".overview-widget-material");
          const id = /#([^\"]+)/.exec(node.style.getPropertyValue("--lg-filter"))?.[1];
          const filter = document.getElementById(id);
          return (
            filter &&
            Number(filter.getAttribute("width")) === node.offsetWidth &&
            Number(filter.getAttribute("height")) === node.offsetHeight
          );
        });
        assert.deepEqual(errors, []);
        results.push({ width, withoutObserver, ...initial });
      } finally {
        await context.close();
      }
    }
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
