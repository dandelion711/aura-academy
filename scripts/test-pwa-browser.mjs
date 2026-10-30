// Test the production worker against a local server; no live writes or push sends.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const bundle = readFileSync(".output/public/sw.js", "utf8");
assert.ok(!bundle.includes("__AURA_VERSION__"), "Build the Yandex production bundle first");
const portSocket = createTcpServer();
await new Promise((resolve) => portSocket.listen(0, "127.0.0.1", resolve));
const upstreamPort = portSocket.address().port;
await new Promise((resolve) => portSocket.close(resolve));
const server = spawn(process.execPath, [".output/server/index.mjs"], {
  env: { ...process.env, PORT: String(upstreamPort), HOST: "127.0.0.1", NODE_ENV: "production" },
  stdio: ["ignore", "pipe", "pipe"],
});
let serverLog = "";
server.stdout.on("data", (data) => {
  serverLog += data;
});
server.stderr.on("data", (data) => {
  serverLog += data;
});
let revision = 1;
const proxy = createServer(async (request, response) => {
  try {
    if (request.url === "/sw.js") {
      response.writeHead(200, {
        "Content-Type": "application/javascript",
        "Cache-Control": "no-store",
      });
      response.end(
        bundle.replace(
          /const VERSION = "[a-z0-9]+";/,
          `const VERSION = "browser-test-${revision}";`,
        ),
      );
      return;
    }
    const upstream = await fetch(`http://127.0.0.1:${upstreamPort}${request.url}`, {
      redirect: "manual",
    });
    response.writeHead(upstream.status, {
      ...Object.fromEntries(
        [...upstream.headers].filter(
          ([key]) => !["content-encoding", "content-length", "transfer-encoding"].includes(key),
        ),
      ),
      "X-Aura-Test-Revision": String(revision),
    });
    response.end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    response.writeHead(502);
    response.end("Test upstream unavailable");
  }
});
let browser;
try {
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      if ((await fetch(`http://127.0.0.1:${upstreamPort}/login`)).ok) break;
    } catch {}
    if (server.exitCode !== null) throw new Error(serverLog);
    if (attempt === 149) throw new Error(`Test server did not start: ${serverLog}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  // Inspect real Nitro responses before the test proxy supplies changed releases.
  const actualWorker = await fetch(`http://127.0.0.1:${upstreamPort}/sw.js`);
  assert.equal(actualWorker.status, 200);
  assert.match(actualWorker.headers.get("content-type"), /javascript/);
  assert.equal(actualWorker.headers.get("cache-control"), "no-cache");
  assert.equal(actualWorker.headers.get("service-worker-allowed"), "/");
  const origin = `http://127.0.0.1:${proxy.address().port}`;
  browser = await chromium.launch({
    executablePath:
      process.env.AURA_CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  const context = await browser.newContext({ ...devices["Pixel 7"], serviceWorkers: "allow" });
  await context.addInitScript(() => {
    localStorage.setItem("aura-preview-session", "student");
    // English selectors must not depend on the machine's detected language.
    localStorage.setItem("gou-locale", "en");
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Seed a genuine earlier cache before the current worker creates its cache.
  await page.goto(`${origin}/offline.html`);
  await page.evaluate(async () => {
    const cache = await caches.open("aura-public-prior-regression");
    await cache.put(
      "/manifest.webmanifest",
      new Response(JSON.stringify({ name: "Obsolete cached manifest" }), {
        headers: { "Content-Type": "application/manifest+json" },
      }),
    );
    await cache.put(
      "/assets/retained-regression.js",
      new Response("/* earlier-release chunk */", {
        headers: { "Content-Type": "application/javascript" },
      }),
    );
  });
  await page.goto(`${origin}/portal`);
  await page.getByRole("button", { name: "Your account" }).waitFor();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  assert.equal(
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return (await registration.navigationPreload?.getState())?.enabled;
    }),
    true,
    "Supported browsers enable navigation preload",
  );
  const startupImage = await page.evaluate(async () => {
    const image = document.querySelector("img[src*='/assets/']");
    const url = image.currentSrc || image.src;
    await fetch(url);
    return url;
  });
  const cachedRelease = await page.evaluate(async () => ({
    manifest: await (await fetch("/manifest.webmanifest")).json(),
    retained: await (await fetch("/assets/retained-regression.js")).text(),
  }));
  assert.equal(cachedRelease.manifest.name, "Aura Academy");
  assert.equal(cachedRelease.retained, "/* earlier-release chunk */");
  const manifestResponse = await context.request.get(`${origin}/manifest.webmanifest`);
  assert.equal(manifestResponse.status(), 200);
  assert.match(manifestResponse.headers()["content-type"], /json|manifest/);
  const manifest = await manifestResponse.json();
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/portal");
  for (const icon of manifest.icons)
    assert.equal((await context.request.get(origin + icon.src)).status(), 200);
  assert.equal(
    await page.locator('link[rel="manifest"]').getAttribute("href"),
    "/manifest.webmanifest",
  );
  assert.match(
    await page.locator('meta[name="viewport"]').getAttribute("content"),
    /viewport-fit=cover/,
  );
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /App settings/ })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("heading", { name: "App settings" }).waitFor();
  await dialog.getByText("Sign in with your school account to enable notifications.").waitFor();
  await page.getByRole("menu").waitFor({ state: "hidden" });
  await dialog.evaluate(async (el) => {
    await Promise.all(
      el.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => {})),
    );
  });
  assert.ok(await dialog.evaluate((el) => el.getBoundingClientRect().width <= innerWidth - 20));
  await page.screenshot({ path: "/tmp/aura-pwa-android.png" });
  await dialog.getByRole("button", { name: "Close", exact: true }).click();

  // Dismissed native prompts are consumed, leaving useful manual steps.
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(event);
  });
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  await dialog.getByRole("button", { name: /App settings/ }).click();
  await dialog.getByRole("button", { name: "Install Aura", exact: true }).click();
  await dialog.getByRole("list", { name: "Installation steps" }).waitFor();
  assert.equal(await dialog.getByRole("button", { name: "Install Aura", exact: true }).count(), 0);
  await dialog.getByText("Don’t see an install option?", { exact: true }).click();
  await dialog.getByText(/^Check your app icons first\./).waitFor();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();

  // Native install event lifecycle, with a controlled OS dialog stand-in.
  await page.goto(`${origin}/certificates`);
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor();
  assert.equal(await page.locator(".pwa-settings-entry").count(), 0);
  await page.evaluate(() => {
    window.testInstallCalls = 0;
    const event = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(event, {
      prompt: async () => {
        window.testInstallCalls++;
      },
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /App settings/ })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Install Aura", exact: true }).click();
  assert.equal(await page.evaluate(() => window.testInstallCalls), 1);
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await page.getByRole("button", { name: "Settings", exact: true }).waitFor();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await dialog.getByRole("button", { name: /App settings/ }).click();
  await dialog.getByRole("heading", { name: "Aura is installed", exact: true }).waitFor();
  assert.equal(await dialog.getByRole("list", { name: "Installation steps" }).count(), 0);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();

  // Controlled public images remain available without the HTTP cache or network.
  await context.setOffline(true);
  assert.equal(await page.evaluate(async (url) => (await fetch(url)).status, startupImage), 200);
  await context.setOffline(false);

  // Network transitions do not reload the page or discard in-memory work.
  await context.setOffline(true);
  await page.getByText("You’re offline. Changes need a connection.").waitFor();
  await page.goto(`${origin}/portal?view=homework`).catch(() => {});
  await page.getByRole("heading", { name: "You’re offline" }).waitFor();
  assert.equal(new URL(page.url()).search, "?view=homework");
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByText("A connection is still unavailable.").waitFor();
  await context.setOffline(false);
  await page.getByText("Connection restored. You can try again.").waitFor();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByRole("button", { name: "Your account" }).waitFor();
  const cached = await page.evaluate(async () => {
    const urls = [];
    for (const name of await caches.keys())
      for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
    return urls;
  });
  assert.ok(cached.some((url) => url.endsWith("/offline.html")));
  assert.ok(
    !cached.some((url) =>
      /^\/(?:portal|login)(?:\/|$)|^\/(?:rest|auth)\//.test(new URL(url).pathname),
    ),
    "No private routes or APIs may be cached",
  );

  // The worker filters payloads and untrusted deep links, and notifies an open tab.
  const worker = context.serviceWorkers()[0];
  const push = await worker.evaluate(async () => {
    const notices = [];
    Object.defineProperty(self.registration, "showNotification", {
      value: async (title, options) => {
        notices.push({ title, ...options });
      },
      configurable: true,
    });
    Object.defineProperty(self.registration.pushManager, "getSubscription", {
      value: async () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/device" }),
      configurable: true,
    });
    const tasks = [];
    const event = new Event("push");
    Object.assign(event, {
      data: {
        json: () => ({
          endpoint: "https://fcm.googleapis.com/fcm/send/device",
          title: "Private student name",
          body: "Private grade",
          url: "https://evil.test/portal",
          id: "notice-one",
          locale: "ru",
        }),
      },
      waitUntil: (task) => tasks.push(task),
    });
    self.dispatchEvent(event);
    await Promise.all(tasks);
    return notices;
  });
  assert.equal(push[0].body, "Новое уведомление в учебном центре.");
  assert.equal(push[0].data.url, origin + "/portal");
  assert.ok(!JSON.stringify(push).includes("Private"));
  await worker.evaluate(async () => {
    // Synthetic notification clicks have no OS-granted window-focus privilege.
    // Keep real client messaging, with a stand-in only for focus itself.
    const matchClients = self.clients.matchAll.bind(self.clients);
    Object.defineProperty(self.clients, "matchAll", {
      value: async (options) =>
        (await matchClients(options)).map((client) => ({
          url: client.url,
          postMessage: client.postMessage.bind(client),
          focus: async () => {},
        })),
    });
    const tasks = [];
    const event = new Event("notificationclick");
    Object.assign(event, {
      notification: { close() {}, data: { url: "/portal?view=homework" } },
      waitUntil: (task) => tasks.push(task),
    });
    self.dispatchEvent(event);
    await Promise.all(tasks);
  });
  await page.getByRole("dialog").getByRole("heading", { name: "Open notification" }).waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Later", exact: true }).click();

  // A changed release waits silently; a normal reload fetches the latest page.
  await page.evaluate(() => {
    window.unsavedPwaTest = "keep";
  });
  revision = 2;
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration.update();
  });
  await page.waitForFunction(async () =>
    Boolean((await navigator.serviceWorker.getRegistration()).waiting),
  );
  assert.equal(await page.getByRole("button", { name: "Review update" }).count(), 0);
  assert.equal(await page.getByText("An app update is ready.", { exact: true }).count(), 0);
  assert.equal(await page.getByRole("heading", { name: "Update Aura", exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.unsavedPwaTest), "keep");
  await context.setOffline(true);
  await page.getByText("You’re offline. Changes need a connection.").waitFor();
  await context.setOffline(false);
  await page.getByText("You’re offline. Changes need a connection.").waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => window.unsavedPwaTest), "keep");
  const reloadedPage = await page.reload();
  assert.equal(reloadedPage.status(), 200);
  assert.equal(reloadedPage.headers()["x-aura-test-revision"], "2");
  await page.waitForFunction(() => window.unsavedPwaTest === undefined);
  await page.getByRole("button", { name: "Your account" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Review update" }).count(), 0);
  assert.equal(await page.getByText("An app update is ready.", { exact: true }).count(), 0);

  // Installed apps queue updates silently until the next foreground entry.
  await context.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { configurable: true, value: true }),
  );
  await page.evaluate(() => {
    window.dispatchEvent(new Event("appinstalled"));
    window.unsavedPwaTest = "keep";
  });
  revision = 3;
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration()).update();
  });
  await page.waitForFunction(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return Boolean(registration.waiting && !registration.installing);
  });
  assert.equal(await page.getByRole("button", { name: "Review update" }).count(), 0);
  assert.equal(await page.getByText("An app update is ready.", { exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.unsavedPwaTest), "keep");
  // Connectivity recovery alone must not apply a queued update during a session.
  await context.setOffline(true);
  await page.getByText("You’re offline. Changes need a connection.").waitFor();
  await context.setOffline(false);
  await page.getByText("You’re offline. Changes need a connection.").waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => window.unsavedPwaTest), "keep");
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  assert.equal(await page.evaluate(() => window.unsavedPwaTest), "keep");
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction(() => window.unsavedPwaTest === undefined);
  await page.getByRole("button", { name: "Your account" }).waitFor();
  await page.waitForFunction(
    async () =>
      (await caches.keys()).includes("aura-public-browser-test-3") &&
      !(await navigator.serviceWorker.getRegistration()).waiting,
  );

  // A queued worker also activates automatically on a fresh document launch.
  revision = 4;
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration()).update();
  });
  await page.waitForFunction(async () =>
    Boolean((await navigator.serviceWorker.getRegistration()).waiting),
  );
  await page.reload();
  await page.waitForFunction(
    async () =>
      (await caches.keys()).includes("aura-public-browser-test-4") &&
      !(await navigator.serviceWorker.getRegistration()).waiting,
  );
  await page.getByRole("button", { name: "Your account" }).waitFor();
  assert.deepEqual(errors, []);
  await context.close();

  const ios = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "allow" });
  await ios.addInitScript(() => localStorage.setItem("gou-locale", "ru"));
  const iphone = await ios.newPage();
  await iphone.goto(`${origin}/certificates`);
  await iphone.getByRole("button", { name: "Настройки", exact: true }).click();
  await iphone
    .getByRole("dialog")
    .getByRole("button", { name: /Настройки приложения/ })
    .click();
  await iphone
    .getByRole("dialog")
    .getByText("1. Нажмите «Поделиться» в Safari", { exact: true })
    .waitFor();
  await iphone.getByRole("dialog").evaluate(async (el) => {
    await Promise.all(
      el.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => {})),
    );
  });
  assert.equal(
    await iphone.getByRole("list", { name: "Шаги установки" }).getByRole("listitem").count(),
    3,
  );
  assert.ok(await iphone.getByRole("dialog").evaluate((el) => el.scrollWidth <= el.clientWidth));
  await iphone.screenshot({ path: "/tmp/aura-pwa-ios.png" });
  await iphone.getByRole("dialog").getByRole("button", { name: "Закрыть", exact: true }).click();
  await iphone.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await iphone.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await ios.setOffline(true);
  await iphone.reload().catch(() => {});
  await iphone.getByRole("heading", { name: "Нет подключения" }).waitFor();
  assert.equal(await iphone.locator("html").getAttribute("lang"), "ru");
  await ios.close();
  console.log(
    "PWA browser checks passed: Android installation, iOS guidance, Russian offline recovery, private-cache exclusion, safe push navigation, browser updates on reload without prompts and queued installed-app updates.",
  );
} finally {
  await browser?.close();
  proxy.close();
  proxy.closeAllConnections();
  server.kill("SIGTERM");
}
