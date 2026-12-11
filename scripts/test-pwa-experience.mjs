// Run against Vite: all account traffic is intercepted; no real permission or push sends.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for intercepted account tests");
const vapid = readFileSync(".env.local", "utf8").match(/^VITE_WEB_PUSH_PUBLIC_KEY=(.+)$/m)?.[1];
assert.ok(vapid, "Test the configured device-notification path");
const profile = {
  id: "10000000-0000-4000-8000-000000000009",
  role: process.env.AURA_TEST_ROLE || "student",
  full_name: "PWA Test Student",
  email: "pwa@example.invalid",
  status: "active",
};
const expiry = Math.floor(Date.now() / 1000) + 3600;
const user = {
  ...profile,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const token =
  [
    { alg: "HS256", typ: "JWT" },
    { sub: user.id, aud: "authenticated", role: "authenticated", exp: expiry },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".") + ".test";
const session = {
  access_token: token,
  refresh_token: "synthetic-pwa-refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: expiry,
  user,
};
const state = {
  revision: 0,
  courses: [],
  plans: [],
  sessions: [],
  enrollments: [],
  terms: [],
  obligations: [],
  events: [],
  rates: [],
  earnings: [],
  resources: [],
  audit: [],
  drafts: [],
  outbox: [],
  closedThrough: null,
};
async function fakeAccount(context) {
  // Guidance tests simulate Apple sign-in preparation. Cookie/security behavior
  // belongs to the handoff tests; these synthetic tokens never reach the server.
  await context.route(`${origin}/api/pwa-handoff`, (route) => {
    const { action } = route.request().postDataJSON();
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        action === "prepare" || action === "status"
          ? { state: "ready", expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() }
          : { state: "missing" },
      ),
    });
  });
  await context.routeWebSocket(`${backend.replace(/^http/, "ws")}/**`, (socket) => socket.close());
  await context.route(`${backend}/**`, (route) => {
    const url = new URL(route.request().url());
    let data = [];
    if (url.pathname === "/rest/v1/rpc/get_web_push_public_key") data = vapid;
    if (url.pathname === "/auth/v1/token") data = session;
    if (url.pathname === "/auth/v1/user") data = user;
    if (url.pathname === "/rest/v1/profiles" && url.searchParams.has("id")) data = profile;
    if (url.pathname === "/functions/v1/course-platform")
      data = { state, balances: [], identities: {}, now: new Date().toISOString() };
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "content-range": "0-0/0" },
      body: JSON.stringify(data),
    });
  });
}
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  for (const viewport of [
    { width: 1722, height: 859 },
    { width: 1280, height: 720 },
    { width: 1440, height: 640 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const startupRequests = [];
    page.on("request", (request) => startupRequests.push(request.url()));
    await page.goto(`${origin}/login`);
    await page.waitForFunction(() =>
      document.documentElement.style.getPropertyValue("--visual-viewport-height"),
    );
    assert.ok(
      !startupRequests.some((url) =>
        /PwaSettingsDialog|AccountSettingsDialog|InstallInvitation|NotificationInvitation/.test(
          url,
        ),
      ),
      "Signed-out startup does not download optional PWA interfaces",
    );
    assert.equal(await page.getByRole("button", { name: "Settings", exact: true }).count(), 0);
    const bounds = await page.evaluate(() => {
      const card = document.querySelector(".pwa-login-card").getBoundingClientRect();
      const main = document.querySelector(".pwa-login-page");
      const language = document.querySelector(".pwa-login-tools button").getBoundingClientRect();
      const mascot = document.querySelector(".pwa-login-mascot").getBoundingClientRect();
      return {
        scrollWidth: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        width: innerWidth,
        viewportHeight: innerHeight,
        cardBottom: card.bottom,
        gutter: parseFloat(getComputedStyle(main).paddingBottom),
        overlap: !(
          language.right <= mascot.left ||
          language.left >= mascot.right ||
          language.bottom <= mascot.top ||
          language.top >= mascot.bottom
        ),
      };
    });
    assert.ok(bounds.scrollWidth <= bounds.width, JSON.stringify(bounds));
    assert.ok(
      bounds.height <= Math.max(bounds.viewportHeight, bounds.cardBottom + bounds.gutter) + 2,
      JSON.stringify(bounds),
    );
    if (viewport.height >= 720 && viewport.width >= 1024)
      assert.ok(bounds.height <= viewport.height + 1, JSON.stringify(bounds));
    assert.equal(bounds.overlap, false, "Language control has its own space above the mascot");
    await page.locator(".pwa-login-tools button").first().click();
    await page.getByRole("menuitem", { name: "English", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".pwa-settings-entry").count(), 0);
    if (viewport.width === 1722)
      await page.screenshot({ path: "/tmp/aura-login-fixed-desktop.png" });
    if (viewport.width === 390) await page.screenshot({ path: "/tmp/aura-login-fixed-iphone.png" });
    await context.close();
  }
  // Home-screen invitations use the same intercepted account without OS installation.
  const signIn = async (page) => {
    await page.goto(`${origin}/login`);
    // Wait for hydration before filling React-controlled fields.
    await page.waitForFunction(() =>
      document.documentElement.style.getPropertyValue("--visual-viewport-height"),
    );
    await page.getByLabel("Email address", { exact: true }).fill(profile.email);
    await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.getByRole("button", { name: "Your account" }).waitFor();
  };

  // Exercise hosts without a build-time push key, using only synthetic backend responses.
  const discoveryContext = await browser.newContext({ reducedMotion: "reduce" });
  await fakeAccount(discoveryContext);
  let removedBuildKey = false;
  let discoveries = 0;
  discoveryContext.on("request", (request) => {
    if (request.url().includes("/rpc/get_web_push_public_key")) discoveries++;
  });
  await discoveryContext.route("**/assets/*.js", async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes(vapid)) removedBuildKey = true;
    await route.fulfill({ response, body: body.replaceAll(vapid, "") });
  });
  const discoveryPage = await discoveryContext.newPage();
  await discoveryPage.goto(`${origin}/login`);
  await discoveryPage.waitForFunction(() =>
    document.documentElement.style.getPropertyValue("--visual-viewport-height"),
  );
  await discoveryPage.waitForFunction(
    () => !document.querySelector("button[type=submit]").disabled,
  );
  assert.ok(removedBuildKey, "The fixture must exercise missing build-time configuration");
  assert.equal(discoveries, 0, "Signed-out startup must not fetch the notification key");
  const discovered = discoveryPage.waitForResponse(
    (response) =>
      response.url().includes("/rpc/get_web_push_public_key") &&
      response.request().method() === "POST",
  );
  await signIn(discoveryPage);
  assert.equal(
    (await discovered).status(),
    200,
    "Signed-in accounts still discover push configuration",
  );
  assert.equal(discoveries, 1);
  await discoveryContext.close();
  console.log("Push configuration: deferred while signed out, discovered once after sign-in");

  const openAppSettings = async (page) => {
    await page.getByRole("button", { name: "Your account" }).click();
    await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^App settings/ })
      .click();
  };
  for (const { viewport, deviceScaleFactor, imageWidth } of [
    { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, imageWidth: 432 },
    { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, imageWidth: 864 },
    { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, imageWidth: 1296 },
  ]) {
    const installContext = await browser.newContext({
      viewport,
      deviceScaleFactor,
      reducedMotion: "reduce",
    });
    await fakeAccount(installContext);
    const installPage = await installContext.newPage();
    await signIn(installPage);
    const installation = installPage.getByRole("complementary", {
      name: "Add Aura to Home Screen",
    });
    await installation.waitFor();
    await installPage.waitForFunction(() => {
      const image = document.querySelector(".pwa-install-invite img");
      return image?.complete && image.naturalWidth > 0;
    });
    assert.match(
      await installation.locator("img").evaluate((el) => el.currentSrc),
      new RegExp(`mascot-home-screen-${imageWidth}.*\\.webp`),
      `A ${deviceScaleFactor}× viewport selects the appropriate responsive invitation image`,
    );
    assert.ok(
      await installation.evaluate((el) => {
        const card = el.getBoundingClientRect();
        const image = el.querySelector("img").getBoundingClientRect();
        return (
          card.left >= 0 &&
          card.right <= innerWidth &&
          card.top >= 0 &&
          card.bottom <= innerHeight &&
          Math.abs(image.width - (card.width - 2)) < 2 &&
          Math.abs(image.top - card.top - 1) < 2
        );
      }),
      "Invitation fits the viewport with an edge-to-edge image header",
    );
    await installation.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    assert.ok(await installation.getByRole("button", { name: "Add", exact: true }).isVisible());
    if (viewport.width === 390)
      await installPage.screenshot({ path: "/tmp/aura-install-invitation-mobile.png" });
    if (viewport.width === 1440)
      await installPage.screenshot({ path: "/tmp/aura-install-invitation-desktop.png" });
    await installation.getByRole("button", { name: "Not now", exact: true }).click();
    await installation.waitFor({ state: "hidden" });
    await installPage.reload({ waitUntil: "domcontentloaded" });
    await installPage.getByRole("button", { name: "Your account" }).waitFor();
    await installPage.waitForTimeout(1800);
    assert.equal(await installation.count(), 0, "Not now lasts for the current session");
    await installPage.evaluate(() => sessionStorage.clear());
    await installPage.reload({ waitUntil: "domcontentloaded" });
    await installation.waitFor();
    await installation.getByRole("checkbox", { name: "Don’t show again" }).check();
    await installation.getByRole("button", { name: "Not now", exact: true }).click();
    assert.equal(
      await installPage.evaluate(
        (id) => localStorage.getItem(`aura-install-invitation:${id}`),
        user.id,
      ),
      "never",
    );
    await installPage.evaluate(() => sessionStorage.clear());
    await installPage.reload({ waitUntil: "domcontentloaded" });
    await installPage.getByRole("button", { name: "Your account" }).waitFor();
    await installPage.waitForTimeout(1800);
    assert.equal(await installation.count(), 0, "Don't show again survives a new session");
    await installContext.close();
  }
  const nativeContext = await browser.newContext({
    ...devices["Pixel 7"],
    reducedMotion: "reduce",
  });
  await fakeAccount(nativeContext);
  const nativePage = await nativeContext.newPage();
  await signIn(nativePage);
  const nativeInvite = nativePage.getByRole("complementary", { name: "Add Aura to Home Screen" });
  await nativeInvite.waitFor();
  const supplyInstallPrompt = async (fail) =>
    nativePage.evaluate((fail) => {
      window.installCalls ??= 0;
      const event = new Event("beforeinstallprompt", { cancelable: true });
      Object.assign(event, {
        prompt: async () => {
          window.installCalls++;
          window.installHadGesture = navigator.userActivation.isActive;
          if (fail) throw new Error("Synthetic install failure");
        },
        userChoice: Promise.resolve({ outcome: "accepted" }),
      });
      window.dispatchEvent(event);
    }, fail);
  await supplyInstallPrompt(true);
  assert.equal(
    await nativePage.evaluate(() => window.installCalls),
    0,
    "No automatic OS install prompt",
  );
  await nativeInvite.getByRole("button", { name: "Add", exact: true }).click();
  await nativeInvite.getByRole("alert").waitFor();
  assert.equal(await nativePage.evaluate(() => window.installHadGesture), true);
  await supplyInstallPrompt(false);
  await nativeInvite.getByRole("button", { name: "Add", exact: true }).click();
  await nativeInvite.waitFor({ state: "hidden" });
  assert.equal(await nativePage.evaluate(() => window.installCalls), 2);
  await nativePage.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  assert.equal(await nativeInvite.count(), 0);
  await nativeContext.close();

  // The Web Install API is available independently of beforeinstallprompt.
  const webContext = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
  await fakeAccount(webContext);
  await webContext.addInitScript(() => {
    window.webInstallCalls = 0;
    window.webInstallMode = "cancel";
    navigator.install = async function () {
      window.webInstallCalls++;
      window.webInstallGesture = navigator.userActivation.isActive;
      if (window.webInstallMode === "cancel") throw new DOMException("Cancelled", "AbortError");
      if (window.webInstallMode === "fail")
        throw new DOMException("Unavailable", "NotSupportedError");
      return {};
    };
  });
  const webPage = await webContext.newPage();
  await signIn(webPage);
  const webInvite = webPage.getByRole("complementary", { name: "Add Aura to Home Screen" });
  await webInvite.waitFor();
  assert.equal(await webPage.evaluate(() => window.webInstallCalls), 0);
  await webInvite.getByRole("button", { name: "Add", exact: true }).click();
  assert.equal(await webPage.evaluate(() => window.webInstallCalls), 1);
  assert.equal(await webPage.evaluate(() => window.webInstallGesture), true);
  assert.equal(await webInvite.getByRole("alert").count(), 0, "Cancellation is not an error");
  await webInvite.waitFor();
  await webPage.evaluate(() => {
    window.webInstallMode = "accept";
  });
  await webInvite.getByRole("button", { name: "Add", exact: true }).click();
  await webInvite.waitFor({ state: "hidden" });
  await webPage.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })),
  );
  await openAppSettings(webPage);
  await webPage.getByRole("heading", { name: "Aura is installed", exact: true }).waitFor();
  await webContext.close();

  // Automatic browser-specific guides and a clipboard-denied escape route.
  for (const [userAgent, guide, title] of [
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1 CriOS/130 Mobile Safari/604.1",
      "ios-browser",
      "Open your browser’s Share menu",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 SamsungBrowser/26 Safari/537.36",
      "android-samsung",
      "Tap the install icon in Samsung Internet",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Gecko/20100101 Firefox/150.0",
      "windows-firefox",
      "Click Firefox’s web apps button",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36 Edg/130",
      "desktop-edge",
      "Open Edge’s menu, then Apps",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1 Mobile Instagram",
      "in-app",
      "Open in your main browser",
    ],
  ]) {
    const guideContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent,
      reducedMotion: "reduce",
    });
    await fakeAccount(guideContext);
    await guideContext.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw new Error("Denied");
          },
        },
        configurable: true,
      });
    });
    const guidePage = await guideContext.newPage();
    await signIn(guidePage);
    await openAppSettings(guidePage);
    assert.equal(
      await guidePage
        .locator('section[aria-labelledby="install-aura-heading"]')
        .getByRole("combobox")
        .count(),
      0,
      "Installation guidance is selected automatically without a dropdown",
    );
    await guidePage.getByText(`1. ${title}`, { exact: true }).waitFor();
    if (guide === "in-app") {
      await guidePage.getByRole("button", { name: "Copy Aura link", exact: true }).click();
      const address = guidePage.getByLabel(
        "Select and copy this link, then paste it into your browser.",
      );
      assert.equal(await address.inputValue(), `${origin}/portal`);
      await address.focus();
      assert.equal(
        await address.evaluate((input) => input.selectionEnd - input.selectionStart),
        `${origin}/portal`.length,
      );
    }
    assert.equal(
      await guidePage.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    await guideContext.close();
  }

  const appleContext = await browser.newContext({
    ...devices["iPhone 13"],
    reducedMotion: "reduce",
  });
  await fakeAccount(appleContext);
  const applePage = await appleContext.newPage();
  await signIn(applePage);
  const appleInvite = applePage.getByRole("complementary", { name: "Add Aura to Home Screen" });
  await appleInvite.waitFor();
  await appleInvite.getByRole("button", { name: "Add", exact: true }).click();
  await appleInvite.waitFor({ state: "hidden" });
  await applePage.getByRole("dialog").getByRole("list", { name: "Installation steps" }).waitFor();
  await applePage.getByRole("dialog").getByRole("heading", { name: "App settings" }).waitFor();
  await applePage.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await applePage.evaluate(() => sessionStorage.clear());
  await applePage.goto(`${origin}/portal?view=assignments`);
  await applePage.getByRole("button", { name: "Your account" }).waitFor();
  await applePage.waitForTimeout(1800);
  assert.equal(await appleInvite.count(), 0, "Only Overview offers installation");
  await appleContext.close();

  const context = await browser.newContext({
    ...devices["Pixel 7"],
    reducedMotion: "reduce",
    serviceWorkers: "allow",
  });
  let registrationWrites = 0;
  context.on("request", (request) => {
    if (request.url().includes("/rpc/register_web_push")) registrationWrites++;
  });
  await fakeAccount(context);
  await context.addInitScript((key) => {
    Object.defineProperty(navigator, "standalone", { value: true, configurable: true });
    window.permissionCalls = 0;
    window.badgeCalls = 0;
    navigator.setAppBadge = async () => {
      window.badgeCalls++;
    };
    navigator.clearAppBadge = async () => {
      window.badgeCalls++;
    };
    let subscription = null;
    PushManager.prototype.getSubscription = async () => subscription;
    PushManager.prototype.subscribe = async (options) => {
      window.subscribeCalls = (window.subscribeCalls || 0) + 1;
      assertKey(options.applicationServerKey);
      subscription = {
        endpoint: "https://web.push.apple.com/synthetic-test",
        options,
        toJSON: () => ({ keys: { p256dh: key, auth: "A".repeat(22) } }),
        unsubscribe: async () => {
          subscription = null;
          return true;
        },
      };
      return subscription;
    };
    function assertKey(actual) {
      if (
        Array.from(actual)
          .map((v) => String.fromCharCode(v))
          .join("") !== atob(key.replace(/-/g, "+").replace(/_/g, "/") + "=")
      )
        throw new Error("Wrong public push key");
    }
    window.testPermission = "default";
    Object.defineProperty(Notification, "permission", { get: () => window.testPermission });
    Notification.requestPermission = async () => {
      window.permissionCalls++;
      window.testPermission = "granted";
      return "granted";
    };
  }, vapid);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (/Encountered two children with the same key/.test(message.text()))
      errors.push(message.text());
  });
  await signIn(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  const worker = await (await context.request.get(`${origin}/sw.js`)).text();
  assert.match(worker, /const DEVELOPMENT = (true|false)/);
  const invite = page.getByRole("complementary", { name: "Notification invitation" });
  await invite.waitFor();
  assert.equal(
    await page.locator(".pwa-install-invite").count(),
    0,
    "Installed apps only offer notifications",
  );
  await context.setOffline(true);
  await invite.waitFor({ state: "hidden" });
  await context.setOffline(false);
  await invite.waitFor();
  assert.equal(await page.evaluate(() => window.permissionCalls), 0, "No launch-time OS prompt");
  assert.equal(await page.evaluate(() => window.badgeCalls), 0, "No badge API before opt-in");
  const mascot = invite.locator("img[data-mascot-slot]");
  assert.equal(await mascot.count(), 1);
  assert.ok(await mascot.evaluate((el) => el.complete && el.naturalWidth > 0));
  assert.ok(
    await invite.evaluate(
      (el) =>
        el.querySelector("img").getBoundingClientRect().right <=
        el.querySelector("h2").getBoundingClientRect().left,
    ),
  );
  assert.equal(await invite.locator("svg").count(), 0, "No bell in the invitation");
  assert.ok(
    await invite.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && b.top >= 0;
    }),
  );
  await page.screenshot({ path: "/tmp/aura-notification-invitation.png" });
  await invite.getByRole("button", { name: "Yes", exact: true }).click();
  assert.equal(
    await page.evaluate(() => window.permissionCalls),
    1,
    "Yes requests permission from the click",
  );
  await invite.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => window.subscribeCalls), 1);
  assert.equal(await page.evaluate(() => localStorage.getItem("aura-push-owner")), user.id);
  // Let the explicit opt-in reconciliation finish before measuring a reconnect.
  await page.waitForTimeout(300);
  const writesBeforeReconnect = registrationWrites;
  await context.setOffline(true);
  await page.getByText("You’re offline. Changes need a connection.").waitFor();
  await context.setOffline(false);
  await page.waitForTimeout(500);
  assert.equal(
    registrationWrites - writesBeforeReconnect,
    1,
    "One reconnect writes one subscription registration",
  );
  await page.getByRole("button", { name: "Your account" }).click();
  assert.equal(await page.getByRole("menuitem", { name: "App settings", exact: true }).count(), 0);
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Account settings/ })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("heading", { name: "Account settings", exact: true })
    .waitFor();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Change password/ })
    .click();
  await page.getByRole("dialog").getByLabel("Current password", { exact: true }).waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /App settings/ })
    .click();
  await page.getByText("Notification permission is allowed on this device.").waitFor();
  const testButton = page.getByRole("button", { name: "Test push in 20 seconds", exact: true });
  if (profile.role === "teacher" || profile.role === "admin") {
    await testButton.click();
    await page.getByRole("button", { name: "Test notification scheduled", exact: true }).waitFor();
    await page.getByText(/A test notification will be sent in 20 seconds/).waitFor();
  } else {
    assert.equal(await testButton.count(), 0, "Only staff see the device test button");
  }
  await page.getByRole("button", { name: "Disable on this device", exact: true }).click();
  await page.getByRole("button", { name: "Enable on this device", exact: true }).waitFor();
  assert.equal(
    await page
      .getByText(
        "Device notifications are unavailable in this browser. Try an updated browser or installed app.",
      )
      .count(),
    0,
  );
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await page.evaluate(() => {
    sessionStorage.clear();
    window.testPermission = "default";
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await invite.waitFor();
  await invite.getByRole("checkbox", { name: "Don’t ask again" }).check();
  await invite.getByRole("button", { name: "No", exact: true }).click();
  await invite.waitFor({ state: "hidden" });
  assert.equal(
    await page.evaluate(
      (id) => localStorage.getItem(`aura-notification-invitation:${id}`),
      user.id,
    ),
    "never",
  );
  await page.evaluate(() => sessionStorage.clear());
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Your account" }).waitFor();
  await page.waitForTimeout(1800);
  assert.equal(await invite.count(), 0, "Don't ask again survives relaunch");
  await page.evaluate((id) => {
    localStorage.removeItem(`aura-notification-invitation:${id}`);
  }, user.id);
  await page.goto(`${origin}/portal?view=assignments`);
  await page.getByRole("button", { name: "Your account" }).waitFor();
  await page.waitForTimeout(1800);
  assert.equal(await invite.count(), 0, "Only Overview offers notifications");
  assert.deepEqual(errors, []);
  await context.close();

  // Insecure LAN HTTP is diagnosed accurately rather than suggesting another browser.
  const insecure = await browser.newContext({ ...devices["iPhone 13"] });
  const lanOrigin = "http://192.168.1.7:8089";
  await insecure.route(`${lanOrigin}/**`, async (route) => {
    const url = route.request().url().replace(lanOrigin, origin);
    await route.fulfill({
      response: await insecure.request.get(url, {
        headers: { Accept: route.request().headers().accept || "*/*" },
      }),
    });
  });
  const iphone = await insecure.newPage();
  await iphone.goto(`${lanOrigin}/certificates`);
  await iphone.waitForFunction(() =>
    document.documentElement.style.getPropertyValue("--visual-viewport-height"),
  );
  assert.equal(await iphone.evaluate(() => window.isSecureContext), false);
  await iphone.getByRole("button", { name: "Settings", exact: true }).click();
  await iphone
    .getByRole("dialog")
    .getByRole("button", { name: /App settings/ })
    .click();
  await iphone.getByText(/Notifications need a secure HTTPS address/).waitFor();
  await insecure.unrouteAll({ behavior: "ignoreErrors" });
  await insecure.close();
  console.log(
    "PWA experience passed: bounded login and invitation layouts, home-screen image header, gesture-only installation with retry and Apple guidance, persistent dismissal, unified settings, development worker, gesture-only notification consent, Overview-only invitations and insecure LAN diagnosis.",
  );
} finally {
  await browser.close();
}
