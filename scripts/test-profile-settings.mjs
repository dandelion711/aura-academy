// Intercept every account request so profile tests never modify a live user.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
if (!backend) throw new Error("VITE_SUPABASE_URL is required for intercepted profile tests");
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  for (const [role, width] of [
    ["student", 390],
    ["teacher", 1440],
    ["admin", 320],
  ]) {
    const profile = {
      id: "af000000-0000-4000-8000-000000000001",
      role,
      full_name: "Profile Test User",
      birth_date: null,
      email: "profile@example.invalid",
      status: "active",
    };
    const expiry = Math.floor(Date.now() / 1000) + 3600;
    const access_token =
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
      access_token,
      refresh_token: "synthetic-refresh",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: expiry,
      user,
    };
    const context = await browser.newContext({
      viewport: { width, height: 844 },
      reducedMotion: "reduce",
    });
    await context.routeWebSocket(`${backend.replace(/^http/, "ws")}/**`, (socket) =>
      socket.close(),
    );
    let writes = 0;
    let failSave = false;
    await context.route(`${backend}/**`, async (route) => {
      const url = new URL(route.request().url());
      const send = (body, status = 200) =>
        route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
      if (route.request().method() === "OPTIONS") return send({});
      if (url.pathname === "/auth/v1/token") return send(session);
      if (url.pathname === "/auth/v1/user") return send(user);
      if (url.pathname === "/rest/v1/profiles" && url.searchParams.has("id")) {
        if (route.request().method() === "PATCH") {
          writes++;
          assert.equal(url.searchParams.get("id"), `eq.${profile.id}`);
          const body = route.request().postDataJSON();
          assert.deepEqual(Object.keys(body).sort(), ["birth_date", "full_name"]);
          if (failSave) return send({ message: "Could not update your profile" }, 400);
          Object.assign(profile, body);
        }
        return send(profile);
      }
      if (url.pathname === "/rest/v1/rpc/certificate_directory")
        return send({ courses: [], people: [profile], enrollments: [] });
      return send([]);
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/login?returnTo=%2Fcertificates`);
    await page.locator('button[type="submit"].lg-button').waitFor();
    await page.getByLabel("Email address", { exact: true }).fill(profile.email);
    await page.getByLabel("Password", { exact: true }).fill("synthetic-password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const dialog = page.getByRole("dialog");
    const openProfile = async () => {
      await page.getByRole("button", { name: "Sign out", exact: true }).waitFor();
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await dialog.getByRole("button", { name: /^Profile/ }).click();
      await dialog.getByLabel("Full name", { exact: true }).waitFor();
    };
    await openProfile();
    assert.equal(
      await dialog.getByLabel("Full name", { exact: true }).inputValue(),
      "Profile Test User",
    );
    await dialog.getByLabel("Full name", { exact: true }).fill("   ");
    await dialog.getByRole("button", { name: "Save profile", exact: true }).click();
    await page.getByText("Name is required.", { exact: true }).waitFor();
    assert.equal(writes, 0);
    await dialog.getByLabel("Full name", { exact: true }).fill("  Updated Name  ");
    await dialog.getByLabel("Birth date", { exact: true }).fill("2000-02-29");
    assert.ok(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      "Dialog fits the viewport",
    );
    if (role === "student") await page.screenshot({ path: "/tmp/aura-profile-mobile.png" });
    await dialog.getByRole("button", { name: "Save profile", exact: true }).click();
    await page.getByText("Profile updated", { exact: true }).waitFor();
    assert.equal(profile.full_name, "Updated Name");
    assert.equal(profile.birth_date, "2000-02-29");
    await dialog.getByRole("button", { name: /^Profile/ }).click();
    assert.equal(
      await dialog.getByLabel("Full name", { exact: true }).inputValue(),
      "Updated Name",
    );
    assert.equal(await dialog.getByLabel("Birth date", { exact: true }).inputValue(), "2000-02-29");
    await page.keyboard.press("Escape");
    await page.reload({ waitUntil: "domcontentloaded" });
    await openProfile();
    assert.equal(await dialog.getByLabel("Birth date", { exact: true }).inputValue(), "2000-02-29");
    failSave = true;
    await dialog.getByLabel("Birth date", { exact: true }).fill("");
    await dialog.getByRole("button", { name: "Save profile", exact: true }).click();
    await page.getByText("Could not update your profile", { exact: true }).waitFor();
    assert.equal(
      await dialog.getByLabel("Birth date", { exact: true }).inputValue(),
      "",
      "Failed save keeps the draft",
    );
    failSave = false;
    await dialog.getByRole("button", { name: "Save profile", exact: true }).click();
    await dialog.getByRole("button", { name: /^Profile/ }).waitFor();
    assert.equal(profile.birth_date, null);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(
      `Profile settings passed for ${role} at ${width}px: save, reload, clear and failed-save recovery.`,
    );
  }
} finally {
  await browser.close();
}
