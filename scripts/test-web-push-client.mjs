// Exercise the real client with isolated browser/backend adapters, never live accounts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { runInNewContext } from "node:vm";
const raw = new Uint8Array(65);
raw[0] = 4;
const publicKey = Buffer.from(raw).toString("base64url");
async function bundle(value) {
  const { outputFiles } = await build({
    entryPoints: ["src/lib/web-push.ts"],
    bundle: true,
    format: "iife",
    globalName: "PushClient",
    write: false,
    define: { "import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY": JSON.stringify(value) },
    plugins: [
      {
        name: "isolated-push-backend",
        setup(builder) {
          builder.onResolve({ filter: /^\.\/supabase$/ }, () => ({
            path: "backend",
            namespace: "test",
          }));
          builder.onLoad({ filter: /.*/, namespace: "test" }, () => ({
            contents: "export const supabase = globalThis.testBackend;",
            loader: "js",
          }));
        },
      },
    ],
  });
  return outputFiles[0].text;
}
const code = await bundle(publicKey);
const withoutKey = await bundle("");
function fixture(source = code) {
  const storage = new Map(),
    calls = [];
  let subscription = null;
  const state = {
    failure: false,
    unregisterThrows: false,
    registerGate: null,
    discoveredKey: publicKey,
    discoveryFailure: false,
  };
  function device(applicationServerKey = raw.buffer) {
    const instance = {
      endpoint: "https://fcm.googleapis.com/fcm/send/test-device",
      options: { applicationServerKey },
      toJSON: () => ({ keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) } }),
      unsubscribe: async () => {
        calls.push("unsubscribe");
        subscription = null;
        return true;
      },
    };
    return instance;
  }
  const registration = {
    pushManager: {
      getSubscription: async () => subscription,
      subscribe: async () => {
        calls.push("subscribe");
        subscription = device();
        return subscription;
      },
    },
    active: { postMessage: (message) => calls.push(message.type) },
  };
  const navigator = { onLine: true, serviceWorker: { getRegistration: async () => registration } };
  const context = {
    navigator,
    Uint8Array,
    atob,
    localStorage: {
      getItem: (key) => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    testBackend: {
      functions: {
        invoke: async (name, input) => {
          calls.push({ name, input });
          return { error: null };
        },
      },
      rpc: async (name, input) => {
        calls.push({ name, input });
        if (name === "get_web_push_public_key")
          return {
            data: state.discoveredKey,
            error: state.discoveryFailure ? { message: "Offline" } : null,
          };
        if (name === "register_web_push" && state.registerGate) await state.registerGate;
        if (name === "unregister_web_push" && state.unregisterThrows)
          throw new Error("Network failed");
        return {
          error:
            state.failure && name === "register_web_push"
              ? { message: "Backend unavailable" }
              : null,
        };
      },
    },
  };
  runInNewContext(source, context);
  return {
    client: context.PushClient,
    registration,
    storage,
    calls,
    state,
    navigator,
    setDevice: (key) => {
      subscription = device(key);
    },
    hasDevice: () => Boolean(subscription),
  };
}

test("opt-in saves the expected account and locale; opt-out removes device and notices", async () => {
  const f = fixture();
  await f.client.enablePush(f.registration, "student-one", "ru");
  assert.equal(f.storage.get("aura-push-owner"), "student-one");
  const saved = f.calls.find((call) => call.name === "register_web_push");
  assert.equal(saved.input.p_user_id, "student-one");
  assert.equal(saved.input.p_locale, "ru");
  assert.equal(await f.client.syncPushSubscription(f.registration, "student-one", "en"), true);
  await f.client.disablePush(f.registration);
  assert.equal(f.hasDevice(), false);
  assert.equal(f.storage.size, 0);
  assert.ok(f.calls.includes("CLEAR_NOTIFICATIONS"));
  assert.ok(f.calls.find((call) => call.name === "unregister_web_push"));
});

test("failed registration rolls back the browser subscription", async () => {
  const f = fixture();
  f.state.failure = true;
  await assert.rejects(
    f.client.enablePush(f.registration, "student-one", "en"),
    /could not be enabled/,
  );
  assert.equal(f.hasDevice(), false);
  assert.equal(f.storage.size, 0);
});

test("offline opt-out revokes local delivery without attempting a server write", async () => {
  const f = fixture();
  await f.client.enablePush(f.registration, "student-one", "en");
  f.calls.length = 0;
  f.navigator.onLine = false;
  await f.client.disablePush();
  assert.equal(f.hasDevice(), false);
  assert.equal(f.storage.size, 0);
  assert.ok(f.calls.includes("unsubscribe"));
  assert.ok(!f.calls.some((call) => call.name === "unregister_web_push"));
});

test("a failing backend cannot prevent browser unsubscribe", async () => {
  const f = fixture();
  await f.client.enablePush(f.registration, "student-one", "en");
  f.state.unregisterThrows = true;
  assert.equal(await f.client.disablePush(f.registration), false);
  assert.equal(f.hasDevice(), false);
  assert.equal(f.storage.size, 0);
});

test("account switching removes a previous user's device before any registration", async () => {
  const f = fixture();
  await f.client.enablePush(f.registration, "student-one", "en");
  f.calls.length = 0;
  assert.equal(await f.client.syncPushSubscription(f.registration, "student-two", "en"), false);
  assert.equal(f.hasDevice(), false);
  assert.equal(f.storage.size, 0);
  assert.ok(!f.calls.some((call) => call.name === "register_web_push"));
});

test("VAPID rotation invalidates the old device rather than showing an enabled state", async () => {
  const f = fixture();
  await f.client.enablePush(f.registration, "student-one", "en");
  const changed = raw.slice();
  changed[2] = 1;
  f.setDevice(changed.buffer);
  assert.equal(await f.client.syncPushSubscription(f.registration, "student-one", "en"), false);
  assert.equal(f.hasDevice(), false);
});

test("logout waits for an in-flight opt-in and then revokes it", async () => {
  const f = fixture();
  let release;
  f.state.registerGate = new Promise((resolve) => {
    release = resolve;
  });
  const subscribe = f.client.enablePush(f.registration, "student-one", "en");
  const unsubscribe = f.client.disablePush(f.registration);
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(!f.calls.includes("unsubscribe"));
  release();
  await Promise.all([subscribe, unsubscribe]);
  assert.equal(f.hasDevice(), false);
  assert.equal(f.storage.size, 0);
  const registrationIndex = f.calls.findIndex((call) => call.name === "register_web_push");
  assert.ok(f.calls.indexOf("unsubscribe") > registrationIndex);
});

test("a host with no build key discovers the matching public key before subscribing", async () => {
  const f = fixture(withoutKey);
  assert.equal(f.client.pushPublicKey, "");
  assert.deepEqual(
    await Promise.all([f.client.loadPushPublicKey(), f.client.loadPushPublicKey()]),
    [true, true],
  );
  assert.equal(f.calls.filter((c) => c.name === "get_web_push_public_key").length, 1);
  assert.equal(f.client.pushPublicKey, publicKey);
});

test("failed or invalid discovery can retry without accepting malformed keys", async () => {
  const f = fixture(withoutKey);
  f.state.discoveryFailure = true;
  assert.equal(await f.client.loadPushPublicKey(), false);
  f.state.discoveryFailure = false;
  f.state.discoveredKey = "not-a-key";
  assert.equal(await f.client.loadPushPublicKey(), false);
  f.state.discoveredKey = publicKey;
  assert.equal(await f.client.loadPushPublicKey(), true);
});

test("the test button schedules only the current browser device", async () => {
  const f = fixture();
  await assert.rejects(f.client.schedulePushTest(f.registration), /Enable notifications/);
  await f.client.enablePush(f.registration, "user", "en");
  await f.client.schedulePushTest(f.registration);
  const request = f.calls.find((c) => c.name === "web-push-test");
  assert.equal(request.input.body.endpoint, "https://fcm.googleapis.com/fcm/send/test-device");
});
