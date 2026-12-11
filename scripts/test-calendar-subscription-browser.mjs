// Every backend request is intercepted: this test never mutates a live account.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { emptyState } from "../src/lib/course-platform/domain.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for intercepted browser tests");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const profiles = {
  student: {
    id: "a1000000-0000-4000-8000-000000000002",
    role: "student",
    full_name: "Calendar Student",
    email: "calendar@example.invalid",
    status: "active",
  },
  teacher: {
    id: "a1000000-0000-4000-8000-000000000004",
    role: "teacher",
    full_name: "Calendar Teacher",
    email: "calendar-teacher@example.invalid",
    status: "active",
  },
  admin: {
    id: "a1000000-0000-4000-8000-000000000001",
    role: "admin",
    full_name: "Calendar Admin",
    email: "calendar-admin@example.invalid",
    status: "active",
  },
};
const makeSession = (profile) => {
  const user = {
    id: profile.id,
    email: profile.email,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: { role: profile.role },
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  return {
    user,
    session: {
      access_token: `e30.${Buffer.from(JSON.stringify({ sub: profile.id, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.test`,
      refresh_token: "fixture",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      expires_in: 3600,
      token_type: "bearer",
      user,
    },
  };
};
const token = `v1.a2000000-0000-4000-8000-000000000001.${"a".repeat(64)}.ics`;
const subscriptionUrl = `${backend}/functions/v1/calendar-feed/${token}`;
const appSubscriptionUrl = `${origin}/calendar/${token}`;
mkdirSync("/tmp/aura-calendar-preview", { recursive: true });
try {
  for (const [role, width] of [
    ["student", 1440],
    ["student", 390],
    ["student", 320],
    ["teacher", 1440],
    ["teacher", 390],
  ]) {
    const profile = profiles[role];
    const { user, session } = makeSession(profile);
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await context.routeWebSocket(`${backend.replace(/^http/, "ws")}/**`, (socket) =>
      socket.close(),
    );
    let active = false;
    let failStatus = false;
    const actions = [];
    await context.route(`${backend}/**`, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const send = (body, status = 200) =>
        route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (request.method() === "OPTIONS") return send({});
      if (url.pathname === "/auth/v1/user") return send(user);
      if (url.pathname === "/auth/v1/token") return send(session);
      if (url.pathname === "/rest/v1/profiles") return send(profile);
      if (url.pathname === "/functions/v1/course-platform")
        return send({
          state: emptyState(),
          balances: [],
          identities: {},
          now: new Date().toISOString(),
          people: [],
        });
      if (url.pathname === "/functions/v1/calendar-feed") {
        const body = request.postDataJSON();
        assert.deepEqual(Object.keys(body), ["action"]);
        assert.match(request.headers().authorization, /^Bearer /);
        actions.push(body.action);
        if (body.action === "status" && failStatus)
          return send({ error: "temporarily_unavailable" }, 503);
        if (body.action === "enable") active = true;
        if (body.action === "revoke") active = false;
        return send({ url: active ? subscriptionUrl : null });
      }
      if (url.pathname === "/rest/v1/rpc/certificate_directory")
        return send({ courses: [], people: [], enrollments: [] });
      return send([]);
    });
    await context.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`, session },
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/portal?view=attendance`);
    const subscribe = page.getByRole("button", { name: "Subscribe to calendar", exact: true });
    await subscribe.waitFor({ timeout: 20000 });
    assert.equal(
      actions.length,
      0,
      "Attendance does not create or load a feed before it is opened",
    );
    await subscribe.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Enable calendar subscription", exact: true }).click();
    const addToCalendar = dialog.getByRole("link", { name: "Add to calendar", exact: true });
    await addToCalendar.waitFor();
    assert.equal(
      await addToCalendar.getAttribute("href"),
      appSubscriptionUrl.replace(/^https?:/, "webcal:"),
    );
    assert.equal(await dialog.locator("[download]").count(), 0);
    assert.equal(
      await dialog.locator('a[href^="https:"]').count(),
      0,
      "No import/download links are offered",
    );
    await dialog.getByRole("button", { name: "Copy subscription link", exact: true }).click();
    await dialog.getByRole("button", { name: "Subscription link copied", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), appSubscriptionUrl);
    assert.equal(await dialog.getByLabel("Subscription link").inputValue(), appSubscriptionUrl);
    assert.ok(
      await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
      "Dialog fits the viewport",
    );
    await page.screenshot({ path: `/tmp/aura-calendar-preview/subscription-${role}-${width}.png` });
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await subscribe.click();
    await addToCalendar.waitFor();
    assert.equal(
      actions.filter((action) => action === "enable").length,
      1,
      "Reopening preserves the live feed",
    );
    await dialog
      .getByRole("button", { name: "Disable calendar subscription", exact: true })
      .click();
    await dialog.getByRole("button", { name: "Keep subscription", exact: true }).click();
    assert.equal(actions.filter((action) => action === "revoke").length, 0);
    await dialog
      .getByRole("button", { name: "Disable calendar subscription", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Disable calendar subscription", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Enable calendar subscription", exact: true })
      .waitFor();
    assert.equal(actions.filter((action) => action === "revoke").length, 1);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    failStatus = true;
    await subscribe.click();
    await dialog.getByRole("alert").waitFor();
    assert.equal(
      await dialog
        .getByRole("button", { name: "Enable calendar subscription", exact: true })
        .count(),
      0,
      "Failed status reads cannot look like a disabled feed",
    );
    failStatus = false;
    await dialog.getByRole("button", { name: "Try again", exact: true }).click();
    await dialog
      .getByRole("button", { name: "Enable calendar subscription", exact: true })
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(`Live calendar subscription flow (${role}) passed at ${width}px`);
    await context.close();
  }
  {
    const profile = profiles.admin;
    const { user, session } = makeSession(profile);
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await context.routeWebSocket(`${backend.replace(/^http/, "ws")}/**`, (socket) =>
      socket.close(),
    );
    await context.route(`${backend}/**`, async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const send = (body, status = 200) =>
        route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (request.method() === "OPTIONS") return send({});
      if (url.pathname === "/auth/v1/user") return send(user);
      if (url.pathname === "/auth/v1/token") return send(session);
      if (url.pathname === "/rest/v1/profiles") return send(profile);
      if (url.pathname === "/functions/v1/course-platform")
        return send({
          state: emptyState(),
          balances: [],
          identities: {},
          now: new Date().toISOString(),
          people: [],
        });
      return send([]);
    });
    await context.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`, session },
    );
    const page = await context.newPage();
    await page.goto(`${origin}/portal?view=attendance`);
    await page.getByRole("heading", { name: "Attendance", exact: true }).waitFor({ timeout: 20000 });
    assert.equal(
      await page.getByRole("button", { name: "Subscribe to calendar", exact: true }).count(),
      0,
      "Admins do not see personal calendar subscription controls",
    );
    console.log("Admin attendance omits calendar subscription controls");
    await context.close();
  }
} finally {
  await browser.close();
}
