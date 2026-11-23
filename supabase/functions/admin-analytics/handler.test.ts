import test from "node:test";
import assert from "node:assert/strict";
import { createAnalyticsHandler } from "./handler.ts";
import { analyticsFixture } from "../../../src/lib/analytics/demo.ts";
const now = "2026-11-25T12:00:00Z";
const query = {
  from: "2026-11-01",
  to: "2026-11-30",
  timezone: "UTC",
  courseId: "",
  tab: "students",
  page: 1,
  search: "",
};
function request(body: unknown = query, authorized = true) {
  return new Request("https://example.invalid/analytics", {
    method: "POST",
    headers: authorized ? { Authorization: "Bearer synthetic" } : {},
    body: JSON.stringify(body),
  });
}
test("authorization happens before financial loading and uses current active admin role", async () => {
  for (const profile of [
    null,
    { role: "teacher", status: "active" },
    { role: "student", status: "active" },
    { role: "admin", status: "inactive" },
  ]) {
    let loaded = false;
    const handler = createAnalyticsHandler({
      authorize: async () => profile,
      load: async () => {
        loaded = true;
        return analyticsFixture(now);
      },
    });
    assert.equal((await handler(request({ ...query, role: "admin" }))).status, profile ? 403 : 401);
    assert.equal(loaded, false);
  }
  const handler = createAnalyticsHandler({
    authorize: async () => {
      throw Error("must not authenticate");
    },
    load: async () => analyticsFixture(now),
  });
  assert.equal((await handler(request(query, false))).status, 401);
});
test("bad periods rejected before loading and success returns only aggregate/page data", async () => {
  let loads = 0;
  const handler = createAnalyticsHandler({
    authorize: async () => ({ role: "admin", status: "active" }),
    load: async () => {
      loads++;
      return analyticsFixture(now);
    },
    now: () => now,
  });
  assert.equal((await handler(request({ ...query, from: "2025-01-01" }))).status, 400);
  assert.equal(loads, 0);
  const response = await handler(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const result = await response.json();
  assert.equal(result.rows.length, 6);
  assert.equal(result.summary.billed.AED, 1920000);
  assert.equal(result.state, undefined);
  assert.equal(result.audit, undefined);
  assert.equal((await handler(request({ ...query, courseId: "missing" }))).status, 400);
});
test("infrastructure errors never expose privileged details", async () => {
  const handler = createAnalyticsHandler({
    authorize: async () => ({ role: "admin", status: "active" }),
    load: async () => {
      throw Error("secret connection details");
    },
  });
  const response = await handler(request());
  assert.equal(response.status, 500);
  assert.equal((await response.text()).includes("secret"), false);
});
test("rup-rate action serves the stored backend exchange rate immediately", async () => {
  let loadedLedger = false;
  const handler = createAnalyticsHandler({
    authorize: async () => ({ role: "admin", status: "active" }),
    load: async () => {
      loadedLedger = true;
      return analyticsFixture(now);
    },
    rupRate: async () => ({ date: "2026-11-23", base: "USD", quote: "RUP", rate: 16.1 }),
  });
  const response = await handler(request({ action: "rup-rate" }));
  assert.equal(response.status, 200);
  assert.equal(loadedLedger, false);
  assert.deepEqual(await response.json(), {
    date: "2026-11-23",
    base: "USD",
    quote: "RUP",
    rate: 16.1,
  });
});
