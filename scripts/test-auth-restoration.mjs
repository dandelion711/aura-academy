// Real SDK, synthetic Auth responses: expired credentials survive an outage and
// reconnect restores access without a password or a second one-time-link redemption.
import assert from "node:assert/strict";
import { mock } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { createAuthSession } from "../src/lib/auth-session.ts";
import { createPwaHandoffClient } from "../src/lib/pwa-handoff.ts";

const id = "10000000-0000-4000-8000-000000000001";
function jwt(expiry) {
  return (
    [
      { alg: "HS256", typ: "JWT" },
      { sub: id, exp: expiry },
    ]
      .map((value) => Buffer.from(JSON.stringify(value)).toString("base64url"))
      .join(".") + ".test"
  );
}
const old = Math.floor(Date.now() / 1000) - 3600;
const user = {
  id,
  email: "restoration@example.invalid",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: {},
  user_metadata: {},
  created_at: new Date().toISOString(),
};
const stored = new Map([
  [
    "test-auth",
    JSON.stringify({
      access_token: jwt(old),
      refresh_token: "synthetic-refresh",
      expires_at: old,
      user,
    }),
  ],
]);
let unavailable = true;
let refreshCalls = 0;
const client = createClient("https://example.invalid", "synthetic-public-key", {
  auth: {
    storageKey: "test-auth",
    persistSession: true,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: (key) => stored.delete(key),
    },
  },
  global: {
    fetch: async (url) => {
      assert.equal(new URL(url).searchParams.get("grant_type"), "refresh_token");
      refreshCalls++;
      return unavailable
        ? Response.json({ message: "Temporary service outage" }, { status: 503 })
        : Response.json({
            access_token: jwt(Math.floor(Date.now() / 1000) + 3600),
            refresh_token: "renewed-refresh",
            expires_in: 3600,
            token_type: "bearer",
            user,
          });
    },
  },
});
const handoff = createPwaHandoffClient({
  auth: client.auth,
  installed: () => true,
  fetch: async () => {
    throw new Error("Existing credentials must not redeem an install ticket");
  },
});
let state;
let profileReady;
const recoveredProfile = new Promise((resolve) => {
  profileReady = resolve;
});
const owner = createAuthSession({
  restore: handoff.restore,
  publish: (next) => {
    state = next;
    if (next.user) profileReady();
  },
  authenticate: async () => {
    throw new Error("Password sign-in must not run");
  },
  loadProfile: async () => ({
    id,
    role: "student",
    name: "Restoration Student",
    initials: "RS",
    email: user.email,
  }),
});
owner.activate(null);
const subscription = client.auth.onAuthStateChange((event, session) =>
  owner.handleEvent(event, session),
).data.subscription;
const warn = console.warn;
console.warn = () => {};
try {
  await owner.restore();
  assert.equal(stored.has("test-auth"), true);
  assert.equal(state.user, null);
  assert.equal(
    state.canRetry,
    true,
    "outage retains a recoverable startup instead of redirecting to login",
  );
  unavailable = false;
  // The SDK deliberately caches failed refresh results for a cooldown. Model a
  // later reconnect without waiting several minutes or bypassing that protection.
  mock.timers.enable({ apis: ["Date"], now: Date.now() });
  mock.timers.tick(5 * 60 * 1000);
  await owner.retry();
  // SDK refresh events own their asynchronous profile read; restoration may
  // finish before that read paints the account.
  let recoveryTimeout;
  try {
    await Promise.race([
      recoveredProfile,
      new Promise((_, reject) => {
        recoveryTimeout = setTimeout(
          () => reject(new Error("Recovered profile did not load")),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(recoveryTimeout);
  }
  assert.equal(state.user?.id, id);
  assert.equal(state.canRetry, false);
  assert.equal(JSON.parse(stored.get("test-auth")).refresh_token, "renewed-refresh");
  console.log(
    `Real SDK startup recovery passed (${refreshCalls} refresh requests, no password login or install-ticket redemption).`,
  );
} finally {
  subscription.unsubscribe();
  owner.dispose();
  await client.auth.stopAutoRefresh();
  console.warn = warn;
  mock.timers.reset();
}
