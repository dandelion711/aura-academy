const { existsSync } = require("node:fs");

function credentials(env = process.env) {
  const role = env.LHCI_PROFILE;
  if (!["student", "teacher", "admin"].includes(role)) {
    throw new Error("Authenticated audits require LHCI_PROFILE=student, teacher, or admin.");
  }
  if (!env.LHCI_EMAIL?.trim() || !env.LHCI_PASSWORD) {
    throw new Error(
      `Missing ${role} audit credentials. Configure LHCI_${role.toUpperCase()}_EMAIL and LHCI_${role.toUpperCase()}_PASSWORD GitHub secrets, or LHCI_EMAIL and LHCI_PASSWORD locally.`,
    );
  }
  if (!env.CHROME_PATH || !existsSync(env.CHROME_PATH)) {
    throw new Error("Set CHROME_PATH to an installed Chrome executable for portal audits.");
  }
  return { role, email: env.LHCI_EMAIL.trim().toLowerCase(), password: env.LHCI_PASSWORD };
}

function verifyProfile(profile, expected) {
  if (
    !profile?.id ||
    profile.role !== expected.role ||
    profile.status !== "active" ||
    profile.email?.toLowerCase() !== expected.email
  ) {
    throw new Error(
      "The audit account must have an active profile with the expected email and role.",
    );
  }
}

async function waitForWorkspace(page, pathname) {
  await page.waitForFunction(
    (pathname) => {
      const certificate = pathname === "/certificates";
      const workspace = document.querySelector(
        certificate
          ? "#certificate-content[data-ready='true']"
          : ".learning-workspace #portal-content",
      );
      return (
        location.pathname === pathname &&
        workspace &&
        (certificate || workspace.querySelector(".widget-boundary[data-ready='true']")) &&
        !workspace.matches("[aria-busy='true'], [data-failed='true']") &&
        !workspace.querySelector("[aria-busy='true'], [data-failed='true'], [role='alert']")
      );
    },
    { timeout: 60_000 },
    pathname,
  );
}

function isProfileLookup(response) {
  try {
    const requestUrl = new URL(response.url());
    return (
      requestUrl.pathname === "/rest/v1/profiles" &&
      requestUrl.searchParams.has("id") &&
      response.request().method() === "GET"
    );
  } catch {
    return false;
  }
}

function waitForProfileLookup(page, timeoutMs = 60_000) {
  let settled = false;
  let nonOkCount = 0;
  let failureTimer = null;
  let timeoutTimer = null;
  let onResponse = null;

  const cleanup = () => {
    if (failureTimer) clearTimeout(failureTimer);
    if (timeoutTimer) clearTimeout(timeoutTimer);
    if (onResponse) page.off("response", onResponse);
  };

  return new Promise((resolve, reject) => {
    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const succeed = (response) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(response);
    };

    timeoutTimer = setTimeout(() => {
      const error = new Error("Timed out waiting for profile lookup.");
      error.name = "TimeoutError";
      fail(error);
    }, timeoutMs);

    onResponse = (response) => {
      if (!isProfileLookup(response)) return;
      if (response.ok()) {
        succeed(response);
        return;
      }
      nonOkCount += 1;
      // Allow the app's single automatic retry on a transient 401 (e.g. PGRST303 clock skew).
      const graceMs = response.status() === 401 && nonOkCount === 1 ? 3_000 : 500;
      if (failureTimer) clearTimeout(failureTimer);
      failureTimer = setTimeout(() => {
        const error = new Error(`Profile lookup returned HTTP ${response.status()}.`);
        error.name = `HTTP${response.status()}`;
        fail(error);
      }, graceMs);
    };

    page.on("response", onResponse);
  });
}

async function waitForRedirectOrSettle(page, pathname, settleMs = 1_500) {
  try {
    await page.waitForFunction(
      (expectedPath) => location.pathname === expectedPath,
      { timeout: settleMs },
      pathname,
    );
    return true;
  } catch {
    return false;
  }
}

async function authenticate(browser, { url }) {
  const expected = credentials();
  const target = new URL(url);
  if (!["/portal", "/certificates"].includes(target.pathname)) {
    throw new Error("Unknown authenticated audit destination.");
  }
  if (
    target.protocol !== "https:" &&
    !(target.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname))
  ) {
    throw new Error("Portal audit credentials require HTTPS, except on localhost.");
  }
  const page = await browser.newPage();
  let stage = "init";
  try {
    // A later URL can restore the session established for the first URL.
    // Observe its profile lookup before navigation so both paths verify the role.
    const profileResponse = waitForProfileLookup(page, 60_000);
    void profileResponse.catch(() => {});

    stage = "goto-login";
    const login = new URL("/login", target);
    if (target.pathname === "/certificates") login.searchParams.set("returnTo", "/certificates");
    await page.goto(login.href, { waitUntil: "domcontentloaded", timeout: 60_000 });

    stage = "wait-login-or-redirect";
    await page.waitForFunction(
      (expectedPath) =>
        location.pathname === expectedPath || Boolean(document.querySelector("#email")),
      { timeout: 60_000 },
      target.pathname,
    );

    // Give a restored session a brief window to redirect before touching the login form,
    // avoiding a race where #email unmounts mid-submit.
    const alreadyRedirected =
      new URL(page.url()).pathname === target.pathname ||
      (await waitForRedirectOrSettle(page, target.pathname, 1_500));

    if (!alreadyRedirected && (await page.$("#email"))) {
      stage = "submit-login";
      try {
        await page.type("#email", expected.email);
        await page.type("#password", expected.password);
        await page.locator("button[type='submit']").setTimeout(15_000).click();
      } catch (submitError) {
        if (new URL(page.url()).pathname !== target.pathname) throw submitError;
      }
    }

    stage = "profile-lookup";
    const response = await profileResponse;
    if (!response.ok()) throw new Error("Audit profile lookup failed.");
    const data = await response.json();
    stage = "verify-profile";
    verifyProfile(Array.isArray(data) ? data[0] : data, expected);

    stage = "wait-workspace";
    await waitForWorkspace(page, target.pathname);

    // Confirm a real session survives navigation before letting Lighthouse use it.
    stage = "reload";
    await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });

    stage = "wait-workspace-after-reload";
    await waitForWorkspace(page, target.pathname);

    // Retain the login session, but don't carry a preloaded HTTP/SW cache into the audit.
    stage = "clear-cache";
    const client = await page.createCDPSession();
    try {
      await client.send("Network.clearBrowserCache");
      await client.send("Storage.clearDataForOrigin", {
        origin: target.origin,
        storageTypes: "cache_storage,service_workers",
      });
    } finally {
      await client.detach();
    }
  } catch (error) {
    // Browser errors can include account details. Log only the safe stage and error type.
    const kind =
      error && typeof error.name === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(error.name)
        ? error.name
        : "Error";
    throw new Error(
      `The ${expected.role} portal login or dashboard readiness check failed (${stage}: ${kind}).`,
    );
  } finally {
    await page.close();
  }
}

module.exports = authenticate;
module.exports.credentials = credentials;
module.exports.verifyProfile = verifyProfile;
module.exports.waitForWorkspace = waitForWorkspace;
