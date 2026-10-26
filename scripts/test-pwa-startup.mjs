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
  assert.match(
    await barePage
      .locator(".aura-startup-backdrop")
      .evaluate((el) => getComputedStyle(el).backgroundImage),
    /radial-gradient\(.*rgb\(243, 246, 250\)/,
  );
  assert.ok(await barePage.locator("html").evaluate((el) => el.scrollWidth <= el.clientWidth));
  assert.ok(
    await barePage
      .locator(".unlock-shine-light")
      .evaluateAll((nodes) => nodes.every((el) => getComputedStyle(el).animationName === "none")),
    "Reduced motion keeps the glowing rim stationary",
  );
  await barePage.screenshot({ path: `${output}/startup-without-css-or-js.png` });
  await bare.close();

  for (const { role, path } of [
    { role: "student", path: "/" },
    { role: "student", path: "/portal" },
    { role: "teacher", path: "/" },
    { role: "teacher", path: "/portal" },
  ]) {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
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
    let releaseScripts;
    let releaseDashboard;
    let dashboardRequested;
    const scriptsGate = new Promise((resolve) => (releaseScripts = resolve));
    const dashboardGate = new Promise((resolve) => (releaseDashboard = resolve));
    const dashboardRequest = new Promise((resolve) => (dashboardRequested = resolve));
    const dashboardName = role === "student" ? "StudentPortal" : "StaffPortal";
    await page.route("**/assets/*.js", async (route) => {
      if (route.request().url().includes(dashboardName)) {
        dashboardRequested();
        await dashboardGate;
      } else {
        await scriptsGate;
      }
      await route.continue();
    });
    const errors = [];
    const requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (request) => requests.push(request.url()));
    await page.goto(`${origin}${path}`, { waitUntil: "commit" });
    await page.locator(".unlock-shine-border > .unlock-shine-light").waitFor();
    await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll(".aura-startup .unlock-shine-light"));
      window.__startupGlow = nodes.map((node) => ({ node, animation: node.getAnimations()[0] }));
    });
    await page.waitForTimeout(250);
    const before = await page.evaluate(() =>
      window.__startupGlow.map(({ animation }) => animation.currentTime),
    );
    releaseScripts();
    await Promise.race([
      dashboardRequest,
      page.waitForTimeout(30_000).then(() => {
        throw new Error(
          `Dashboard was not requested for ${role} from ${path}: ${errors.join("; ")}`,
        );
      }),
    ]);
    // Authentication and locale have updated, but the dashboard is still downloading.
    await page.waitForTimeout(250);
    const continuity = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll(".aura-startup .unlock-shine-light"));
      return window.__startupGlow.map(({ node, animation }, index) => ({
        sameNode: nodes[index] === node && node.isConnected,
        sameAnimation: node.getAnimations()[0] === animation,
        time: animation.currentTime,
        running: animation.playState === "running",
      }));
    });
    assert.equal(continuity.length, 3, "All rim and halo layers are monitored");
    continuity.forEach((layer, index) => {
      assert.ok(
        layer.sameNode,
        `The server-rendered glow survives authentication and navigation from ${path}`,
      );
      assert.ok(layer.sameAnimation, "The glow's animation timeline is never recreated");
      assert.ok(
        layer.running && layer.time > before[index],
        "The glow keeps moving during loading",
      );
    });
    assert.equal(await page.locator(".aura-startup").count(), 1, "Only one startup screen exists");
    await page.screenshot({
      path: `${output}/${role}-${path === "/" ? "entry" : "direct"}-startup-continuity.png`,
    });
    releaseDashboard();
    await page.locator('.aura-startup[data-state="ready"]').waitFor();
    const revealContinuity = await page.evaluate(() =>
      window.__startupGlow.map(({ node, animation }) => ({
        connected: node.isConnected,
        sameAnimation: node.getAnimations()[0] === animation,
        time: animation.currentTime,
      })),
    );
    revealContinuity.forEach((layer, index) => {
      assert.ok(layer.connected && layer.sameAnimation, "The original glow survives the reveal");
      assert.ok(layer.time >= continuity[index].time, "The reveal never rewinds the glow");
    });
    await page.locator(".aura-startup-overlay").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Ваш аккаунт", exact: true }).waitFor();
    assert.equal(
      await page.locator(".aura-startup").count(),
      0,
      "Startup clears when the dashboard commits",
    );
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(errors, []);
    assert.ok(!requests.some((url) => /fonts\.(googleapis|gstatic)\.com/.test(url)));
    assert.ok(requests.some((url) => url.startsWith(origin) && url.includes(".woff2")));
    // Staff dashboards also import the student dashboard for their student-preview feature.
    if (role === "student") {
      assert.ok(
        !requests.some((url) => url.includes("StaffPortal")),
        "Student startup does not download the staff dashboard",
      );
    }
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
    console.log(`${role} mobile startup from ${path}:`, metrics);
    await page.screenshot({
      path: `${output}/${role}-${path === "/" ? "entry" : "direct"}-portal.png`,
    });
    await context.close();
  }
  console.log(
    "PWA startup passed: SSR fallback, continuous glow through hydration/auth/dashboard loading, missing CSS/JS, reduced motion, local fonts, student/staff startup.",
  );
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
