// Real page + Edge handler + PostgreSQL link gate; Supabase Auth sessions and all
// unrelated portal data are synthetic. No live account, email or backend writes.
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import {
  createLoginLinkHandler,
  hashToken,
  LinkFailure,
} from "../supabase/functions/student-login-link/handler.ts";
import { emptyState } from "../src/lib/course-platform/domain.ts";
import { browserHandoffUrl } from "../src/lib/in-app-browser.ts";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.AURA_PLAYWRIGHT_PATH || "playwright");
const backend = readFileSync(".env.local", "utf8").match(
  /^VITE_SUPABASE_URL=["']?([^"'\n]+)/m,
)?.[1];
assert.ok(backend);
const origin = process.env.AURA_TEST_URL || "http://127.0.0.1:8080";
const output = process.env.AURA_TEST_OUTPUT || "/tmp/aura-student-login-links";
mkdirSync(output, { recursive: true });
const admin = {
  id: "aa110000-0000-4000-8000-000000000001",
  role: "admin",
  full_name: "Link Test Admin",
  email: "admin@example.invalid",
  status: "active",
  birth_date: null,
};
const student = {
  id: "aa110000-0000-4000-8000-000000000002",
  role: "student",
  full_name: "Link Test Student",
  email: "student@example.invalid",
  status: "active",
  birth_date: null,
  class_enrollments: [],
  billing_accounts: null,
  cohort_student_billing: [],
};
const teacher = {
  ...student,
  id: "aa110000-0000-4000-8000-000000000003",
  role: "teacher",
  full_name: "Link Test Teacher",
  email: "teacher@example.invalid",
};
const profiles = [admin, student, teacher];
function sessionFor(profile) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = {
    id: profile.id,
    email: profile.email,
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
  };
  const jwt =
    [
      { alg: "HS256", typ: "JWT" },
      { sub: user.id, aud: "authenticated", role: "authenticated", exp },
    ]
      .map((v) => Buffer.from(JSON.stringify(v)).toString("base64url"))
      .join(".") + ".test";
  return {
    access_token: jwt,
    refresh_token: `synthetic-${profile.role}`,
    expires_at: exp,
    expires_in: 3600,
    token_type: "bearer",
    user,
  };
}
const adminSession = sessionFor(admin),
  studentSession = sessionFor(student);
const db = new PGlite();
await db.exec(
  "create role anon; create role authenticated; create role service_role bypassrls; create schema private; create table public.profiles(id uuid primary key,role text,status text,full_name text);",
);
const migration = readdirSync("supabase/migrations").find((name) =>
  name.endsWith("_student_login_links.sql"),
);
assert.ok(migration);
await db.exec(readFileSync(`supabase/migrations/${migration}`, "utf8"));
const greetingMigration = readdirSync("supabase/migrations").find((name) =>
  name.endsWith("_student_login_link_greeting.sql"),
);
assert.ok(greetingMigration);
await db.exec(readFileSync(`supabase/migrations/${greetingMigration}`, "utf8"));
const teacherMigration = readdirSync("supabase/migrations").find((name) =>
  name.endsWith("_admin_teacher_login_links.sql"),
);
assert.ok(teacherMigration);
await db.exec(readFileSync(`supabase/migrations/${teacherMigration}`, "utf8"));
for (const profile of profiles)
  await db.query("insert into profiles values($1,$2,$3,$4)", [
    profile.id,
    profile.role,
    profile.status,
    profile.full_name,
  ]);
async function rpc(name, args) {
  try {
    return (
      await db.query(
        `select public.${name}(${args.map((_, i) => `$${i + 1}`).join(",")}) as result`,
        args,
      )
    ).rows[0].result;
  } catch (error) {
    throw new LinkFailure(error.message, error.message === "admin_required" ? 403 : 409);
  }
}
let redeems = 0,
  redemptions = 0,
  failSession = false,
  issued = 0;
const handler = createLoginLinkHandler({
  authenticate: async (header) =>
    header === `Bearer ${adminSession.access_token}` ? admin.id : null,
  issue: async (actor, target, hash) => {
    issued++;
    return rpc("issue_student_login_link", [actor, target, hash]);
  },
  issueTeacher: (actor, target, hash) => rpc("issue_teacher_login_link", [actor, target, hash]),
  inspect: (hash) => rpc("inspect_student_login_link", [hash]),
  consume: (hash) => {
    redemptions++;
    return rpc("consume_student_login_link", [hash]);
  },
  revoke: (actor, id) => rpc("revoke_student_login_link", [actor, id]),
  session: async (id) => {
    assert.equal(id, student.id);
    if (failSession) throw new LinkFailure("temporarily_unavailable", 503);
    redeems++;
    return {
      access_token: studentSession.access_token,
      refresh_token: studentSession.refresh_token,
    };
  },
});
async function fixtureLink() {
  const response = await handler(
    new Request(`${backend}/functions/v1/student-login-link`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminSession.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "create", studentId: student.id }),
    }),
  );
  assert.equal(response.status, 201);
  return response.json();
}
const errors = [];
async function intercept(context, inspectDelay = 0) {
  await context.routeWebSocket("**", (socket) => socket.close());
  await context.route(`${backend}/**`, async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    const send = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify(data),
      });
    if (req.method() === "OPTIONS") return send({});
    if (url.pathname === "/functions/v1/student-login-link") {
      if (inspectDelay && req.postDataJSON()?.action === "inspect")
        await new Promise((resolve) => setTimeout(resolve, inspectDelay));
      const response = await handler(
        new Request(req.url(), {
          method: req.method(),
          headers: req.headers(),
          body: req.postData(),
        }),
      );
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: await response.text(),
      });
    }
    const profile =
      req.headers().authorization === `Bearer ${adminSession.access_token}` ? admin : student;
    if (url.pathname === "/auth/v1/user") return send(sessionFor(profile).user);
    if (url.pathname === "/auth/v1/token")
      return send(profile === admin ? adminSession : studentSession);
    if (url.pathname === "/rest/v1/profiles") {
      if (url.searchParams.has("id")) return send(profile);
      return send(profiles.filter((p) => `eq.${p.role}` === url.searchParams.get("role")));
    }
    if (url.pathname.includes("/functions/v1/course-platform"))
      return send({
        state: emptyState(),
        balances: [],
        now: new Date().toISOString(),
        identities: {},
        people: profiles.map((p) => ({ id: p.id, name: p.full_name, role: p.role })),
        meetingUrls: {},
      });
    if (url.pathname === "/rest/v1/rpc/certificate_directory")
      return send({ courses: [], people: profiles, enrollments: [] });
    return send([]);
  });
}
const browser = await chromium.launch({
  executablePath:
    process.env.AURA_CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const adminContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await intercept(adminContext);
  const key = `sb-${new URL(backend).hostname.split(".")[0]}-auth-token`;
  await adminContext.addInitScript(
    ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
    { key, session: adminSession },
  );
  const page = await adminContext.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${origin}/portal?view=teachers`);
  const teacherButton = page.getByRole("button", {
    name: "Create sign-in link for Link Test Teacher",
    exact: true,
  });
  await teacherButton.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await teacherButton.scrollIntoViewIfNeeded();
  const teacherBounds = await teacherButton.boundingBox();
  assert.ok(
    teacherBounds.height >= 44 &&
      teacherBounds.x >= 0 &&
      teacherBounds.x + teacherBounds.width <= 390,
  );
  await teacherButton.click();
  const teacherDialog = page.getByRole("dialog");
  await teacherDialog.getByRole("heading", { name: "Teacher sign-in link", exact: true }).waitFor();
  await teacherDialog.getByRole("button", { name: "Create sign-in link", exact: true }).click();
  const teacherField = teacherDialog.getByLabel("Sign-in link", { exact: true });
  await teacherField.waitFor();
  const teacherLink = await teacherField.inputValue();
  await teacherDialog.getByRole("button", { name: "Copy sign-in link", exact: true }).click();
  await teacherDialog
    .getByText("Link copied. Send it privately to the teacher.", { exact: true })
    .waitFor();
  await page.screenshot({ path: `${output}/teacher-login-link-mobile.png`, fullPage: true });
  await teacherDialog.getByRole("button", { name: "Create replacement link", exact: true }).click();
  await page.waitForFunction(
    (previous) => document.querySelector('input[id^="student-link-"]')?.value !== previous,
    teacherLink,
  );
  assert.equal(
    (
      await rpc("inspect_student_login_link", [
        await hashToken(new URL(teacherLink).hash.split("token=")[1]),
      ])
    ).state,
    "revoked",
  );
  const teacherReplacement = await teacherField.inputValue();
  await teacherDialog.getByRole("button", { name: "Revoke link", exact: true }).click();
  await teacherField.waitFor({ state: "detached" });
  assert.equal(
    (
      await rpc("consume_student_login_link", [
        await hashToken(new URL(teacherReplacement).hash.split("token=")[1]),
      ])
    ).state,
    "revoked",
  );
  await teacherDialog.getByRole("button", { name: "Close", exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/portal?view=students`);
  const loginButton = page.getByRole("button", {
    name: "Create sign-in link for Link Test Student",
    exact: true,
  });
  await loginButton.waitFor();
  assert.equal(await loginButton.textContent(), "Create sign-in link");
  await page.setViewportSize({ width: 390, height: 844 });
  await loginButton.scrollIntoViewIfNeeded();
  const loginBounds = await loginButton.boundingBox();
  assert.ok(loginBounds.height >= 44 && loginBounds.width > 100);
  assert.ok(
    loginBounds.x >= 0 && loginBounds.x + loginBounds.width <= 390,
    "Mobile login action must be visible without horizontal scrolling",
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: `${output}/student-login-action-mobile.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await loginButton.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Create sign-in link", exact: true }).click();
  const linkField = dialog.getByLabel("Sign-in link", { exact: true });
  await linkField.waitFor();
  const link = await linkField.inputValue();
  assert.ok(link.startsWith("https://aura-academy.uk/sign-in#token="));
  await dialog.getByText("One use · Valid for 7 days", { exact: true }).waitFor();
  await dialog.getByRole("button", { name: "Copy sign-in link", exact: true }).click();
  await dialog.getByRole("status").waitFor();
  await page.waitForFunction(
    () =>
      !document.querySelector(".ui-modal[data-resizing]") &&
      Array.from(document.querySelectorAll("[data-created-link]")).every(
        (element) => getComputedStyle(element).opacity === "1",
      ),
  );
  await page.screenshot({ path: `${output}/admin-link.png`, fullPage: true });
  assert.equal(issued, 1);
  if (process.env.AURA_LOGIN_LINK_ADMIN_ONLY === "1") {
    assert.deepEqual(errors, []);
    console.log(
      "PASS: deployed admin student and teacher login-link workflows, mobile teacher dialog, copy, replacement and revocation (synthetic Auth and SQL fixture)",
    );
    await adminContext.close();
    await browser.close();
    await db.close();
    process.exit(0);
  }

  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await intercept(phone);
  const mobile = await phone.newPage();
  mobile.on("pageerror", (error) => errors.push(error.message));
  await mobile.goto(`${origin}/sign-in${new URL(link).hash}`);
  await mobile.waitForURL((url) => url.pathname === "/sign-in/browser");
  await mobile.getByRole("button", { name: "Continue here", exact: true }).waitFor();
  assert.equal(redeems, 0, "Opening and checking the link never consumes it");
  await mobile.getByText("Hi, Link Test Student", { exact: true }).waitFor();
  await mobile.getByRole("heading", { name: "Welcome to Aura", exact: true }).waitFor();
  await mobile.getByRole("button", { name: "Copy sign-in link", exact: true }).click();
  await mobile.getByRole("status").waitFor();
  await mobile.waitForFunction(() =>
    Array.from(
      document.querySelectorAll("[data-link-entrance],[data-link-state],[data-browser-guide]"),
    ).every((element) => getComputedStyle(element).opacity === "1"),
  );
  assert.equal(redeems, 0, "Browser help leaves the token unused");
  await mobile.screenshot({ path: `${output}/mobile-browser-help.png`, fullPage: true });
  assert.equal(
    await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  await mobile.getByRole("button", { name: "Continue here", exact: true }).click();
  await mobile.waitForURL(`${origin}/portal`).catch(async (error) => {
    console.error(
      "Sign-in diagnostic",
      mobile.url(),
      await mobile.locator("body").innerText(),
      "Redemptions",
      redeems,
    );
    await mobile.screenshot({ path: `${output}/sign-in-failure.png`, fullPage: true });
    throw error;
  });
  await mobile
    .getByText("Link Test Student", { exact: true })
    .first()
    .waitFor({ state: "attached" })
    .catch(async (error) => {
      console.error("Portal diagnostic", mobile.url(), await mobile.locator("body").innerText());
      await mobile.screenshot({ path: `${output}/portal-failure.png`, fullPage: true });
      throw error;
    });
  assert.equal(redeems, 1);
  assert.equal(new URL(mobile.url()).hash, "");
  await mobile.reload();
  await mobile
    .getByText("Link Test Student", { exact: true })
    .first()
    .waitFor({ state: "attached" });
  assert.equal(redeems, 1, "Reload restores the saved session without reusing the link");
  const saved = await phone.storageState();
  await phone.close();
  const reopened = await browser.newContext({ storageState: saved });
  await intercept(reopened);
  const returned = await reopened.newPage();
  await returned.goto(`${origin}/portal`);
  await returned.getByText("Link Test Student", { exact: true }).first().waitFor();
  await reopened.close();

  const anonymous = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  await intercept(anonymous);
  const used = await anonymous.newPage();
  used.on("pageerror", (error) => errors.push(error.message));
  await used.goto(`${origin}/sign-in${new URL(link).hash}`);
  await used
    .getByRole("heading", { name: "This link has already been used.", exact: true })
    .waitFor();
  await used
    .getByText("Continue to your portal. If you're not signed in, use your email and password.", {
      exact: true,
    })
    .waitFor();
  assert.equal(
    await used.getByRole("button", { name: "Sign in as Link Test Student", exact: true }).count(),
    0,
  );
  await used.screenshot({ path: `${output}/used-link-mobile.png`, fullPage: true });

  await dialog.getByRole("button", { name: "Create replacement link", exact: true }).click();
  await page.waitForFunction(
    (old) => document.querySelector('input[id^="student-link-"]')?.value !== old,
    link,
  );
  const replacement = await linkField.inputValue();
  const replacementToken = new URLSearchParams(new URL(replacement).hash.slice(1)).get("token");
  await db.query(
    "update private.student_login_links set created_at=now()-interval '8 days',expires_at=now()-interval '1 day' where token_hash=$1",
    [await hashToken(replacementToken)],
  );
  await used.goto(`${origin}/sign-in${new URL(replacement).hash}`);
  await used.getByRole("heading", { name: "This link has expired.", exact: true }).waitFor();
  await used.getByRole("link", { name: "Sign in with email and password", exact: true }).click();
  await used.getByLabel("Password", { exact: true }).waitFor();
  await used.waitForFunction(
    () => document.querySelector('button[type="submit"]')?.disabled === false,
  );
  await used.getByLabel("Email address", { exact: true }).fill(student.email);
  await used.getByLabel("Password", { exact: true }).fill("synthetic-password");
  await used.getByRole("button", { name: "Sign in", exact: true }).click();
  await used.waitForURL(`${origin}/portal`);
  await used.getByText("Link Test Student", { exact: true }).first().waitFor({ state: "attached" });
  await dialog.getByRole("button", { name: "Create replacement link", exact: true }).click();
  await page.waitForFunction(
    (old) => document.querySelector('input[id^="student-link-"]')?.value !== old,
    replacement,
  );
  const revoked = await linkField.inputValue();
  await dialog.getByRole("button", { name: "Revoke link", exact: true }).click();
  await dialog.getByRole("button", { name: "Create sign-in link", exact: true }).waitFor();
  await used.goto(revoked);
  await used
    .getByRole("heading", { name: "This link has been replaced or revoked.", exact: true })
    .waitFor();
  const russianContext = await browser.newContext({
    viewport: { width: 360, height: 800 },
    reducedMotion: "reduce",
    locale: "ru-RU",
  });
  await intercept(russianContext);
  await russianContext.addInitScript(() => localStorage.setItem("gou-locale", "ru"));
  const russianLink = await (
    await handler(
      new Request(`${backend}/functions/v1/student-login-link`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminSession.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "create", studentId: student.id }),
      }),
    )
  ).json();
  const russian = await russianContext.newPage();
  russian.on("pageerror", (error) => errors.push(error.message));
  await russian.goto(`${origin}/sign-in#token=${russianLink.token}`);
  await russian.getByRole("button", { name: "Войти как Link Test Student", exact: true }).waitFor();
  await russian.getByRole("heading", { name: "Добро пожаловать в Aura", exact: true }).waitFor();
  await russian.getByText("Здравствуйте, Link Test Student", { exact: true }).waitFor();
  assert.equal(
    await russian.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  assert.equal(
    await russian
      .locator("[data-link-state]")
      .evaluate((element) => getComputedStyle(element).transform),
    "none",
  );
  await russian.screenshot({ path: `${output}/russian-mobile.png`, fullPage: true });
  await russianContext.close();
  // HTTPS proxy keeps all page assets local while exercising the Safari scheme
  // UI. Native handoff itself still requires real iOS/Android devices.
  const previewOrigin = "https://aura.browser-test.invalid";
  for (const scenario of [
    {
      name: "ios16",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
      primary: null,
      toolbar: true,
    },
    {
      name: "ios17",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350",
      primary: "Open Safari",
      returnFromBrowser: true,
    },
    {
      name: "ios26",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350",
      primary: "Open Safari",
    },
    {
      name: "android",
      ua: "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 FBAV/400.0",
      primary: "Open browser",
    },
    {
      name: "telegram-ios",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Telegram",
      instruction: "Tap the menu (⋯ or ⋮) in Telegram's browser.",
    },
    {
      name: "telegram-android",
      ua: "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 Telegram",
      instruction: "Tap the menu (⋯ or ⋮) in Telegram's browser.",
    },
    {
      name: "whatsapp-ios",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 WAiOS/2.0",
      instruction:
        "Look for the Safari icon in WhatsApp's browser toolbar. If it's missing, open the browser's menu or Share options.",
    },
    {
      name: "whatsapp-android",
      ua: "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 WA4A/2.0",
      instruction: "Tap the menu (⋯ or ⋮) in WhatsApp's browser.",
    },
    {
      name: "safari",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      normal: true,
    },
    {
      name: "ios-chrome",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1",
      normal: true,
    },
    {
      name: "android-chrome",
      ua: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36",
      normal: true,
    },
  ]) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent: scenario.ua,
      reducedMotion: "reduce",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    await intercept(context, scenario.name === "ios17" ? 2000 : 0);
    await context.route(`${previewOrigin}/**`, async (route) => {
      const path = new URL(route.request().url());
      const response = await route.fetch({ url: `${origin}${path.pathname}${path.search}` });
      if (path.pathname === "/src/lib/in-app-browser.ts") {
        const source = await response.text();
        const blocked = source.replace(
          /function launchExternalBrowser\([^)]*\)\s*\{[^}]*\}/,
          scenario.name.includes("android")
            ? "function launchExternalBrowser(url) { window.__testNativeAttempt = url; window.__testNativeAttemptCount = (window.__testNativeAttemptCount || 0) + 1; throw new Error('Native navigation blocked by test app'); }"
            : `function launchExternalBrowser(url) { window.__testNativeAttempt = url; window.__testNativeAttemptCount = (window.__testNativeAttemptCount || 0) + 1; ${scenario.returnFromBrowser ? 'Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" }); document.dispatchEvent(new Event("visibilitychange"));' : ""} }`,
        );
        assert.notEqual(
          blocked,
          source,
          "Native navigation fixture must intercept the actual module",
        );
        await route.fulfill({ response, body: blocked });
        return;
      }
      await route.fulfill({
        response,
      });
    });
    const preview = await context.newPage();
    preview.on("pageerror", (error) => errors.push(error.message));
    await preview.goto(`${previewOrigin}/sign-in#token=${russianLink.token}`);
    if (scenario.normal) {
      await preview
        .getByRole("button", { name: "Sign in as Link Test Student", exact: true })
        .waitFor();
      await preview.getByRole("heading", { name: "Welcome to Aura", exact: true }).waitFor();
      await preview.getByText("Hi, Link Test Student", { exact: true }).waitFor();
      assert.equal(await preview.locator("[data-browser-exit-guide]").count(), 0);
      await preview.getByRole("img", { name: "Aura", exact: true }).waitFor({ state: "visible" });
      await preview.screenshot({
        path: `${output}/browser-guide-${scenario.name}.png`,
        fullPage: true,
      });
    } else {
      if (scenario.primary) {
        await preview.waitForFunction(() => Boolean(window.__testNativeAttempt));
        assert.equal(
          await preview.evaluate(() => window.__testNativeAttemptCount),
          1,
          "Opening an in-app sign-in page attempts native navigation without a button tap",
        );
        if (scenario.name === "ios17")
          assert.equal(
            await preview.locator("[data-browser-exit-guide]").count(),
            0,
            "The automatic handoff does not wait for link inspection",
          );
        if (scenario.returnFromBrowser) {
          await preview.waitForTimeout(1500);
          assert.equal(
            new URL(preview.url()).pathname,
            "/sign-in",
            "A successful handoff leaves the hidden source idle",
          );
          await preview.evaluate(() => {
            Object.defineProperty(document, "visibilityState", {
              configurable: true,
              value: "visible",
            });
            document.dispatchEvent(new Event("visibilitychange"));
          });
        }
      }
      await preview.waitForURL((url) => url.pathname === "/sign-in/browser");
      await preview.getByRole("button", { name: "Continue here", exact: true }).waitFor();
      await preview.getByText("Hi, Link Test Student", { exact: true }).waitFor();
      await preview.getByRole("heading", { name: "Welcome to Aura", exact: true }).waitFor();
      await preview
        .getByText(
          scenario.name.includes("android")
            ? "Copy your sign-in link, then open your usual browser and paste it into the address bar."
            : "Copy your sign-in link, then open Safari and paste it into the address bar.",
          { exact: true },
        )
        .waitFor();
      const copyButton = preview.getByRole("button", { name: "Copy sign-in link", exact: true });
      await copyButton.waitFor();
      const opening = preview.locator("[data-browser-open-instructions]");
      const alternative = preview.locator("[data-browser-copy-alternative]");
      await opening.waitFor();
      await alternative.getByRole("heading", { name: "Or copy the link", exact: true }).waitFor();
      assert.ok((await opening.boundingBox()).y < (await alternative.boundingBox()).y);
      if (scenario.instruction)
        await opening.getByText(scenario.instruction, { exact: true }).waitFor();
      if (scenario.name === "ios26" || scenario.name === "ios17")
        await opening.getByText("Choose Open in external browser.", { exact: true }).waitFor();
      assert.ok(
        (await copyButton.boundingBox()).y <
          (await preview.getByRole("button", { name: "Continue here", exact: true }).boundingBox())
            .y,
      );
      await preview.waitForFunction(() =>
        Array.from(document.images)
          .filter((image) => image.getClientRects().length > 0)
          .every((image) => image.complete && image.naturalWidth > 0),
      );
      await preview.getByRole("img", { name: "Aura", exact: true }).waitFor({ state: "visible" });
      await preview.screenshot({
        path: `${output}/browser-guide-${scenario.name}.png`,
        fullPage: true,
      });
      if (scenario.primary) {
        // Native navigation is blocked before any user interaction. Both
        // explicit exceptions and silent rejection must reach manual help.
        assert.equal(new URLSearchParams(new URL(preview.url()).hash.slice(1)).get("handoff"), "1");
        assert.equal(
          await preview.getByRole("button", { name: scenario.primary, exact: true }).count(),
          0,
        );
        assert.ok(await preview.evaluate(() => window.__testNativeAttempt));
        assert.equal(
          new URL(preview.url()).pathname,
          "/sign-in/browser",
          "Blocked native navigation redirects to the manual browser destination",
        );
        await preview.screenshot({
          path: `${output}/browser-fallback-${scenario.name}.png`,
          fullPage: true,
        });
        assert.equal(redeems, 1, "A rejected native scheme never consumes the token");
        await preview.reload();
        await preview.getByRole("button", { name: "Copy sign-in link", exact: true }).waitFor();
        assert.equal(
          await preview.getByRole("button", { name: scenario.primary, exact: true }).count(),
          0,
        );
        assert.equal(
          await preview.evaluate(() => window.__testNativeAttemptCount || 0),
          0,
          "Reloading the fallback never repeats native navigation",
        );
        const destination = browserHandoffUrl(
          `${previewOrigin}/sign-in#token=${russianLink.token}`,
        );
        await preview.goto(destination);
        await preview.getByRole("button", { name: "Copy sign-in link", exact: true }).waitFor();
        assert.equal(
          await preview.getByRole("button", { name: scenario.primary, exact: true }).count(),
          0,
        );
        await preview.goto(destination.replace("&handoff=1", ""));
        await preview.getByRole("button", { name: "Copy sign-in link", exact: true }).waitFor();
        assert.equal(
          await preview.getByRole("button", { name: scenario.primary, exact: true }).count(),
          0,
          "The /browser route shows manual help even when its UI marker is stripped",
        );
        await preview.getByText("Hi, Link Test Student", { exact: true }).waitFor();
        assert.equal(await preview.evaluate(() => window.__testNativeAttemptCount || 0), 0);
        // Deterministic Clipboard success/denial fixtures; the HTTPS proxy
        // cannot establish real mobile app clipboard permission behavior.
        await preview.evaluate(() =>
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: async (value) => {
                window.__testCopiedLink = value;
              },
            },
          }),
        );
        await preview.getByRole("button", { name: "Copy sign-in link", exact: true }).click();
        await preview
          .getByRole("button", { name: "Link copied", exact: true })
          .waitFor({ timeout: 5000 })
          .catch(async (error) => {
            console.error(
              "Copy diagnostic",
              scenario.name,
              new URL(preview.url()).pathname,
              await preview.locator("body").innerText(),
              await preview.evaluate(() => ({
                copied: Boolean(window.__testCopiedLink),
                clipboard: typeof navigator.clipboard?.writeText,
              })),
            );
            throw error;
          });
        assert.equal(await preview.evaluate(() => window.__testCopiedLink), destination);
        // The selected URL remains usable when an app also blocks Clipboard.
        await preview.evaluate(() =>
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: async () => {
                throw new Error("Clipboard blocked by test app");
              },
            },
          }),
        );
        await preview.getByRole("button", { name: "Link copied", exact: true }).click();
        const manual = preview.getByRole("textbox", { name: "Sign-in link", exact: true });
        await manual.waitFor();
        assert.equal(await manual.inputValue(), destination);
        await manual.focus();
        assert.equal(
          await manual.evaluate((input) => input.selectionEnd - input.selectionStart),
          destination.length,
        );
      }
    }
    assert.equal(redeems, 1, "Escape guidance never redeems the token");
    assert.equal(
      await preview.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
    );
    await context.close();
  }
  assert.deepEqual(errors, []);
  assert.equal(redeems, 1);
  const russianFallbackContext = await browser.newContext({
    viewport: { width: 360, height: 800 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    reducedMotion: "reduce",
  });
  await intercept(russianFallbackContext);
  await russianFallbackContext.addInitScript(() => localStorage.setItem("gou-locale", "ru"));
  const russianFallback = await russianFallbackContext.newPage();
  russianFallback.on("pageerror", (error) => errors.push(error.message));
  await russianFallback.goto(`${origin}/sign-in#token=${russianLink.token}`);
  await russianFallback.waitForURL((url) => url.pathname === "/sign-in/browser");
  await russianFallback.getByText("Здравствуйте, Link Test Student", { exact: true }).waitFor();
  await russianFallback
    .getByText(
      "Скопируйте ссылку для входа, затем откройте Safari и вставьте её в адресную строку.",
      { exact: true },
    )
    .waitFor();
  await russianFallback.getByRole("button", { name: "Скопировать ссылку", exact: true }).waitFor();
  assert.equal(
    await russianFallback.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true,
  );
  await russianFallback.screenshot({
    path: `${output}/browser-fallback-russian.png`,
    fullPage: true,
  });
  await db.query("update profiles set full_name=null where id=$1", [student.id]);
  await russianFallback.reload();
  await russianFallback
    .getByRole("heading", { name: "Добро пожаловать в Aura", exact: true })
    .waitFor();
  assert.equal(
    await russianFallback.getByText("Здравствуйте, Link Test Student", { exact: true }).count(),
    0,
    "Students without a display name receive a generic welcome",
  );
  await db.query("update profiles set full_name=$1 where id=$2", [student.full_name, student.id]);
  assert.equal(redeems, 1, "Personalized and unnamed browser fallback pages leave the link unused");
  await russianFallbackContext.close();
  await db.query(
    "update private.student_login_links set created_at=now()-interval '8 days',expires_at=now()-interval '1 day' where token_hash=$1",
    [await hashToken(russianLink.token)],
  );
  // Fast terminal inspection must not erase the fragment before the native
  // attempt's timer reaches manual help. Exercise silent and throwing failures.
  for (const scenario of [
    {
      name: "ios-terminal",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350",
    },
    {
      name: "android-terminal",
      ua: "Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 FBAV/400.0",
      throws: true,
    },
    {
      name: "ios16-terminal",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
      noLaunch: true,
    },
    {
      name: "browser-terminal",
      ua: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36",
      normal: true,
    },
  ]) {
    const context = await browser.newContext({
      userAgent: scenario.ua,
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    await intercept(context);
    await context.route(`${previewOrigin}/**`, async (route) => {
      const path = new URL(route.request().url());
      const response = await route.fetch({ url: `${origin}${path.pathname}${path.search}` });
      if (path.pathname === "/src/lib/in-app-browser.ts") {
        const source = await response.text();
        const blocked = source.replace(
          /function launchExternalBrowser\([^)]*\)\s*\{[^}]*\}/,
          `function launchExternalBrowser(url) { window.__testNativeAttempt = url; window.__testNativeAttemptCount = (window.__testNativeAttemptCount || 0) + 1; ${scenario.throws ? "throw new Error('Blocked native navigation');" : ""} }`,
        );
        assert.notEqual(blocked, source);
        return route.fulfill({ response, body: blocked });
      }
      return route.fulfill({ response });
    });
    const terminal = await context.newPage();
    terminal.on("pageerror", (error) => errors.push(error.message));
    for (const fixture of [
      {
        token: new URLSearchParams(new URL(link).hash.slice(1)).get("token"),
        title: "This link has already been used.",
      },
      { token: russianLink.token, title: "This link has expired." },
    ]) {
      const before = redeems;
      await terminal.goto(`${previewOrigin}/sign-in#token=${fixture.token}`);
      await terminal.getByRole("heading", { name: fixture.title, exact: true }).waitFor();
      if (scenario.normal) {
        assert.equal(await terminal.locator("[data-browser-exit-guide]").count(), 0);
        const portal = terminal.getByRole("link", { name: "Continue to portal", exact: true });
        await portal.waitFor();
        assert.equal(await portal.getAttribute("href"), "/portal");
        await portal.click();
        await terminal.waitForURL((url) => url.pathname === "/login");
      } else {
        await terminal.waitForURL((url) => url.pathname === "/sign-in/browser");
        await terminal.getByRole("button", { name: "Copy sign-in link", exact: true }).waitFor();
        await terminal.waitForFunction(() => {
          const opening = document.querySelector("[data-browser-open-instructions]");
          const copying = document.querySelector("[data-browser-copy-alternative]");
          return (
            opening &&
            copying &&
            opening.getClientRects().length > 0 &&
            copying.getClientRects().length > 0 &&
            opening.getBoundingClientRect().bottom <= copying.getBoundingClientRect().top
          );
        });
        assert.equal(
          await terminal.getByRole("button", { name: "Continue here", exact: true }).count(),
          0,
        );
        assert.equal(
          new URLSearchParams(new URL(terminal.url()).hash.slice(1)).get("token"),
          fixture.token,
        );
        if (!scenario.noLaunch) {
          assert.equal(await terminal.evaluate(() => window.__testNativeAttemptCount), 1);
          await terminal.getByRole("button", { name: "Continue to browser", exact: true }).click();
          assert.equal(await terminal.evaluate(() => window.__testNativeAttemptCount), 2);
          assert.ok(
            (await terminal.evaluate(() => window.__testNativeAttempt)).includes(fixture.token),
          );
        }
        await terminal.screenshot({
          path: `${output}/${scenario.name}-${fixture.title.includes("expired") ? "expired" : "used"}.png`,
          fullPage: true,
        });
        await terminal.reload();
        await terminal.getByRole("heading", { name: fixture.title, exact: true }).waitFor();
        assert.equal(await terminal.evaluate(() => window.__testNativeAttemptCount || 0), 0);
      }
      assert.equal(redeems, before, "Terminal links never attempt redemption");
    }
    await context.close();
  }
  for (const ua of [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36",
  ]) {
    const next = await fixtureLink();
    const destination = browserHandoffUrl(`${origin}/sign-in#token=${next.token}`);
    const browserDestination = await browser.newContext({ userAgent: ua, reducedMotion: "reduce" });
    await intercept(browserDestination);
    const landed = await browserDestination.newPage();
    landed.on("pageerror", (error) => errors.push(error.message));
    const before = redeems;
    await landed.goto(destination);
    await landed.waitForURL(`${origin}/portal`);
    await landed
      .getByText("Link Test Student", { exact: true })
      .first()
      .waitFor({ state: "attached" });
    assert.equal(
      redeems,
      before + 1,
      "A browser destination signs in exactly once after link validation",
    );
    await landed.reload();
    await landed
      .getByText("Link Test Student", { exact: true })
      .first()
      .waitFor({ state: "attached" });
    assert.equal(redeems, before + 1, "The browser destination saves the session on this browser");
    await landed.goto(destination);
    await landed
      .getByRole("heading", { name: "This link has already been used.", exact: true })
      .waitFor();
    assert.equal(redeems, before + 1, "A browser destination never retries a consumed link");
    await landed.getByRole("link", { name: "Continue to portal", exact: true }).click();
    await landed.waitForURL(`${origin}/portal`);
    assert.equal(redeems, before + 1, "Continuing to the portal uses the saved session");
    await browserDestination.close();
  }
  const switchLink = await fixtureLink();
  const confirmation = await browser.newContext({ reducedMotion: "reduce" });
  await intercept(confirmation);
  await confirmation.addInitScript(
    ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
    { key, session: adminSession },
  );
  const switching = await confirmation.newPage();
  const beforeSwitch = redeems;
  await switching.goto(browserHandoffUrl(`${origin}/sign-in#token=${switchLink.token}`));
  await switching
    .getByText(
      "You're signed in as Link Test Admin. Continuing will switch to the account for this link.",
      { exact: true },
    )
    .waitFor();
  assert.equal(
    redeems,
    beforeSwitch,
    "A browser destination never switches an existing account automatically",
  );
  await switching
    .getByRole("button", { name: "Sign in as Link Test Student", exact: true })
    .click();
  await switching.waitForURL(`${origin}/portal`);
  assert.equal(redeems, beforeSwitch + 1);
  await confirmation.close();
  const failureLink = await fixtureLink();
  const failedDestination = await browser.newContext({ reducedMotion: "reduce" });
  await intercept(failedDestination);
  const failed = await failedDestination.newPage();
  const beforeFailure = redemptions;
  failSession = true;
  await failed.goto(browserHandoffUrl(`${origin}/sign-in#token=${failureLink.token}`));
  await failed
    .getByRole("heading", { name: "This link has already been used.", exact: true })
    .waitFor();
  assert.equal(
    redemptions,
    beforeFailure + 1,
    "A failed browser-destination exchange is consumed once and never loops",
  );
  failSession = false;
  await failedDestination.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: admin student/teacher creation/copy/replacement/revocation, non-consuming browser guidance, blocked native handoff, persistent copy fallback, clipboard rejection, browser-destination sign-in/session restoration, real SQL redemption/replay/expiry, translations, reduced motion and mobile width",
  );
  await anonymous.close();
  await adminContext.close();
} catch (error) {
  console.error("Browser errors:", errors);
  throw error;
} finally {
  await browser.close();
  await db.close();
}
