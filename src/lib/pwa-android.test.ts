// Contract tests with the real Auth SDK and synthetic storage/network. These
// cover shared browser storage, not OEM installation or an Android device.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { createPwaHandoffClient } from "./pwa-handoff.ts";

const user = {
  id: "10000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "android@example.invalid",
  app_metadata: {},
  user_metadata: {},
  created_at: "2026-01-01T00:00:00.000Z",
};
const jwt = (expiry: number) =>
  [
    { alg: "HS256", typ: "JWT" },
    { sub: user.id, exp: expiry },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".") + ".synthetic";

test("shared-store Android app and shortcut reopen a saved login and rotate an expired token", async () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  let refreshes = 0;
  const expires = Math.floor(Date.now() / 1000) + 3600;
  values.set(
    "android-auth",
    JSON.stringify({
      access_token: jwt(expires),
      refresh_token: "original-refresh",
      expires_at: expires,
      user,
    }),
  );
  const makeClient = () =>
    createClient("https://android.example.invalid", "synthetic-public-key", {
      auth: {
        storage,
        storageKey: "android-auth",
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          assert.equal(url.pathname, "/auth/v1/token");
          assert.equal(
            url.searchParams.get("grant_type"),
            "refresh_token",
            "never consume another magic link",
          );
          assert.equal(JSON.parse(String(init?.body)).refresh_token, "original-refresh");
          refreshes++;
          return Response.json({
            access_token: jwt(expires),
            refresh_token: "rotated-refresh",
            expires_in: 3600,
            token_type: "bearer",
            user,
          });
        },
      },
    });
  const browser = makeClient();
  try {
    assert.equal((await browser.auth.getSession()).data.session?.user.id, user.id);
    assert.equal(refreshes, 0);
  } finally {
    await browser.auth.stopAutoRefresh();
  }

  // Model a later cold start with an expired access token. Whether the hosted
  // Auth server permits a 90-day idle refresh is a separate server setting.
  const saved = JSON.parse(values.get("android-auth")!);
  const old = Math.floor(Date.now() / 1000) - 90 * 86400;
  values.set("android-auth", JSON.stringify({ ...saved, access_token: jwt(old), expires_at: old }));
  for (const installed of [true, false]) {
    const reopened = makeClient();
    try {
      const handoff = createPwaHandoffClient({
        auth: reopened.auth,
        installed: () => installed,
        fetch: async () => {
          throw new Error("Shared storage must not redeem an install cookie");
        },
      });
      const session = await handoff.restore();
      assert.equal(session?.user.id, user.id);
      assert.equal(session?.refresh_token, "rotated-refresh");
    } finally {
      await reopened.auth.stopAutoRefresh();
    }
  }
  assert.equal(refreshes, 1);
  assert.equal(JSON.parse(values.get("android-auth")!).refresh_token, "rotated-refresh");
});

test("an ordinary browser shortcut cannot invent login in a separate empty browser store", async () => {
  const sdk = createClient("https://android.example.invalid", "synthetic-public-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async () => {
        throw new Error("No credentials authorize a request");
      },
    },
  });
  try {
    const handoff = createPwaHandoffClient({
      auth: sdk.auth,
      installed: () => false,
      fetch: async () => {
        throw new Error("A tab must not redeem an install ticket");
      },
    });
    assert.equal(await handoff.restore(), null);
  } finally {
    await sdk.auth.stopAutoRefresh();
  }
});
