// Run sequentially against two standalone production builds. Defaults: 3 runs
// per page/device/version. Raw HTML/JSON reports stay outside the repository.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer";
import lighthouse, { desktopConfig } from "lighthouse";
import {
  backend,
  createFixture,
  fixtureHeaders,
  session,
  storageKey,
  studentId,
} from "./glisse-browser-fixture.mjs";

const output = process.env.AURA_COMPARE_OUTPUT || "/tmp/aura-glisse-comparison";
const runs = Number(process.env.AURA_COMPARE_RUNS || 3);
const locale = process.env.AURA_COMPARE_LOCALE || "en";
assert.ok(["en", "ru", "zh"].includes(locale));
assert.ok(Number.isInteger(runs) && runs >= 1 && runs <= 5);
const versions = [
  { name: "before", origin: process.env.AURA_BEFORE_URL || "http://127.0.0.1:4171" },
  { name: "after", origin: process.env.AURA_AFTER_URL || "http://127.0.0.1:4172" },
];
const pages = (process.env.AURA_COMPARE_PAGES || "/login,/portal,/portal?view=performance").split(
  ",",
);
const devices = (process.env.AURA_COMPARE_DEVICES || "mobile,desktop").split(",");
assert.ok(devices.every((device) => ["mobile", "desktop"].includes(device)));
mkdirSync(output, { recursive: true });
const results = [];
const chromePath =
  process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  // Alternate version order on each repetition to reduce order/temperature bias.
  for (const device of devices)
    for (const path of pages)
      for (let run = 0; run < runs; run++)
        for (const version of run % 2 ? [...versions].reverse() : versions) {
          const context = await browser.createBrowserContext();
          const page = await context.newPage();
          await page.setBypassServiceWorker(true);
          const fixture = createFixture();
          const errors = [];
          page.on("pageerror", (error) => errors.push(error.message));
          await page.setRequestInterception(true);
          page.on("request", async (request) => {
            if (request.isInterceptResolutionHandled()) return;
            if (!request.url().startsWith(backend)) return request.continue();
            const body = request.postData();
            const response = fixture.respond(
              request.url(),
              request.method(),
              body ? JSON.parse(body) : undefined,
            );
            return request.respond({
              status: 200,
              headers: fixtureHeaders(response.count),
              body: JSON.stringify(response.body),
            });
          });
          await page.evaluateOnNewDocument(
            (key, value, origin, locale, authenticated, dismissInstall, studentId) => {
              if (location.origin !== origin) return;
              localStorage.setItem("gou-locale", locale);
              if (authenticated) localStorage.setItem(key, JSON.stringify(value));
              if (dismissInstall)
                localStorage.setItem(`aura-install-invitation:${studentId}`, "never");
            },
            storageKey,
            session,
            version.origin,
            locale,
            path.startsWith("/portal"),
            process.env.AURA_COMPARE_DISMISS_INSTALL === "1",
            studentId,
          );
          const url = `${version.origin}${path}`;
          const { lhr, report, artifacts } = await lighthouse(
            url,
            {
              logLevel: "error",
              output: ["json", "html"],
              disableStorageReset: true,
              onlyCategories: [
                "performance",
                "accessibility",
                "best-practices",
                ...(path === "/login" ? ["seo"] : []),
              ],
            },
            device === "desktop" ? desktopConfig : undefined,
            page,
          );
          assert.equal(lhr.runtimeError, undefined, lhr.runtimeError?.message);
          assert.equal(
            new URL(lhr.finalDisplayedUrl).pathname,
            new URL(url).pathname,
            "Reject redirected audit results",
          );
          if (path.startsWith("/portal")) {
            assert.ok(
              await page.$(".student-workspace"),
              "The audit must measure the student workspace",
            );
            assert.ok(
              fixture.calls.some((call) => call.path === "/functions/v1/course-platform"),
              "The audit must load student data",
            );
          }
          assert.deepEqual(errors, [], "No runtime errors during the audit");
          const metrics = Object.fromEntries(
            [
              "first-contentful-paint",
              "largest-contentful-paint",
              "speed-index",
              "total-blocking-time",
              "cumulative-layout-shift",
              "interactive",
            ].map((id) => [id, lhr.audits[id]?.numericValue]),
          );
          const scripts = lhr.audits["network-requests"].details.items.filter(
            (item) => item.resourceType === "Script" && item.url.startsWith(version.origin),
          );
          const row = {
            version: version.name,
            locale,
            device,
            path,
            run: run + 1,
            scores: Object.fromEntries(
              Object.entries(lhr.categories).map(([id, category]) => [
                id,
                Math.round(category.score * 100),
              ]),
            ),
            metrics,
            scriptBytes: scripts.reduce((sum, item) => sum + (item.resourceSize || 0), 0),
            scriptTransferBytes: scripts.reduce((sum, item) => sum + (item.transferSize || 0), 0),
            warnings: lhr.runWarnings,
            failedAudits: Object.values(lhr.audits)
              .filter(
                (audit) =>
                  audit.score !== null &&
                  audit.score < 1 &&
                  audit.details &&
                  [
                    "color-contrast",
                    "button-name",
                    "aria-valid-attr-value",
                    "errors-in-console",
                    "image-aspect-ratio",
                  ].includes(audit.id),
              )
              .map((audit) => ({ id: audit.id, title: audit.title, details: audit.details })),
          };
          results.push(row);
          const name = `${version.name}-${device}-${path.includes("performance") ? "performance" : path.slice(1)}-${run + 1}`;
          writeFileSync(join(output, `${name}.json`), report[0]);
          writeFileSync(join(output, `${name}.html`), report[1]);
          if (process.env.AURA_COMPARE_SAVE_TRACES === "1") {
            writeFileSync(join(output, `${name}.trace.json`), JSON.stringify(artifacts.Trace));
            writeFileSync(
              join(output, `${name}.devtoolslog.json`),
              JSON.stringify(artifacts.DevtoolsLog),
            );
          }
          writeFileSync(
            join(output, "runs.json"),
            JSON.stringify(
              {
                chrome: await browser.version(),
                lighthouse: JSON.parse(
                  readFileSync(new URL("../node_modules/lighthouse/package.json", import.meta.url)),
                ).version,
                runs: results,
              },
              null,
              2,
            ),
          );
          console.log(
            `${name}: ${JSON.stringify(row.scores)} LCP=${Math.round(metrics["largest-contentful-paint"])}ms TBT=${Math.round(metrics["total-blocking-time"])}ms`,
          );
          await context.close();
        }
} finally {
  await browser.close();
}
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const summary = versions.flatMap((version) =>
  devices.flatMap((device) =>
    pages.map((path) => {
      const matched = results.filter(
        (row) => row.version === version.name && row.device === device && row.path === path,
      );
      return {
        version: version.name,
        device,
        path,
        runs: matched.length,
        scores: Object.fromEntries(
          Object.keys(matched[0].scores).map((key) => [
            key,
            median(matched.map((row) => row.scores[key])),
          ]),
        ),
        metrics: Object.fromEntries(
          Object.keys(matched[0].metrics).map((key) => [
            key,
            median(matched.map((row) => row.metrics[key])),
          ]),
        ),
        scriptBytes: median(matched.map((row) => row.scriptBytes)),
        scriptTransferBytes: median(matched.map((row) => row.scriptTransferBytes)),
      };
    }),
  ),
);
writeFileSync(join(output, "summary.json"), JSON.stringify(summary, null, 2));
console.log(`Saved ${results.length} reports to ${output}`);
