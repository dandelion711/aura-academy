// Read-only release smoke check. No account tokens or login links are needed.
import assert from "node:assert/strict";

const address = process.argv[2];
if (!address)
  throw new Error("Usage: node scripts/verify-pwa-handoff-deployment.mjs https://your-site");
const origin = new URL(address).origin;
const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);
assert.ok(origin.startsWith("https://") || local, "Use HTTPS for a deployed cookie bridge");
const read = (path, options = {}) =>
  fetch(new URL(path, origin), {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    ...options,
  });
async function post(body, requestOrigin = origin) {
  return read("/api/pwa-handoff", {
    method: "POST",
    headers: { Origin: requestOrigin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// A server build without the route fails here before any browser/account test.
const missing = await post({ action: "redeem", retrySecret: "a".repeat(43) });
assert.equal(missing.status, 200, "The deployment must include POST /api/pwa-handoff");
assert.match(missing.headers.get("content-type") ?? "", /application\/json/);
assert.match(missing.headers.get("cache-control") ?? "", /no-store/);
assert.deepEqual(await missing.json(), { state: "missing" });

// Checks the deployed route can reach Auth; no grant/session is created.
const unauthenticated = await post({ action: "prepare" });
assert.equal(
  unauthenticated.status,
  401,
  "Unauthenticated issuance must reach the protected backend",
);
assert.equal((await unauthenticated.json()).error, "authentication_required");
const crossSite = await post(
  { action: "redeem", retrySecret: "a".repeat(43) },
  "https://untrusted.example",
);
assert.equal(crossSite.status, 403, "The cookie bridge must reject cross-origin requests");

const manifest = await read("/manifest.webmanifest");
assert.equal(manifest.status, 200);
const metadata = await manifest.json();
assert.equal(metadata.start_url, "/portal");
assert.equal(metadata.display, "standalone");

// Both halves must be live: a new server with an old browser bundle still fails.
const page = await read("/login");
assert.equal(page.status, 200);
const html = await page.text();
const entries = [...html.matchAll(/(?:src|href)=["']([^"']*\/assets\/index-[^"']+\.js)["']/g)].map(
  (match) => match[1],
);
assert.ok(entries.length, "Login page must link the application entry bundle");
let currentClient = false;
for (const entry of new Set(entries)) {
  const response = await read(entry);
  assert.equal(response.status, 200);
  const source = await response.text();
  if (source.includes("/api/pwa-handoff") && source.includes("aura-pwa-handoff-retry"))
    currentClient = true;
}
assert.ok(currentClient, "The deployed browser bundle must include PWA session restoration");
console.log(
  `PWA release check passed for ${origin}: cookie route, Auth protection, origin checks, manifest and client restoration are deployed together. Native Safari cookie copying still requires an Add to Dock test.`,
);
