// Build with build:yandex first. Preview accounts and intercepted APIs avoid live data.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
const socket = createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [".output/server/index.mjs"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", NODE_ENV: "production" },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (data) => {
  serverLog += data;
});
server.stderr.on("data", (data) => {
  serverLog += data;
});
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-pwa-startup";
mkdirSync(output, { recursive: true });
let browser;
try {
  // Probe TCP rather than an app route to retain the first SSR request's cold timing.
  for (let attempt = 0; attempt < 150; attempt++) {
    const ready = await new Promise((resolve) => {
      const probe = createServer();
      probe.once("error", () => resolve(true));
      probe.listen(port, "127.0.0.1", () => probe.close(() => resolve(false)));
    });
    if (ready) break;
    if (server.exitCode !== null) throw new Error(serverLog);
    if (attempt === 149) throw new Error(`Test server did not start: ${serverLog}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const timings = [];
  for (let sample = 0; sample < 4; sample++) {
    const start = performance.now();
    const response = await fetch(`${origin}/portal`);
    const ttfb = performance.now() - start;
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Opening your learning center/);
    timings.push({ sample: sample === 0 ? "cold" : "warm", ttfbMs: Math.round(ttfb) });
  }
  console.log("Local production HTML timing (no internet latency):", timings);

  browser = await chromium.launch({
    executablePath:
      process.env.AURA_CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  // A failed app stylesheet and disabled JavaScript must still leave a usable launch screen.
  const bare = await browser.newContext({
    ...devices["iPhone 13"],
    javaScriptEnabled: false,
    reducedMotion: "reduce",
  });
  await bare.route("**/*.css", (route) => route.abort());
  const barePage = await bare.newPage();
  await barePage.goto(`${origin}/portal`);
  await barePage.getByRole("status").waitFor({ state: "visible" });
  assert.equal(
    await barePage
      .locator(".aura-startup-spinner")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.equal(
    await barePage.locator(".aura-startup").evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgb(243, 246, 250)",
  );
  assert.ok(await barePage.locator("html").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await barePage.screenshot({ path: `${output}/startup-without-css-or-js.png` });
  await bare.close();

  for (const role of ["student", "teacher"]) {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    await context.routeWebSocket("**", (ws) => ws.close());
    if (backend)
      await context.route(`${backend}/**`, (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: "[]",
        }),
      );
    await context.addInitScript((role) => {
      localStorage.setItem("aura-preview-session", role);
      localStorage.setItem("gou-locale", "ru");
    }, role);
    const page = await context.newPage();
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => requests.push(request.url()));
    await page.goto(`${origin}/portal`);
    await page.getByRole("button", { name: "Ваш аккаунт", exact: true }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(errors, []);
    assert.ok(!requests.some((url) => /fonts\.(googleapis|gstatic)\.com/.test(url)));
    assert.ok(requests.some((url) => url.startsWith(origin) && url.includes(".woff2")));
    const otherDashboard = role === "student" ? "StaffPortal" : "StudentPortal";
    assert.ok(
      !requests.some((url) => url.includes(otherDashboard)),
      "Only load the user's dashboard",
    );
    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      return {
        ttfbMs: Math.round(nav.responseStart - nav.startTime),
        firstPaintMs: Math.round(performance.getEntriesByName("first-paint")[0]?.startTime ?? 0),
        firstContentfulPaintMs: Math.round(
          performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
        ),
      };
    });
    console.log(`${role} mobile startup:`, metrics);
    await page.screenshot({ path: `${output}/${role}-portal.png` });
    await context.close();
  }
  console.log(
    "PWA startup passed: SSR fallback, missing CSS/JS, reduced motion, local fonts, student/staff startup.",
  );
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
