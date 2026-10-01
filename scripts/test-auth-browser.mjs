// Start Vite first. All Supabase requests use synthetic responses; no live accounts are used.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for the intercepted browser test");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const profile = {
  id: "10000000-0000-4000-8000-000000000001",
  role: "student",
  full_name: "Auth Test Student",
  email: "student@example.invalid",
  status: "active",
};
const expiry = Math.floor(Date.now() / 1000) + 3600;
const jwt =
  [
    { alg: "HS256", typ: "JWT" },
    { sub: profile.id, aud: "authenticated", role: "authenticated", exp: expiry },
  ]
    .map((value) => Buffer.from(JSON.stringify(value)).toString("base64url"))
    .join(".") + ".test";
const user = {
  id: profile.id,
  email: profile.email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const session = {
  access_token: jwt,
  refresh_token: "synthetic-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: expiry,
  user,
};
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  for (const scenario of ["success", "temporary-failure", "inactive"]) {
    const context = await browser.newContext();
    await context.routeWebSocket("**", (socket) => socket.close());
    let passwordCalls = 0,
      profileCalls = 0,
      logoutCalls = 0,
      failProfiles = scenario === "temporary-failure";
    const errors = [];
    await context.route(`${backend}/**`, async (route) => {
      const url = new URL(route.request().url());
      const send = (body, status = 200) =>
        route.fulfill({
          status,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*" },
          body: JSON.stringify(body),
        });
      if (route.request().method() === "OPTIONS") return send({});
      if (url.pathname === "/auth/v1/token") {
        passwordCalls++;
        return send(session);
      }
      if (url.pathname === "/auth/v1/logout") {
        logoutCalls++;
        return send({});
      }
      if (url.pathname === "/auth/v1/user") return send(user);
      if (url.pathname === "/rest/v1/profiles" && url.searchParams.has("id")) {
        profileCalls++;
        if (failProfiles) return send({ message: "Temporary timeout" }, 408);
        return send({ ...profile, status: scenario === "inactive" ? "inactive" : "active" });
      }
      if (url.pathname === "/rest/v1/rpc/certificate_directory") {
        return send({ courses: [], people: [profile], enrollments: [] });
      }
      return send([]);
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/login?returnTo=%2Fcertificates`);
    await page.getByLabel("Email address", { exact: true }).fill(profile.email);
    await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in securely" }).click();
    if (scenario === "temporary-failure") {
      await page.getByRole("button", { name: "Retry loading your account" }).waitFor();
      assert.equal(passwordCalls, 1);
      assert.equal(profileCalls, 2);
      assert.equal(logoutCalls, 0);
      failProfiles = false;
      await page.getByRole("button", { name: "Retry loading your account" }).click();
    }
    if (scenario === "inactive") {
      await page.getByRole("alert").filter({ hasText: "Your account is inactive." }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/login");
      assert.equal(profileCalls, 1);
      assert.equal(
        await page.getByRole("button", { name: "Retry loading your account" }).count(),
        0,
      );
    } else {
      await page.waitForURL(`${origin}/certificates`);
      await page.getByRole("button", { name: "Sign out", exact: true }).waitFor({ timeout: 10000 });
      assert.match(await page.locator("body").innerText(), /Auth Test Student/);
      assert.equal(profileCalls, scenario === "success" ? 1 : 3);
      assert.equal(logoutCalls, 0);
    }
    if (scenario === "success") {
      await page.reload();
      await page.getByRole("button", { name: "Sign out", exact: true }).waitFor();
      assert.equal(profileCalls, 2, "reload restores the saved session with one profile request");
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.getByRole("link", { name: "Student & staff sign in" }).waitFor();
      assert.equal(logoutCalls, 1);
    }
    assert.equal(passwordCalls, 1);
    assert.deepEqual(errors, []);
    console.log(
      `${scenario}: passed (${passwordCalls} password request, ${profileCalls} profile requests, ${logoutCalls} logouts)`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
