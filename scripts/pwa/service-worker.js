/* Build-time placeholders are replaced by the client Vite plugin. */
const VERSION = __AURA_VERSION__;
const DEVELOPMENT = __AURA_DEVELOPMENT__;
const ASSETS = new Set(__AURA_ASSETS__);
const CACHE = `aura-public-${VERSION}`;
const CORE = [
  "/offline.html",
  "/manifest.webmanifest",
  "/pwa/icon-192.png",
  "/pwa/icon-512.png",
  "/pwa/icon-maskable-512.png",
  "/pwa/apple-touch-icon.png",
  "/pwa/badge.png",
];

self.addEventListener("install", (event) => {
  if (DEVELOPMENT) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  // A failed precache must not replace a working release. Updates wait for the
  // installed app to reopen or for all clients of the old worker to close.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (DEVELOPMENT) {
        await self.clients.claim();
        return;
      }
      // Start network-first HTML while the worker wakes; unsupported browsers
      // retain the ordinary fetch path. A denied preload must not block activation.
      await self.registration.navigationPreload?.enable().catch(() => {});
      // Retain old immutable chunks for tabs still using an earlier release.
      // Bound the number of releases rather than deleting another tab's assets.
      const releases = (await caches.keys()).filter((key) => key.startsWith("aura-public-"));
      const obsolete = releases.filter((key) => key !== CACHE).slice(0, -2);
      await Promise.all(obsolete.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

function safePortalUrl(value) {
  try {
    const url = new URL(value || "/portal", self.location.origin);
    return url.origin === self.location.origin && url.pathname === "/portal"
      ? url.href
      : new URL("/portal", self.location.origin).href;
  } catch {
    return new URL("/portal", self.location.origin).href;
  }
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "ACTIVATE_UPDATE") self.skipWaiting();
  if (event.data?.type === "CLEAR_NOTIFICATIONS") {
    event.waitUntil(
      self.registration.getNotifications().then((notifications) => {
        for (const notification of notifications) notification.close();
        return self.navigator.clearAppBadge?.();
      }),
    );
  }
});

self.addEventListener("fetch", (event) => {
  // Hot-reloaded modules and development pages must always come from Vite.
  if (DEVELOPMENT) return;
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    // Never persist portal/login HTML or route-loader responses. Online 4xx/5xx
    // retain their real status; only a network failure shows the offline screen.
    event.respondWith(
      (async () => {
        const preloaded = await event.preloadResponse?.catch(() => undefined);
        return preloaded || fetch(request);
      })().catch(async () => {
        const fallback = await (await caches.open(CACHE)).match("/offline.html");
        return (
          fallback || new Response("You are offline. Reconnect and try again.", { status: 503 })
        );
      }),
    );
    return;
  }
  if (url.search || request.headers.has("authorization")) return;
  const core = CORE.includes(url.pathname);
  const currentAsset = ASSETS.has(url.pathname);
  const generatedAsset = /^\/assets\/[^/]+\.(?:js|css|woff2?|webp|avif|png)$/.test(url.pathname);
  if (!core && !currentAsset && !generatedAsset) return;
  let cacheWrite = Promise.resolve();
  const responsePromise = (async () => {
    // Fixed-name resources belong to this release; immutable chunks may be
    // reused from retained releases by tabs still running their old code.
    const cached = await matchPublicAsset(request, !core).catch(() => undefined);
    if (cached) return cached;
    const response = await fetch(request);
    if ((core || currentAsset) && response.ok && response.type === "basic") {
      const copy = response.clone();
      cacheWrite = caches
        .open(CACHE)
        .then((cache) => cache.put(request, copy))
        .catch(() => {});
    }
    return response;
  })();
  event.respondWith(responsePromise);
  // Register during dispatch, then keep the worker alive for the write without
  // making the page wait for storage or turning storage errors into fetch errors.
  event.waitUntil(responsePromise.then(() => cacheWrite).catch(() => {}));
});

async function matchPublicAsset(request, includeRetained) {
  const current = await caches.match(request, { cacheName: CACHE });
  if (current || !includeRetained) return current;
  const retained = (await caches.keys())
    .filter((key) => key.startsWith("aura-public-") && key !== CACHE)
    .reverse();
  for (const cacheName of retained) {
    const cached = await caches.match(request, { cacheName });
    if (cached) return cached;
  }
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() || {};
  } catch {
    // Even malformed messages get a visible, privacy-preserving notification.
  }
  event.waitUntil(
    (async () => {
      // Check browser ownership at delivery time, including after offline logout.
      const subscription = await self.registration.pushManager.getSubscription();
      const matchesDevice = subscription && subscription.endpoint === payload.endpoint;
      await self.registration.showNotification("Aura Academy", {
        body:
          matchesDevice && payload.test === true
            ? payload.locale === "zh"
              ? "此设备可以正常接收通知。"
              : payload.locale === "ru"
                ? "Уведомления работают на этом устройстве."
                : "Notifications are working on this device."
            : matchesDevice && payload.locale === "zh"
              ? "学习中心有新通知。"
              : matchesDevice && payload.locale === "ru"
                ? "Новое уведомление в учебном центре."
                : "You have a new learning center notification.",
        icon: "/pwa/icon-192.png",
        badge: "/pwa/badge.png",
        tag: matchesDevice && typeof payload.id === "string" ? `aura-${payload.id}` : "aura-notice",
        data: { url: safePortalUrl(matchesDevice ? payload.url : "/portal") },
      });
      // Badge count is reconciled from the authenticated inbox when it is opened.
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const url = safePortalUrl(event.notification.data?.url);
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const portal = windows.find((client) => new URL(client.url).pathname === "/portal");
      if (portal) {
        // Ask an existing tab to navigate without throwing away an unsaved form.
        portal.postMessage({ type: "OPEN_NOTIFICATION", url });
        await portal.focus();
      } else {
        await self.clients.openWindow(url);
      }
    })(),
  );
});
