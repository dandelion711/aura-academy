// Exercise the actual worker fetch handler with isolated network/storage adapters.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const origin = "https://pwa-test.invalid";
const source = readFileSync("scripts/pwa/service-worker.js", "utf8")
  .replace("__AURA_VERSION__", '"current"')
  .replace("__AURA_DEVELOPMENT__", "false")
  .replace("__AURA_ASSETS__", '["/assets/current.js","/assets/student-waves-test.avif"]');

function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function fixture({ putGate, putError, readError, networkError, navigationPreload } = {}) {
  const entries = new Map();
  const calls = [];
  const handlers = {};
  const response = (body) => {
    const result = new Response(body);
    Object.defineProperty(result, "type", { value: "basic" });
    return result;
  };
  const caches = {
    keys: async () => [...entries.keys()],
    match: async (request, { cacheName }) => {
      calls.push({ type: "match", cacheName });
      if (readError) throw new Error("Storage unavailable");
      return entries.get(cacheName)?.get(new URL(request.url).pathname)?.clone();
    },
    open: async (cacheName) => ({
      match: async (path) => entries.get(cacheName)?.get(path)?.clone(),
      put: async (request, value) => {
        calls.push({ type: "put", cacheName, path: new URL(request.url).pathname });
        if (putGate) await putGate;
        if (putError) throw new Error("Quota exceeded");
        const values = entries.get(cacheName) || new Map();
        values.set(new URL(request.url).pathname, value);
        entries.set(cacheName, values);
      },
    }),
  };
  runInNewContext(source, {
    self: {
      location: { origin },
      registration: { navigationPreload },
      clients: { claim: async () => calls.push({ type: "claim" }) },
      addEventListener: (type, handler) => {
        handlers[type] = handler;
      },
    },
    caches,
    fetch: async (request) => {
      calls.push({ type: "fetch", path: new URL(request.url).pathname });
      if (networkError) throw new Error("Offline");
      return response("network");
    },
    URL,
    Response,
  });
  return {
    calls,
    activate: () => {
      let task;
      handlers.activate({
        waitUntil: (value) => {
          task = value;
        },
      });
      return task;
    },
    seed: (name, path, body) => {
      const values = entries.get(name) || new Map();
      values.set(path, response(body));
      entries.set(name, values);
    },
    request: (path, options, preloadResponse) => {
      let responsePromise;
      let background;
      handlers.fetch({
        request:
          options?.mode === "navigate"
            ? { url: origin + path, method: "GET", mode: "navigate", headers: new Headers() }
            : new Request(origin + path, options),
        preloadResponse,
        respondWith: (value) => {
          responsePromise = value;
        },
        waitUntil: (value) => {
          background = value;
        },
      });
      return { response: responsePromise, background };
    },
  };
}

test("network assets reach the page while their cache write remains pending", async () => {
  const gate = deferred();
  const f = fixture({ putGate: gate.promise });
  const request = f.request("/assets/current.js");
  assert.ok(request.background, "Background lifetime is registered during event dispatch");
  assert.equal(await (await request.response).text(), "network");
  let complete = false;
  void request.background.then(() => {
    complete = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(complete, false);
  gate.resolve();
  await request.background;
  assert.equal(await (await f.request("/assets/current.js").response).text(), "network");
  assert.equal(f.calls.filter((call) => call.type === "fetch").length, 1);
});

test("failed cache reads or writes cannot discard successful network assets", async () => {
  for (const options of [{ putError: true }, { readError: true }]) {
    const f = fixture(options);
    const request = f.request("/assets/current.js");
    assert.equal(await (await request.response).text(), "network");
    await request.background;
  }
});

test("retained chunks load from Aura caches without a network request", async () => {
  const f = fixture();
  f.seed("unrelated-cache", "/assets/old.js", "unrelated");
  f.seed("aura-public-prior", "/assets/old.js", "retained");
  f.seed("aura-public-current", "/assets/current.js", "current");
  assert.equal(await (await f.request("/assets/old.js").response).text(), "retained");
  assert.equal(
    f.calls.some((call) => call.type === "fetch"),
    false,
  );
  assert.equal(
    f.calls.some((call) => call.cacheName === "unrelated-cache"),
    false,
  );
});

test("fixed-name manifest and icons are resolved only from the current release", async () => {
  const f = fixture();
  for (const path of ["/manifest.webmanifest", "/pwa/icon-192.png"]) {
    f.seed("aura-public-prior", path, "stale");
    f.seed("aura-public-current", path, "current");
    assert.equal(await (await f.request(path).response).text(), "current");
  }
  const missing = fixture();
  missing.seed("aura-public-prior", "/manifest.webmanifest", "stale");
  const request = missing.request("/manifest.webmanifest");
  assert.equal(await (await request.response).text(), "network");
  await request.background;
});

test("unknown generated assets may be fetched but never added to storage", async () => {
  const f = fixture();
  const request = f.request("/assets/unknown.js");
  assert.equal(await (await request.response).text(), "network");
  await request.background;
  assert.equal(
    f.calls.some((call) => call.type === "put"),
    false,
  );
});

test("private, authenticated, query-bearing and non-GET requests bypass asset caching", () => {
  const f = fixture();
  for (const [path, options] of [
    ["/portal"],
    ["/rest/v1/profiles"],
    ["/assets/current.js?token=private"],
    ["/assets/current.js", { headers: { Authorization: "Bearer private" } }],
    ["/assets/current.js", { method: "POST" }],
  ])
    assert.equal(f.request(path, options).response, undefined);
  assert.equal(f.calls.length, 0);
});

test("Chinese push copy follows the owned device locale and hides stale-account payloads", async () => {
  const handlers = {};
  const notices = [];
  runInNewContext(source, {
    self: {
      location: { origin },
      addEventListener: (kind, handler) => {
        handlers[kind] = handler;
      },
      registration: {
        pushManager: { getSubscription: async () => ({ endpoint: "https://push.example/owned" }) },
        showNotification: async (title, options) => notices.push({ title, ...options }),
      },
    },
    URL,
  });
  for (const [payload, expected] of [
    [
      { endpoint: "https://push.example/owned", locale: "zh", test: true },
      "此设备可以正常接收通知。",
    ],
    [{ endpoint: "https://push.example/owned", locale: "zh" }, "学习中心有新通知。"],
    [
      { endpoint: "https://push.example/other", locale: "zh", test: true },
      "You have a new learning center notification.",
    ],
  ]) {
    let pending;
    handlers.push({
      data: { json: () => payload },
      waitUntil: (value) => {
        pending = value;
      },
    });
    await pending;
    assert.equal(notices.at(-1).body, expected);
  }
});

test("push notifications map all 10 kinds across en/ru/zh without PII and hand off notificationId on click", async () => {
  const handlers = {};
  const notices = [];
  const posted = [];
  const opened = [];
  let portalWindows = [];
  runInNewContext(source, {
    self: {
      location: { origin },
      addEventListener: (kind, handler) => {
        handlers[kind] = handler;
      },
      registration: {
        pushManager: { getSubscription: async () => ({ endpoint: "https://push.example/owned" }) },
        showNotification: async (title, options) => notices.push({ title, ...options }),
      },
      clients: {
        matchAll: async () => portalWindows,
        openWindow: async (url) => opened.push(url),
      },
    },
    URL,
  });
  const kinds = [
    "announcement",
    "monthly_report",
    "homework",
    "payment",
    "teacher_evaluation",
    "exam",
    "certificate",
    "schedule",
    "attendance",
    "earnings",
  ];
  for (const locale of ["en", "ru", "zh"]) {
    const bodies = new Set();
    for (const kind of kinds) {
      let pending;
      handlers.push({
        data: {
          json: () => ({
            id: `notice-${kind}-${locale}`,
            kind,
            endpoint: "https://push.example/owned",
            locale,
            url: `/portal?view=${kind}&notice=notice-${kind}-${locale}`,
          }),
        },
        waitUntil: (value) => {
          pending = value;
        },
      });
      await pending;
      const notice = notices.at(-1);
      assert.equal(notice.data.notificationId, `notice-${kind}-${locale}`);
      assert.equal(
        notice.data.url,
        `${origin}/portal?view=${kind}&notice=notice-${kind}-${locale}`,
      );
      assert.ok(notice.body.length > 0);
      bodies.add(notice.body);
    }
    assert.equal(bodies.size, kinds.length, `Each kind has distinct ${locale} copy`);
  }

  let fallbackPending;
  handlers.push({
    data: {
      json: () => ({
        id: "notice-unknown",
        kind: "unknown_kind",
        endpoint: "https://push.example/owned",
        locale: "ru",
        url: "/portal?notice=notice-unknown",
      }),
    },
    waitUntil: (value) => {
      fallbackPending = value;
    },
  });
  await fallbackPending;
  assert.equal(notices.at(-1).body, "Новое уведомление в учебном центре.");

  let stalePending;
  handlers.push({
    data: {
      json: () => ({
        id: "notice-stale",
        kind: "exam",
        endpoint: "https://push.example/other",
        locale: "ru",
        url: "/portal?view=exam&notice=notice-stale",
      }),
    },
    waitUntil: (value) => {
      stalePending = value;
    },
  });
  await stalePending;
  assert.equal(notices.at(-1).body, "You have a new learning center notification.");
  assert.equal(notices.at(-1).data.notificationId, null);
  assert.equal(notices.at(-1).data.url, `${origin}/portal`);

  let focused = false;
  portalWindows = [
    {
      url: `${origin}/portal`,
      postMessage: (msg) => posted.push(msg),
      focus: async () => {
        focused = true;
      },
    },
  ];
  let clickPending;
  handlers.notificationclick({
    notification: {
      close: () => {},
      data: {
        url: "/portal?view=exam&notice=notice-exam-en",
        notificationId: "notice-exam-en",
      },
    },
    waitUntil: (value) => {
      clickPending = value;
    },
  });
  await clickPending;
  assert.equal(focused, true);
  assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
    {
      type: "OPEN_NOTIFICATION",
      url: `${origin}/portal?view=exam&notice=notice-exam-en`,
      notificationId: "notice-exam-en",
    },
  ]);

  portalWindows = [];
  let openPending;
  handlers.notificationclick({
    notification: {
      close: () => {},
      data: {
        url: "/portal?view=certificate&notice=notice-cert-1",
        notificationId: "notice-cert-1",
      },
    },
    waitUntil: (value) => {
      openPending = value;
    },
  });
  await openPending;
  assert.deepEqual(opened, [`${origin}/portal?view=certificate&notice=notice-cert-1`]);
});

test("navigation preload is optional and activation survives enable failures", async () => {
  let enabled = 0;
  for (const navigationPreload of [
    undefined,
    {
      enable: async () => {
        enabled++;
      },
    },
    {
      enable: async () => {
        throw new Error("Denied");
      },
    },
  ]) {
    const f = fixture({ navigationPreload });
    await f.activate();
    assert.ok(f.calls.some((call) => call.type === "claim"));
  }
  assert.equal(enabled, 1);
});

test("preloaded navigation responses keep errors and never trigger duplicate fetches", async () => {
  for (const status of [200, 404, 503]) {
    const f = fixture();
    const request = f.request(
      "/portal",
      { mode: "navigate" },
      Promise.resolve(new Response("preloaded", { status })),
    );
    assert.equal((await request.response).status, status);
    assert.equal(f.calls.filter((call) => call.type === "fetch").length, 0);
    assert.equal(f.calls.filter((call) => call.type === "put").length, 0);
  }
});

test("absent or rejected preloads use the network and offline navigation uses only the public fallback", async () => {
  for (const preload of [
    undefined,
    Promise.resolve(undefined),
    Promise.reject(new Error("Preload failed")),
  ]) {
    const f = fixture();
    assert.equal(
      await (await f.request("/portal", { mode: "navigate" }, preload).response).text(),
      "network",
    );
    assert.equal(f.calls.filter((call) => call.type === "fetch").length, 1);
  }
  const f = fixture({ networkError: true });
  f.seed("aura-public-current", "/offline.html", "offline screen");
  assert.equal(
    await (await f.request("/portal", { mode: "navigate" }).response).text(),
    "offline screen",
  );
});

test("only release-allowlisted images are stored and authenticated image requests bypass caching", async () => {
  const f = fixture();
  const first = f.request("/assets/student-waves-test.avif");
  await first.response;
  await first.background;
  await f.request("/assets/student-waves-test.avif").response;
  assert.equal(f.calls.filter((c) => c.type === "fetch").length, 1);
  const unknown = f.request("/assets/private-upload.avif");
  await unknown.response;
  await unknown.background;
  assert.equal(
    f.calls.filter((c) => c.type === "put" && c.path.includes("private-upload")).length,
    0,
  );
  assert.equal(
    f.request("/assets/student-waves-test.avif", { headers: { authorization: "Bearer test" } })
      .response,
    undefined,
  );
});
