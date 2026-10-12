// Feasibility experiment, not a deployed login feature or a backend security test.
// All Supabase traffic is intercepted. No real tokens, accounts, or emails are used.
// Start Vite on port 8080; set AURA_PLAYWRIGHT_PATH if Playwright is not installed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
assert.ok(backend, "VITE_SUPABASE_URL is required for interception");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const profile = {
  id: "10000000-0000-4000-8000-000000000001",
  role: "student",
  full_name: "Passwordless Test Student",
  email: "student@example.invalid",
  status: "active",
};
const user = {
  id: profile.id,
  email: profile.email,
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const expiry = Math.floor(Date.now() / 1000) + 3600;
const jwt =
  [
    { alg: "HS256", typ: "JWT" },
    { sub: user.id, aud: "authenticated", role: "authenticated", exp: expiry },
  ]
    .map((v) => Buffer.from(JSON.stringify(v)).toString("base64url"))
    .join(".") + ".test";
const session = {
  access_token: jwt,
  refresh_token: "synthetic-refresh-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: expiry,
  user,
};
let verificationMode = "success";
let verifyCalls = 0;
let passwordCalls = 0;
const errors = [];
async function intercept(context) {
  await context.routeWebSocket(`${backend.replace(/^http/, "ws")}/**`, (socket) => socket.close());
  await context.route(`${backend}/**`, async (route) => {
    const url = new URL(route.request().url());
    const send = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*", "x-supabase-api-version": "2024-01-01" },
        body: JSON.stringify(body),
      });
    if (route.request().method() === "OPTIONS") return send({});
    if (url.pathname === "/auth/v1/verify") {
      verifyCalls++;
      const payload = route.request().postDataJSON();
      assert.equal(payload.token_hash, "synthetic-link-token");
      assert.equal(payload.type, "email");
      assert.equal(payload.password, undefined);
      if (verificationMode !== "success") {
        return send(
          {
            code: "otp_expired",
            error_code: "otp_expired",
            msg: "Token has expired or is invalid",
          },
          403,
        );
      }
      return send(session);
    }
    if (url.pathname === "/auth/v1/token") {
      if (url.searchParams.get("grant_type") === "password") passwordCalls++;
      return send(session);
    }
    if (url.pathname === "/auth/v1/user") return send(user);
    if (url.pathname === "/rest/v1/profiles" && url.searchParams.has("id")) return send(profile);
    if (url.pathname === "/rest/v1/rpc/certificate_directory") {
      return send({ courses: [], people: [profile], enrollments: [] });
    }
    return send([]);
  });
}
async function verify(page) {
  return page.evaluate(async () => {
    const { supabase } = await import("/src/lib/supabase.ts");
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: "synthetic-link-token",
      type: "email",
    });
    return { signedIn: Boolean(data.session), error: error?.code ?? null };
  });
}
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const context = await browser.newContext();
  await intercept(context);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/login?returnTo=%2Fcertificates`);
  await page.getByLabel("Email address", { exact: true }).waitFor();
  assert.deepEqual(await verify(page), { signedIn: true, error: null });
  await page.waitForURL(`${origin}/certificates`).catch(async (error) => {
    console.error(
      "Browser diagnostic:",
      new URL(page.url()).pathname,
      await page.locator("body").innerText(),
      errors,
    );
    throw error;
  });
  await page.getByRole("button", { name: "Sign out", exact: true }).waitFor();
  assert.match(await page.locator("body").innerText(), /Passwordless Test Student/);
  await page.reload();
  await page.getByRole("button", { name: "Sign out", exact: true }).waitFor();
  const saved = await context.storageState();
  await context.close();

  // Persistent storage restores login; a separate browser profile does not inherit it.
  const restored = await browser.newContext({ storageState: saved });
  await intercept(restored);
  const returning = await restored.newPage();
  await returning.goto(`${origin}/certificates`);
  await returning.getByRole("button", { name: "Sign out", exact: true }).waitFor();
  await restored.close();
  console.log(
    "PASS: OTP session enters existing portal, survives reload and restored storage; no password request",
  );

  // These responses exercise client error handling, NOT real server expiry/replay enforcement.
  for (const mode of ["expired", "already-used"]) {
    verificationMode = mode;
    const separate = await browser.newContext();
    await intercept(separate);
    const fresh = await separate.newPage();
    await fresh.goto(`${origin}/login?returnTo=%2Fcertificates`);
    await fresh.getByLabel("Email address", { exact: true }).waitFor();
    assert.deepEqual(
      await fresh.evaluate(async () => {
        const { supabase } = await import("/src/lib/supabase.ts");
        return Boolean((await supabase.auth.getSession()).data.session);
      }),
      false,
      "An isolated browser profile starts signed out",
    );
    assert.deepEqual(await verify(fresh), { signedIn: false, error: "otp_expired" });
    assert.equal(new URL(fresh.url()).pathname, "/login");
    await separate.close();
    console.log(`PASS: isolated storage has no session; simulated ${mode} response fails sign-in`);
  }
  assert.equal(verifyCalls, 3);
  assert.equal(passwordCalls, 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
