// Production wallpaper selection and Cache Storage survival across a browser restart.
// Uses a local preview account; it does not install an app or contact real accounts.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import puppeteer from "puppeteer";

const worker = readFileSync(".output/public/sw.js", "utf8");
assert.ok(!worker.includes("__AURA_VERSION__"), "Build the Yandex production bundle first");
const assets = ["desktop", "mobile"].map((kind) => {
  const file = readdirSync(".output/public/assets").find((name) =>
    new RegExp(`^student-waves-${kind}-.*\\.avif$`).test(name),
  );
  assert.ok(file, `${kind} wallpaper was emitted by Vite`);
  const path = `/assets/${file}`;
  assert.ok(worker.includes(JSON.stringify(path)), `${kind} is in the release cache allowlist`);
  const bytes = readFileSync(`.output/public${path}`);
  return {
    kind,
    path,
    bytes: bytes.length,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
});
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
server.stdout.on("data", (value) => (serverLog += value));
server.stderr.on("data", (value) => (serverLog += value));
const profile = mkdtempSync(join(tmpdir(), "aura-wallpaper-pwa-"));
const launch = () =>
  puppeteer.launch({
    executablePath:
      process.env.AURA_CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    userDataDir: profile,
  });
let browser;
try {
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      if ((await fetch(`${origin}/offline.html`)).ok) break;
    } catch {}
    if (server.exitCode !== null || attempt === 149) throw new Error(serverLog);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  browser = await launch();
  let page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.goto(`${origin}/offline.html`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    localStorage.setItem("aura-preview-session", "student");
    localStorage.setItem("gou-locale", "en");
  });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  const measurements = [];
  for (const [width, height, deviceScaleFactor] of [
    [1920, 1080, 1],
    [2560, 1440, 1],
    [1440, 900, 2],
    [1024, 768, 1],
    [1023, 768, 1],
    [390, 844, 3],
    [844, 390, 2],
  ]) {
    await page.setViewport({ width, height, deviceScaleFactor });
    await page.goto(`${origin}/portal`);
    await page.waitForSelector(".student-workspace");
    const actual = await page.$eval(".student-workspace", async (shell) => {
      const style = getComputedStyle(shell, "::before");
      const image = new Image();
      image.src = style.backgroundImage.match(/url\("?([^"\)]+)"?\)/)[1];
      await image.decode();
      return {
        path: new URL(image.src).pathname,
        sourceWidth: image.naturalWidth,
        sourceHeight: image.naturalHeight,
        width: parseFloat(style.width),
        height: parseFloat(style.height),
        backgroundSize: style.backgroundSize,
      };
    });
    const expected = assets.find((asset) => asset.kind === (width < 1024 ? "mobile" : "desktop"));
    assert.equal(actual.path, expected.path, `${width}px selects the expected artwork`);
    assert.equal(actual.backgroundSize, "cover");
    assert.ok(Math.abs(actual.width - width * 1.1) < 1, "Wallpaper is 10% wider than the viewport");
    assert.ok(
      Math.abs(actual.height - height * 1.1) < 1,
      "Wallpaper is 10% taller than the viewport",
    );
    const scale = Math.max(actual.width / actual.sourceWidth, actual.height / actual.sourceHeight);
    const normalScale = Math.max(width / actual.sourceWidth, height / actual.sourceHeight);
    assert.ok(Math.abs(scale / normalScale - 1.1) < 0.001, "Artwork enlargement is exactly 10%");
    measurements.push({
      viewport: `${width}x${height}@${deviceScaleFactor}`,
      source: `${actual.sourceWidth}x${actual.sourceHeight}`,
      enlargementPercent: Math.round((scale / normalScale - 1) * 1000) / 10,
      sourceToScreenScale: Math.round(scale * deviceScaleFactor * 100) / 100,
    });
    await page.waitForFunction(
      async (path) => Boolean(await caches.match(path)),
      {},
      expected.path,
    );
  }

  // Closing Chrome flushes the persistent profile; a new process must read the same cache.
  await browser.close();
  // Stop the origin itself: page-level offline emulation does not reliably
  // disconnect a worker's navigation-preload request after a process restart.
  await new Promise((resolve) => {
    server.once("exit", resolve);
    server.kill("SIGTERM");
  });
  browser = await launch();
  page = await browser.newPage();
  await page.setCacheEnabled(false);
  await page.goto(`${origin}/portal`);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  assert.ok(await page.$("#retry"), "Offline navigation still uses the public reconnect screen");
  for (const asset of assets) {
    const result = await page.evaluate(async (path) => {
      const response = await fetch(path);
      const bytes = await response.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const image = new Image();
      image.src = path;
      await image.decode();
      return {
        status: response.status,
        bytes: bytes.byteLength,
        hash: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(
          "",
        ),
      };
    }, asset.path);
    assert.deepEqual(result, { status: 200, bytes: asset.bytes, hash: asset.hash });
  }
  const cachedPaths = await page.evaluate(async () => {
    const paths = [];
    for (const key of await caches.keys())
      for (const request of await (await caches.open(key)).keys())
        paths.push(new URL(request.url).pathname);
    return paths;
  });
  assert.ok(!cachedPaths.some((path) => /^\/(?:portal|login|rest|auth)(?:\/|$)/.test(path)));
  console.table(measurements);
  console.log(
    "Both wallpapers decode and survive a full browser restart offline, byte-for-byte, with HTTP cache disabled. Private pages remain uncached. Physical installed-PWA behavior was not exercised.",
  );
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  rmSync(profile, { recursive: true, force: true });
}
