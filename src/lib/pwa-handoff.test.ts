import { test } from "node:test";
import assert from "node:assert/strict";
import type { Session } from "@supabase/supabase-js";
import { createPwaHandoffClient } from "./pwa-handoff.ts";
import { createHandoffProxy } from "./pwa-handoff-server.ts";
import {
  createHandoffHandler,
  type HandoffServices,
} from "../../supabase/functions/pwa-session-handoff/handler.ts";
import { createReceiptCipher } from "../../supabase/functions/pwa-session-handoff/receipt.ts";

const browserSession = {
  user: { id: "user-a" },
  access_token: "browser-access",
  refresh_token: "browser-refresh",
} as Session;
const appSession = {
  ...browserSession,
  access_token: "app-access",
  refresh_token: "app-refresh",
} as Session;
const ticket = "t".repeat(43);
const expires = new Date(Date.now() + 86400000).toISOString();
function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}
function auth(initial: Session | null = null) {
  let session = initial;
  let saves = 0;
  return {
    getSession: async () => ({ data: { session }, error: null }),
    setSession: async (tokens: { access_token: string; refresh_token: string }) => {
      saves++;
      session = { ...appSession, ...tokens };
      return { data: { session, user: session.user }, error: null };
    },
    saves: () => saves,
  };
}
function request(action: string, overrides: Record<string, string> = {}) {
  return new Request("https://aura-academy.uk/api/pwa-handoff", {
    method: "POST",
    headers: {
      Origin: "https://aura-academy.uk",
      "Content-Type": "application/json",
      ...overrides,
    },
    body: JSON.stringify({ action, retrySecret: "r".repeat(43), token: "attacker-body-token" }),
  });
}

test("cookie bridge hides credentials, protects origin, and reads only the HttpOnly cookie", async () => {
  const calls: Record<string, unknown>[] = [];
  const proxy = createHandoffProxy({
    url: "https://backend.invalid",
    key: "public-key",
    fetch: async (_url, init) => {
      calls.push(JSON.parse(init!.body as string));
      return Response.json({ state: "ready", token: ticket, expires_at: expires });
    },
  });
  const ready = await proxy(request("prepare"));
  const cookie = ready.headers.get("Set-Cookie")!;
  assert.match(cookie, /Secure; HttpOnly; SameSite=Lax/);
  assert.match(cookie, /Path=\//);
  assert.equal((await ready.json()).token, undefined);
  assert.equal(ready.headers.get("Cache-Control"), "no-store");
  await proxy(request("status", { Cookie: `__Host-aura-pwa-handoff=${ticket}` }));
  assert.equal(calls[1].token, ticket);
  const blocked = await proxy(request("redeem", { Origin: "https://attacker.invalid" }));
  assert.equal(blocked.status, 403);
  assert.equal(calls.length, 2);
  const missing = await proxy(request("redeem"));
  assert.equal((await missing.json()).state, "missing");
  assert.equal(calls.length, 2);
});

test("redemption leaves its cookie until the client acknowledges a saved session", async () => {
  const proxy = createHandoffProxy({
    url: "https://backend.invalid",
    key: "public-key",
    fetch: async () => Response.json({ state: "complete", session: appSession }),
  });
  const response = await proxy(request("redeem", { Cookie: `__Host-aura-pwa-handoff=${ticket}` }));
  assert.equal(response.headers.get("Set-Cookie"), null);
  const ack = await proxy(request("ack"));
  assert.match(ack.headers.get("Set-Cookie")!, /Max-Age=0/);
});

test("a new installed store saves its own session and coalesces simultaneous startup", async () => {
  const installedAuth = auth();
  const actions: string[] = [];
  const client = createPwaHandoffClient({
    auth: installedAuth,
    installed: () => true,
    storage: memory(),
    fetch: async (_url, init) => {
      const { action } = JSON.parse(init!.body as string);
      actions.push(action);
      if (action === "ack") assert.equal(installedAuth.saves(), 1, "ack occurs after saving");
      return Response.json(
        action === "redeem" ? { state: "complete", session: appSession } : { state: "cleared" },
      );
    },
  });
  const results = await Promise.all([client.restore(), client.restore()]);
  assert.equal(results[0]?.refresh_token, "app-refresh");
  assert.equal(installedAuth.saves(), 1);
  assert.deepEqual(actions, ["redeem", "ack"]);
  assert.equal(browserSession.refresh_token, "browser-refresh");
});

test("ordinary browser and existing installed sessions never redeem a copied credential", async () => {
  for (const [saved, installed] of [
    [browserSession, true],
    [null, false],
  ] as const) {
    const client = createPwaHandoffClient({
      auth: auth(saved),
      installed: () => installed,
      storage: memory(),
      fetch: async () => {
        throw new Error("Must not fetch");
      },
    });
    assert.equal(await client.restore(), saved);
  }
});

test("lost redemption responses retry with the same client secret", async () => {
  const secrets: string[] = [];
  let failed = false;
  const client = createPwaHandoffClient({
    auth: auth(),
    installed: () => true,
    storage: memory(),
    fetch: async (_url, init) => {
      const body = JSON.parse(init!.body as string);
      if (body.action === "redeem") {
        secrets.push(body.retrySecret);
        if (!failed) {
          failed = true;
          throw new Error("Lost response after server completed");
        }
      }
      return Response.json({ state: "complete", session: appSession });
    },
  });
  await assert.rejects(client.restore());
  assert.equal((await client.restore())?.refresh_token, "app-refresh");
  assert.equal(secrets[0], secrets[1]);
});

test("logout cancellation prevents an in-flight handoff from saving another session", async () => {
  const installedAuth = auth();
  let finish!: (value: Response) => void;
  const waiting = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const client = createPwaHandoffClient({
    auth: installedAuth,
    installed: () => true,
    storage: memory(),
    fetch: () => waiting,
  });
  const restoring = client.restore();
  await new Promise((resolve) => setImmediate(resolve));
  const cancelled = client.cancel();
  finish(Response.json({ state: "complete", session: appSession }));
  await cancelled;
  assert.equal(await restoring, null);
  assert.equal(installedAuth.saves(), 0);
});

test("preparation verifies cookie storage and never makes a native install call", async () => {
  const actions: string[] = [];
  const client = createPwaHandoffClient({
    auth: auth(browserSession),
    storage: memory(),
    fetch: async (_url, init) => {
      actions.push(JSON.parse(init!.body as string).action);
      return Response.json({
        state: actions.length === 1 ? "ready" : "missing",
        expires_at: expires,
      });
    },
  });
  await assert.rejects(client.prepare(), /Allow cookies/);
  assert.deepEqual(actions, ["prepare", "status"]);
});

test("a remount starts fresh while a cancelled SDK session read is pending", async () => {
  let finish!: (value: { data: { session: Session | null }; error: null }) => void;
  let reads = 0;
  const waiting = new Promise<{ data: { session: Session | null }; error: null }>((resolve) => {
    finish = resolve;
  });
  const client = createPwaHandoffClient({
    auth: {
      ...auth(),
      getSession: () =>
        ++reads === 1 ? waiting : Promise.resolve({ data: { session: null }, error: null }),
    },
    installed: () => true,
    storage: memory(),
    fetch: async () => Response.json({ state: "complete", session: appSession }),
  });
  const old = client.restore();
  const cancelled = client.cancel();
  const current = client.restore();
  assert.equal((await current)?.refresh_token, "app-refresh");
  finish({ data: { session: null }, error: null });
  await cancelled;
  assert.equal(await old, null);
});

test("logout invalidates its installation cookie even if source refresh is unavailable", async () => {
  const actions: string[] = [];
  const client = createPwaHandoffClient({
    auth: {
      ...auth(),
      getSession: async () => {
        throw new Error("Expired source cannot refresh");
      },
    },
    storage: memory(),
    fetch: async (_url, init) => {
      actions.push(JSON.parse(init!.body as string).action);
      return Response.json({ state: "revoked" });
    },
  });
  await assert.rejects(client.revoke());
  assert.deepEqual(actions, ["invalidate", "ack"]);
});

test("encrypted receipts recover tokens and reject corruption or another server key", async () => {
  const cipher = await createReceiptCipher("synthetic-secret-a");
  const receipt = await cipher.seal(appSession);
  assert.ok(!receipt.includes("app-refresh"));
  assert.deepEqual(await cipher.open(receipt), {
    access_token: "app-access",
    refresh_token: "app-refresh",
  });
  await assert.rejects((await createReceiptCipher("synthetic-secret-b")).open(receipt));
  await assert.rejects(cipher.open(receipt.slice(0, -4) + "AAAA"));
});

test("the Edge Function binds issuance to verified identity and recovers receipts without minting twice", async () => {
  const records: Record<string, string>[] = [];
  let mints = 0;
  let state = "claimed";
  const services: HandoffServices = {
    authenticate: async () => ({ user: "verified-user", source: "verified-session" }),
    manage: async (action, args) => {
      records.push({ action, ...args });
      if (action === "issue") return { state: "ready", expires_at: expires };
      if (action === "claim")
        return state === "claimed"
          ? { state, user_id: "verified-user", claim_id: "claim-a" }
          : { state, receipt: "encrypted" };
      state = "complete";
      return { state };
    },
    mint: async () => {
      mints++;
      return { ...appSession, session_id: "new-session" };
    },
    discard: async () => {},
    seal: async () => "encrypted",
    open: async () => appSession,
  };
  const handle = createHandoffHandler(services);
  const call = (body: object) =>
    handle(new Request("https://backend.invalid", { method: "POST", body: JSON.stringify(body) }));
  await call({ action: "prepare", user: "attacker", source: "attacker" });
  assert.equal(records[0].p_user, "verified-user");
  assert.equal(records[0].p_source, "verified-session");
  await call({ action: "redeem", token: ticket, retrySecret: "r".repeat(43) });
  await call({ action: "redeem", token: ticket, retrySecret: "r".repeat(43) });
  assert.equal(mints, 1);
});
