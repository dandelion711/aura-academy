// Production fixture: verify offscreen deferral on startup, then exercise scroll/resize.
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
          },
          { origin, storageKey, session, studentId, withoutObserver },
        );
        await page.goto(`${origin}/portal`);
        await page.waitForSelector('[data-widget-open="homework"]');
        await page.waitForFunction(
          () => document.querySelectorAll(".overview-widget-material").length === 6,
        );
        await page.waitForFunction(
          () => !document.querySelector('.widget-cover, [data-resizing="true"]'),
        );
        await page.waitForSelector(".aura-menu-language .lg-button[data-rim]");
        const initial = await page.evaluate(() => {
          const nodes = [...document.querySelectorAll(".overview-widget-material")];
          return {
            widgets: nodes.length,
            lgWidgets: document.querySelectorAll(".overview-widget-material.lg-glass").length,
            filters: nodes.map((node) => getComputedStyle(node).backdropFilter),
            chromeRim: Boolean(document.querySelector(".aura-menu-language .lg-button[data-rim]")),
          };
        });
        assert.equal(initial.widgets, 6);
        assert.equal(initial.lgWidgets, 0);
        assert.equal(initial.chromeRim, true);
        for (const filter of initial.filters) {
          assert.match(filter, /blur\((?:6|8)px\)/);
          assert.ok(!filter.includes("url("), `expected lightweight blur, got ${filter}`);
        }
        await page.setViewport({ width: width + 40, height: 844, deviceScaleFactor: 2 });
        await new Promise((resolve) => setTimeout(resolve, 400));
        assert.equal(
          await page.evaluate(
            () => document.querySelectorAll(".overview-widget-material.lg-glass").length,
          ),
          0,
        );
        assert.deepEqual(errors, []);
        results.push({
          width,
          withoutObserver,
          widgets: initial.widgets,
          lgWidgets: initial.lgWidgets,
        });
      } finally {
        await context.close();
      }
    }
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
