// Paired production traces with synthetic student data; no live backend writes.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer";
import {
  backend,
  createFixture,
  fixtureHeaders,
  session,
  storageKey,
  studentId,
} from "./glisse-browser-fixture.mjs";

const output = process.env.AURA_COMPARE_OUTPUT || "/tmp/aura-glisse-update-traces";
const runs = Number(process.env.AURA_COMPARE_RUNS || 3);
assert.ok(Number.isInteger(runs) && runs >= 1 && runs <= 5);
const versions = [
  { name: "before", origin: process.env.AURA_BEFORE_URL || "http://127.0.0.1:4171" },
  { name: "after", origin: process.env.AURA_AFTER_URL || "http://127.0.0.1:4172" },
];
const devices = [
  { name: "mobile", width: 390, height: 844, deviceScaleFactor: 2, cpuRate: 4 },
  { name: "desktop", width: 1440, height: 900, deviceScaleFactor: 1, cpuRate: 1 },
];
const scenarios = (process.env.AURA_TRACE_SCENARIOS || "worker,fallback").split(",");
assert.ok(scenarios.every((scenario) => ["worker", "fallback"].includes(scenario)));
mkdirSync(output, { recursive: true });
const results = [];
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  for (const device of devices.filter(
    (device) =>
      !process.env.AURA_TRACE_DEVICES ||
      process.env.AURA_TRACE_DEVICES.split(",").includes(device.name),
  ))
    for (const scenario of scenarios)
      for (let run = 0; run < runs; run++)
        for (const version of run % 2 ? [...versions].reverse() : versions) {
          const context = await browser.createBrowserContext();
          try {
            const page = await context.newPage();
            await page.setViewport(device);
            const cdp = await page.createCDPSession();
            await cdp.send("Network.enable");
            await cdp.send("Network.setBypassServiceWorker", { bypass: true });
            await cdp.send("Emulation.setCPUThrottlingRate", { rate: device.cpuRate });
            const fixture = createFixture();
            const errors = [];
            page.on("pageerror", (error) => errors.push(error.message));
            await page.setRequestInterception(true);
            page.on("request", (request) => {
              if (request.isInterceptResolutionHandled()) return;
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
              ({ origin, session, storageKey, studentId, scenario }) => {
                if (location.origin !== origin) return;
                localStorage.setItem(storageKey, JSON.stringify(session));
                localStorage.setItem("gou-locale", "en");
                localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
                if (scenario === "fallback")
                  Object.defineProperty(window, "Worker", { value: undefined });
                window.__glisseLongTasks = [];
                new PerformanceObserver((list) => {
                  window.__glisseLongTasks.push(
                    ...list
                      .getEntries()
                      .map(({ startTime, duration }) => ({ startTime, duration })),
                  );
                }).observe({ type: "longtask", buffered: true });
              },
              { origin: version.origin, session, storageKey, studentId, scenario },
            );
            const name = `${version.name}-${device.name}-${scenario}-${run + 1}`;
            await page.tracing.start({
              path: join(output, `${name}.trace.json`),
              screenshots: false,
            });
            const start = performance.now();
            await page.goto(`${version.origin}/portal`, { waitUntil: "networkidle0" });
            await page.waitForSelector(
              '.widget-boundary[data-ready="true"] [data-widget-open="homework"]',
            );
            if (scenario === "worker")
              await page.waitForSelector('.overview-widget-material[data-material-ready="true"]');
            await pause(1200);
            assert.ok(fixture.calls.some((call) => call.path === "/functions/v1/course-platform"));
            const startup = await page.evaluate(() => ({
              longTasks: window.__glisseLongTasks,
              workerAvailable: typeof Worker !== "undefined",
              workerPanels: document.querySelectorAll(
                '.overview-widget-material[data-material-ready="true"]',
              ).length,
              fallbackPanels: document.querySelectorAll(".overview-widget-material[data-rim]")
                .length,
            }));
            assert.ok(scenario === "worker" ? startup.workerPanels > 0 : !startup.workerAvailable);
            const startupWallMs = performance.now() - start;
            const segments = [];
            async function measure(label, action) {
              const before = await page.metrics();
              await page.evaluate((label) => {
                performance.mark(`${label}-start`);
                window.__glisseFrames = [];
                window.__glisseSegment = performance.now();
                window.__glisseSampling = true;
                let last;
                const frame = (now) => {
                  if (!window.__glisseSampling) return;
                  if (last !== undefined) window.__glisseFrames.push(now - last);
                  last = now;
                  window.__glisseAnimation = requestAnimationFrame(frame);
                };
                window.__glisseAnimation = requestAnimationFrame(frame);
              }, label);
              await action();
              const sample = await page.evaluate((label) => {
                window.__glisseSampling = false;
                cancelAnimationFrame(window.__glisseAnimation);
                performance.mark(`${label}-end`);
                performance.measure(label, `${label}-start`, `${label}-end`);
                return {
                  elapsedMs: performance.now() - window.__glisseSegment,
                  framesMs: window.__glisseFrames,
                  longTasks: window.__glisseLongTasks.filter(
                    (task) => task.startTime >= window.__glisseSegment,
                  ),
                };
              }, label);
              const after = await page.metrics();
              segments.push({
                label,
                ...sample,
                scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
                taskMs: (after.TaskDuration - before.TaskDuration) * 1000,
                layoutMs: (after.LayoutDuration - before.LayoutDuration) * 1000,
                styleMs: (after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000,
              });
            }
            await measure("menus", async () => {
              for (const selector of [
                'button[aria-label="Language"]',
                'button[aria-label^="Open notifications"]',
                'button[aria-label="Your account"]',
              ]) {
                await page.click(selector);
                await page.waitForSelector('.lg-menu-card[data-phase="open"]');
                await pause(650);
                await page.keyboard.press("Escape");
                await page.waitForSelector(".lg-menu-card", { hidden: true });
                await pause(150);
              }
            });
            await measure("widget-roundtrip", async () => {
              const control = await page.$('#portal-content [data-widget-open="homework"]');
              await control.scrollIntoView();
              await control.click();
              await page.waitForFunction(
                () => new URL(location.href).searchParams.get("view") === "assignments",
              );
              await page.waitForSelector(".portal-app-snapshots", { hidden: true });
              await pause(300);
              await page.click(".portal-overview-back");
              await page.waitForFunction(
                () =>
                  !new URL(location.href).searchParams.get("view") ||
                  new URL(location.href).searchParams.get("view") === "overview",
              );
              await page.waitForSelector(".portal-app-snapshots", { hidden: true });
              await pause(500);
            });
            await page.tracing.stop();
            assert.deepEqual(errors, []);
            const row = {
              version: version.name,
              device: device.name,
              scenario,
              run: run + 1,
              cpuRate: device.cpuRate,
              startupWallMs,
              startup,
              segments,
              heapBytes: (await page.metrics()).JSHeapUsedSize,
            };
            results.push(row);
            writeFileSync(
              join(output, "interactions.json"),
              JSON.stringify({ chrome: await browser.version(), runs: results }, null, 2),
            );
            console.log(
              `${name}: startup long tasks=${startup.longTasks.length}, menu JS=${Math.round(segments[0].scriptMs)}ms, widget JS=${Math.round(segments[1].scriptMs)}ms`,
            );
          } finally {
            await context.close();
          }
        }
} finally {
  await browser.close();
}
console.log(`Saved ${results.length} interaction traces to ${output}`);
