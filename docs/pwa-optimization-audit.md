# PWA optimization audit — 5 October 2026

All six findings below have been implemented. Optional interfaces now use separate chunks; the entry bundle decreased from 1,075.99 to 980.16 kB (gzip: 323.36 to 288.63 kB). The invitation uses responsive WebP assets of 8.61, 18.34, and 28.85 kB. Cache writes run in the background, retained chunks remain readable, CORE resources use the current cache, and an unchanged subscription registers once per reconnect. Regression coverage was added for these behaviors.

Audited the local working tree, including the in-progress startup and self-hosted font changes. Findings below are supported by source inspection, production build output, or targeted reproductions. The findings below record the implementation before the fixes. Sizes are decimal KB/MB; gzip figures are build estimates, not measured production transfer sizes.

1. **High — Optional PWA interfaces are part of the initial JavaScript download.**

   Evidence: [PwaUi.tsx](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/pwa/PwaUi.tsx:9) statically imports account settings, install guidance, and both invitations. The notification invitation imports GSAP. The root renders PwaUi on every route. The production entry chunk is **1,075,985 bytes (323.36 kB gzip)**, contains all these features and GSAP, and was requested on a fresh `/login` visit. This is the total entry size, not an estimate of bytes attributable solely to PWA UI.

   Fix: Keep registration, install-event capture, connectivity status, and update state in the small eager layer. Load settings content with dynamic imports when settings opens, and load each invitation only after its eligibility and dismissal checks pass. Keep notification permission requests directly in the eventual click handler. This removes optional interface code from startup without delaying event capture.

   Acceptance: A fresh login or signed-out portal launch must not download settings or invitation chunks. Opening settings and showing an eligible invitation must load and render their respective chunks; permission and install prompts must still retain user activation.

2. **High — Asset responses wait for Cache Storage writes.**

   Evidence: [service-worker.js](/Users/aroslavdolzenkov/Downloads/aura-university-sol/scripts/pwa/service-worker.js:91) fetches an asset, then awaits `caches.open()` and `cache.put()` before returning the response. A controlled test held the write promise open and confirmed that the downloaded response remained unavailable until the write completed. This affects cache misses for eligible JS, CSS, and font files.

   Fix: Return the fetched response as soon as it is available. Clone it for a separate cache-write promise and register that work with `event.waitUntil()` during the fetch-event lifetime. Catch cache-open and cache-write failures so storage failure cannot discard a successful network response. [MDN documents how waitUntil keeps background work alive](https://developer.mozilla.org/en-US/docs/Web/API/ExtendableEvent/waitUntil).

   Acceptance: Holding or rejecting the cache-write promise must not delay or reject the network response; successful background writes must still populate the cache.

3. **High — Retained previous-release chunks cannot be used by the new worker.**

   Evidence: Activation retains two previous caches, but the [current-release asset allowlist](/Users/aroslavdolzenkov/Downloads/aura-university-sol/scripts/pwa/service-worker.js:86) rejects old chunk URLs before consulting those caches. A browser reproduction placed an old JS chunk in a retained cache and requested it under the current worker: the request returned **HTTP 404**, despite the cached copy. Existing tabs can lose access to previously cached chunks after a deployment removes those files from the server.

   Fix: For same-origin, query-free, unauthenticated requests for generated static assets under `/assets/`, check the current Aura cache and retained Aura caches for an exact existing entry before applying the current-build network-caching allowlist. Continue adding new network responses only for approved current-build assets. Preserve the separate navigation/API exclusions.

   Acceptance: A previous-release chunk present in a retained cache must load when the server returns 404. Unknown asset URLs must not be added to the cache, and authenticated responses must remain excluded.

4. **Medium — Global cache lookup serves stale manifest and icons after updates.**

   Evidence: [service-worker.js](/Users/aroslavdolzenkov/Downloads/aura-university-sol/scripts/pwa/service-worker.js:89) uses `caches.match(request)` for both immutable chunks and fixed-name CORE resources. A browser reproduction had `Aura Academy` in the current manifest cache but received `OLD RELEASE` from an older cache. Cache Storage searches caches in creation order. [MDN: CacheStorage.match](https://developer.mozilla.org/en-US/docs/Web/API/CacheStorage/match).

   Fix: Resolve CORE URLs exclusively from the active release's cache, with a network fallback on a miss. Restrict cross-release lookup to immutable generated asset URLs. This prevents stale fixed-name resources from overriding a successfully installed release.

   Acceptance: With different manifests and icon contents in old and current caches, fetches must return the current versions. Old hashed chunks must continue to work through the separate lookup in finding 3.

5. **Medium — The installation invitation downloads an oversized image.**

   Evidence: [InstallInvitation.tsx](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/pwa/InstallInvitation.tsx:61) loads a **1,402,790-byte PNG**, with intrinsic dimensions **1774 × 887**, into a card capped at **27rem (432 CSS pixels at the default root size)**. CSS crops it to a 3:1 presentation. There is no responsive source selection.

   Fix: Export the visible 3:1 composition as WebP at 432, 864, and 1296 pixels wide, supply `srcSet` and an accurate `sizes` attribute, and set matching intrinsic aspect-ratio dimensions. Use asynchronous decoding. This reduces both transferred bytes and decoded pixels for smaller displays while preserving high-density variants. Lazy loading alone does not address this image because the invitation is visible when mounted.

   Acceptance: At 1×, 2×, and 3× display density, confirm the appropriate source is selected, its transfer size is smaller than the PNG, and the existing crop remains visually equivalent.

6. **Medium — One reconnect performs duplicate push-registration writes.**

   Evidence: The [public-key effect](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/context/PwaProvider.tsx:56) increments `pushVersion` whenever `online` changes, even when the key is already loaded. Subscription reconciliation depends on both values. Each reconciliation invokes [savePush](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/lib/web-push.ts:78), and the registration RPC updates the subscription row. A browser test with an owned synthetic subscription observed **two `register_web_push` requests for one offline → online transition**. Backend traffic was intercepted; no live subscription was changed.

   Fix: Retry key discovery only while online and the key is unresolved; update key-related state only when its value or availability changes. Let the online transition trigger one reconciliation for an already loaded key, and coalesce overlapping identical reconciliation requests by account, endpoint, key, and locale. Preserve explicit opt-in, opt-out, account-change, and failed-sync retry behavior.

   Acceptance: One reconnect with an unchanged owned subscription must cause exactly one registration request. An initially missing key that becomes available must also lead to one successful reconciliation, and failed writes must remain retryable.

Validation completed: Yandex production build; all 9 PWA/install unit tests; the existing production PWA browser suite; controlled cache-write reproduction; browser reproductions for stale CORE lookup, bypassed retained chunks, initial login bundle loading, and duplicate reconnect registration. Platform guidance was checked against MDN. Findings describe local behavior; no live-host speed measurements or physical-device performance claims are included.

Implementation validation: 276 tests in `npm test`, 14 isolated push-client tests, TypeScript, and ESLint for the changed TypeScript files passed (the provider retains its existing Fast Refresh warning). Production browser checks verify current manifest selection and retained-chunk recovery. Student and teacher experience checks verify lazy interfaces, gesture-bound consent, responsive image selection at 1×/2×/3×, and one registration write per reconnect. Startup checks cover missing CSS/JavaScript, reduced motion, local fonts, and both dashboards. A separate intercepted browser check verified discovery retry after a missing build key and one resulting registration write.
