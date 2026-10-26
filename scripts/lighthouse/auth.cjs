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
  try {
    const profileResponse = page.waitForResponse(
      (response) => {
        const requestUrl = new URL(response.url());
        return (
          requestUrl.pathname === "/rest/v1/profiles" &&
          requestUrl.searchParams.has("id") &&
          response.request().method() === "GET"
        );
      },
      { timeout: 60_000 },
    );
    // A later URL can restore the session established for the first URL.
    // Observe its profile lookup before navigation so both paths verify the role.
    void profileResponse.catch(() => {});
    const login = new URL("/login", target);
    if (target.pathname === "/certificates") login.searchParams.set("returnTo", "/certificates");
    await page.goto(login.href, { waitUntil: "networkidle0" });
    if (await page.$("#email")) {
      await page.type("#email", expected.email);
      await page.type("#password", expected.password);
      await page.locator("button[type='submit']").click();
    }
    const response = await profileResponse;
    if (!response.ok()) throw new Error("Audit profile lookup failed.");
    const data = await response.json();
    verifyProfile(Array.isArray(data) ? data[0] : data, expected);
    await waitForWorkspace(page, target.pathname);
    // Confirm a real session survives navigation before letting Lighthouse use it.
    await page.reload({ waitUntil: "networkidle0" });
    await waitForWorkspace(page, target.pathname);
    // Retain the login session, but don't carry a preloaded HTTP/SW cache into the audit.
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
  } catch {
    // Browser errors can include account details. Never put them in uploaded command logs.
    throw new Error(`The ${expected.role} portal login or dashboard readiness check failed.`);
  } finally {
    await page.close();
  }
}

module.exports = authenticate;
module.exports.credentials = credentials;
module.exports.verifyProfile = verifyProfile;
module.exports.waitForWorkspace = waitForWorkspace;
