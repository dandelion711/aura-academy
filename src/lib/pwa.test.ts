import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applicationServerKey,
  isAppleMobile,
  notificationPath,
  sameApplicationServerKey,
  updateAppBadge,
} from "./pwa.ts";
import {
  deliveryResult,
  isPushEndpoint,
  portalPushPath,
} from "../../supabase/functions/web-push/policy.ts";

test("recognizes iPhones and iPads with a desktop user agent", () => {
  assert.equal(isAppleMobile("iPhone", "iPhone", 5), true);
  assert.equal(isAppleMobile("Macintosh", "MacIntel", 5), true);
  assert.equal(isAppleMobile("Macintosh", "MacIntel", 0), false);
  assert.equal(isAppleMobile("Android", "Linux", 5), false);
});

test("notification navigation stays on the portal of this origin", () => {
  assert.equal(
    notificationPath("/portal?view=reports&report=123", "https://aura.test"),
    "/portal?view=reports&report=123",
  );
  for (const path of [
    "https://attacker.test/portal",
    "//attacker.test/portal",
    "javascript:alert(1)",
    "/login",
    "/portal-other",
  ])
    assert.equal(notificationPath(path, "https://aura.test"), "/portal");
});

test("VAPID keys must be uncompressed P-256 keys, and rotation is detectable", () => {
  const raw = new Uint8Array(65);
  raw[0] = 4;
  const encoded = Buffer.from(raw).toString("base64url");
  const key = applicationServerKey(encoded);
  assert.deepEqual(key, raw);
  assert.equal(sameApplicationServerKey(key.buffer, key), true);
  const rotated = key.slice();
  rotated[10] = 1;
  assert.equal(sameApplicationServerKey(rotated.buffer, key), false);
  assert.equal(sameApplicationServerKey(null, key), false);
  for (const value of ["", "YOUR_KEY", "A".repeat(87), encoded + "="])
    assert.throws(() => applicationServerKey(value));
});

test("push endpoints cannot be used for SSRF or custom ports", () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/test",
    "https://web.push.apple.com/Q123",
    "https://updates.push.services.mozilla.com/wpush/v2/test",
  ])
    assert.equal(isPushEndpoint(endpoint), true);
  for (const endpoint of [
    "http://fcm.googleapis.com/token",
    "https://127.0.0.1/token",
    "https://fcm.googleapis.com.attacker.test/token",
    "https://fcm.googleapis.com@attacker.test/token",
    "https://attacker@fcm.googleapis.com/token",
    "https://fcm.googleapis.com:8443/token",
    "https://fcm.googleapis.com/",
    "https://web.push.apple.com/token#secret",
  ])
    assert.equal(isPushEndpoint(endpoint), false, endpoint);
});

test("push links preserve allowed targets without accepting arbitrary destinations", () => {
  assert.equal(
    portalPushPath({ view: "homework", lesson: "a/b", url: "https://evil.test", body: "private" }),
    "/portal?view=homework&lesson=a%2Fb",
  );
  assert.equal(
    portalPushPath({ view: "performance", cohort: "course-id", evaluation: "midterm" }),
    "/portal?view=performance&cohort=course-id&evaluation=midterm",
  );
  assert.equal(portalPushPath({ evaluation: "https://evil.test" }), "/portal");
  assert.equal(portalPushPath(null), "/portal");
  assert.equal(portalPushPath({ view: "a".repeat(81), lesson: { nested: true } }), "/portal");
});

test("expired subscriptions are removed; transient failures retry", () => {
  for (const status of [404, 410]) assert.equal(deliveryResult(status), "expired");
  for (const status of [undefined, 408, 429, 401, 403, 500, 503])
    assert.equal(deliveryResult(status), "retry");
  for (const status of [400, 413]) assert.equal(deliveryResult(status), "failed");
});

test("badge APIs stay untouched until permission and explicit opt-in both exist", (t) => {
  const descriptors = Object.fromEntries(
    ["navigator", "Notification", "localStorage"].map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  t.after(() => {
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  let permission = "default",
    owner: string | null = null;
  const calls: number[] = [];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      setAppBadge: async (count: number) => {
        calls.push(count);
      },
      clearAppBadge: async () => {
        calls.push(0);
      },
    },
  });
  Object.defineProperty(globalThis, "Notification", {
    configurable: true,
    value: {
      get permission() {
        return permission;
      },
    },
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => owner },
  });
  updateAppBadge(4);
  updateAppBadge(0);
  permission = "granted";
  updateAppBadge(4);
  updateAppBadge(0);
  assert.deepEqual(calls, [], "Permission alone does not imply notification opt-in");
  owner = "account";
  updateAppBadge(4);
  updateAppBadge(0);
  assert.deepEqual(calls, [4, 0]);
  permission = "denied";
  updateAppBadge(4);
  assert.deepEqual(calls, [4, 0]);
});
