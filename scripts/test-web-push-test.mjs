import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { runInNewContext } from "node:vm";
const { outputFiles } = await build({
  entryPoints: ["supabase/functions/web-push-test/index.ts"],
  bundle: true,
  format: "iife",
  write: false,
  plugins: [
    {
      name: "isolated-sender",
      setup(b) {
        b.onResolve({ filter: /^(npm:|web-push$)/ }, (args) => ({
          path: args.path,
          namespace: "fake",
        }));
        b.onLoad({ filter: /.*/, namespace: "fake" }, (args) => ({
          contents:
            args.path === "web-push"
              ? "export default globalThis.pushAdapter;"
              : "export const createClient=globalThis.createClient;",
          loader: "js",
        }));
      },
    },
  ],
});
function fixture() {
  let handler, timer;
  const sends = [],
    tasks = [];
  const endpoint = "https://web.push.apple.com/test-device";
  const state = {
    accepted: true,
    owner: "account",
    status: "active",
    role: "teacher",
    audit: false,
    claims: 0,
  };
  const admin = {
    auth: {
      getUser: async (token) =>
        token === "valid-jwt"
          ? {
              data: { user: { id: "account", app_metadata: { lighthouse_audit: state.audit } } },
              error: null,
            }
          : { data: { user: null }, error: { message: "Invalid" } },
    },
    rpc: async () => ({
      data: { publicKey: "public", privateKey: "private", subject: "mailto:test@example.invalid" },
      error: null,
    }),
    from: (table) => {
      const filters = {};
      const query = {
        select: () => query,
        eq: (key, value) => {
          filters[key] = value;
          return query;
        },
        maybeSingle: async () => ({
          data:
            table === "profiles"
              ? { status: state.status, role: state.role }
              : state.owner === filters.user_id && filters.endpoint === endpoint
                ? {
                    endpoint,
                    id: "device",
                    p256dh: "encryption-key",
                    auth: "encryption-auth",
                    locale: "en",
                  }
                : null,
          error: null,
        }),
      };
      return query;
    },
  };
  const user = {
    rpc: async () => {
      state.claims++;
      return { data: state.accepted, error: null };
    },
  };
  runInNewContext(outputFiles[0].text, {
    URL,
    Request,
    Response,
    crypto,
    console: { info() {}, error() {} },
    Deno: {
      serve: (fn) => {
        handler = fn;
      },
      env: {
        get: (key) =>
          ({
            SUPABASE_URL: "https://backend.test",
            SUPABASE_SERVICE_ROLE_KEY: "service",
            SUPABASE_ANON_KEY: "anon",
          })[key],
      },
    },
    EdgeRuntime: { waitUntil: (task) => tasks.push(task) },
    setTimeout: (callback, delay) => {
      timer = { callback, delay };
    },
    createClient: (_url, key) => (key === "service" ? admin : user),
    pushAdapter: {
      setVapidDetails() {},
      sendNotification: async (device, payload) =>
        sends.push({ device, payload: JSON.parse(payload) }),
    },
  });
  const request = (token = "valid-jwt", target = endpoint) =>
    handler(
      new Request("https://backend.test/functions/v1/web-push-test", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ endpoint: target }),
      }),
    );
  return {
    state,
    sends,
    tasks,
    request,
    endpoint,
    advance: async () => {
      assert.equal(timer.delay, 20000);
      timer.callback();
      await Promise.all(tasks);
    },
  };
}
test("test sends require a verified user and a valid push-service endpoint", async () => {
  const f = fixture();
  assert.equal((await f.request("")).status, 401);
  assert.equal((await f.request("invalid")).status, 401);
  assert.equal((await f.request("valid-jwt", "https://127.0.0.1/private")).status, 400);
  assert.equal(f.tasks.length, 0);
});
test("audit accounts cannot claim or queue test pushes", async () => {
  for (const role of ["student", "teacher", "admin"]) {
    const f = fixture();
    Object.assign(f.state, { role, audit: true });
    const response = await f.request();
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, "Audit accounts are read-only");
    assert.equal(f.state.claims, 0);
    assert.equal(f.tasks.length, 0);
    assert.equal(f.sends.length, 0);
  }
});
test("device ownership or rate-limit rejection cannot queue a test", async () => {
  const f = fixture();
  f.state.accepted = false;
  assert.equal((await f.request()).status, 429);
  assert.equal(f.tasks.length, 0);
});
test("real push is queued server-side for 20 seconds and targets the claimed device", async () => {
  const f = fixture();
  assert.equal((await f.request()).status, 202);
  assert.equal(f.sends.length, 0);
  await f.advance();
  assert.equal(f.sends.length, 1);
  assert.equal(f.sends[0].device.endpoint, f.endpoint);
  assert.equal(f.sends[0].payload.test, true);
  assert.equal(f.sends[0].payload.url, "/portal");
  assert.equal("privateKey" in f.sends[0].payload, false);
});
test("logout or account reassignment during the delay cancels delivery", async () => {
  const f = fixture();
  await f.request();
  f.state.owner = "another-account";
  await f.advance();
  assert.equal(f.sends.length, 0);
});
test("pausing an account during the delay cancels delivery", async () => {
  const f = fixture();
  await f.request();
  f.state.status = "paused";
  await f.advance();
  assert.equal(f.sends.length, 0);
});

test("students and inactive staff cannot queue device tests", async () => {
  for (const [role, status] of [
    ["student", "active"],
    ["teacher", "paused"],
    ["admin", "paused"],
  ]) {
    const f = fixture();
    f.state.role = role;
    f.state.status = status;
    const response = await f.request();
    assert.equal(response.status, 403);
    assert.equal((await response.json()).error, "Only active staff may test device notifications");
    assert.equal(f.tasks.length, 0);
  }
});
test("administrators can queue and receive device tests", async () => {
  const f = fixture();
  f.state.role = "admin";
  assert.equal((await f.request()).status, 202);
  assert.equal(f.sends.length, 0);
  await f.advance();
  assert.equal(f.sends.length, 1);
  assert.equal(f.sends[0].device.endpoint, f.endpoint);
  assert.equal(f.sends[0].payload.test, true);
  assert.equal(f.sends[0].payload.url, "/portal");
});
test("losing the staff role during the delay cancels delivery", async () => {
  for (const initialRole of ["teacher", "admin"]) {
    const f = fixture();
    f.state.role = initialRole;
    await f.request();
    f.state.role = "student";
    await f.advance();
    assert.equal(f.sends.length, 0);
  }
});
