# PWA audit: latest push versus pre-redesign push — 30 October 2026

The redesign preserves the tested PWA lifecycle, but mobile startup remains slower than the previous push. Worker-based glass rendering and locale splitting already help; the next priorities are reducing startup execution/rendering work and deferring nonessential code. No production behavior was changed in this audit.

## Versions and method

- Before: `55f783e74d77c98059ca9c113db31f5712d14b04`, the previous origin/main push on 27 October.
- After: `134319185fb4cecf3a136779d3d3e38f7927f523`, pushed 29 October. A successful fresh `git fetch origin` confirmed the remote head. The live `https://aura-academy.uk/build-info.json` returned this same SHA, built `2026-10-29T13:56:50.197Z` (21:56 Shanghai).
- Current standalone Node production build made during this audit. The baseline standalone artifact was reused from the earlier comparison, then verified against a fresh archive/rebuild of `55f783e`: all 63 baseline JavaScript/CSS filenames and contents are byte-identical. Both builds use shared installed dependencies; lockfile differences add Glisse and explicitly declare the existing Lighthouse dependency.
- Chrome 156.0.8078.48, Lighthouse 12.6.1, Node 25.9.0. Three runs per page/device/version, fresh contexts, alternating version order, English explicitly selected: **36 successful audits, no Lighthouse warnings or runtime errors**. Synthetic authenticated student API data is identical; no live student data is changed.
- Local servers use uncompressed responses and intercepted APIs. Absolute timings are not deployed CDN timings. The live deployment was separately checked for compression/cache headers; these local runs do not measure its network or backend latency.
- Separate mobile-viewport cache probe with service workers enabled and HTTP cache disabled to isolate Cache Storage. This is a browser test, not a physical installed-app benchmark.

## Loading results

Medians. Score is Lighthouse performance out of 100. TBT is main-thread blocking beyond 50 ms per loading task; it is not field interaction latency.

| Device / page               | Score before → after | LCP before → after | TBT before → after |
| --------------------------- | -------------------: | -----------------: | -----------------: |
| Mobile login                |              62 → 61 |      6.90 → 7.28 s |           0 → 0 ms |
| Mobile student overview     |              59 → 52 |    14.75 → 14.68 s |        63 → 349 ms |
| Mobile student performance  |              62 → 56 |    14.82 → 14.61 s |        63 → 218 ms |
| Desktop login               |              94 → 93 |      1.25 → 1.32 s |           0 → 0 ms |
| Desktop student overview    |              81 → 81 |      2.76 → 2.76 s |          0 → 37 ms |
| Desktop student performance |              83 → 81 |      2.78 → 2.72 s |          0 → 23 ms |

All three mobile overview scores after redesign (49–54) were below all three baseline scores (59). Overview TBT ranges were 56–83 ms before and 271–418 ms after. Mobile performance TBT ranges were 62–74 ms before and 136–283 ms after. This supports a mobile loading regression, even though individual timings vary.

LCP must not be read as proof that meaningful content is ready sooner: in the inspected first mobile overview runs it selects an install-invitation image before redesign and a decorative glass panel afterward. The existing startup reveal also changed from 640 to 800 ms; that adds 160 ms of presentation after readiness, separate from downloading or authentication. It is an intentional design change, not a new data-loading delay.

Requested code, decimal KB; gzip is calculated per requested file at level 9, not observed CDN transfer size:

| Page                | JavaScript before → after | Estimated gzip before → after | CSS before → after |
| ------------------- | ------------------------: | ----------------------------: | -----------------: |
| Login               |          778.0 → 848.3 KB |              238.1 → 262.5 KB |   125.0 → 155.5 KB |
| Student overview    |        1911.8 → 1850.2 KB |              561.6 → 551.6 KB |   126.1 → 156.6 KB |
| Student performance |        1909.2 → 1847.7 KB |              560.2 → 550.2 KB |   126.1 → 156.6 KB |

English portal downloads are smaller than before the redesign, despite additional glass code. Login grows by 70.3 KB JavaScript and 30.5 KB CSS; estimated gzip increases by 24.4 KB JS and 6.7 KB CSS. Russian/Chinese are now separate optional portal chunks (145.4/135.5 KB raw); this audit's loading measurements cover English only.

## Prioritized work

### 1. P1 — Reduce mobile startup work while retaining the design (redesign regression)

Evidence: overview blocking rises 63 → 349 ms despite smaller JavaScript downloads. In the inspected first mobile overview run, script evaluation rises roughly 607 → 1029 ms and style/layout 374 → 437 ms. These totals identify a startup hotspot; they do not attribute every extra millisecond to glass.

Relevant implementation: `src/components/ui/glass-panel.tsx:149–257`, `src/components/ui/portal-glass-material.tsx:1–179`, `src/components/portal/StudentPortal.tsx:247–532`. Current code already uses an OffscreenCanvas worker, bounded lens reuse, an 80 ms resize debounce, and a 150 px intersection margin for distant panels. Do not propose these as missing fixes or revert the optics without measuring.

Next: profile the remaining Glisse button/menu initialization, style work, SVG/filter attachment and compositing on a throttled phone; defer decorative material upgrades until core controls are usable, using the existing fallback controls. Compare first and returning sessions with an explicit content-ready marker. Acceptance: remove the repeated mobile TBT regression without worsening focus, visual transitions, or readiness. Worker calculation alone does not eliminate GPU/filter cost.

### 2. P1 — Split the large student entry by workflow (existing architectural opportunity)

`src/routes/portal.tsx:12–18` already splits student and staff bundles, but `src/components/portal/StudentPortal.tsx:1–60` statically imports billing, attendance, performance/report and evaluation components. The first mobile overview run requests a 674.9 KB StudentPortal chunk; Lighthouse marks about 501.7 KB unused during that load. Coverage is a splitting lead, not permission to delete that code.

Next: keep overview and its preview data eager; lazy-load detailed attendance, billing, homework history, performance/report dialogs and evaluation UI when selected. Preload the requested workflow on user intent so widget expansion remains continuous. Verify all six launcher/return paths, deep links, keyboard focus, and selected locale; preserve early auth restoration. Target a material reduction from the current ~1.85 MB requested JS, with per-entry budgets rather than a total-output budget.

### 3. P2 — Keep login's decorative controls out of its critical loading path (redesign regression)

`src/routes/login.tsx:1,136,221` intentionally adds a glass language menu and sign-in button. `src/components/LanguageSwitcher.tsx:1–2` also imports the portal action-menu wrapper for every consumer. The current login requests glass/material/select assets and its median mobile LCP grows ~377 ms. This is now a deliberate login design dependency, not merely an accidental language-switcher import.

Next: preserve immediately usable native sign-in/language controls, defer decorative enhancement, and split the glass-specific language variant so ordinary public pages do not inherit its CSS wrapper. Measure the real request chain before and after; maintain offline error messages and the lightweight login catalog. Avoid restoring full portal/marketing catalogs to login.

### 4. P2 — Add navigation preload for network-first HTML (inherited PWA opportunity)

`scripts/pwa/service-worker.js:26–41,68–81` handles navigation with `fetch(request)` and does not enable or consume navigation preload. Browser probes show `enabled: false` in both versions. Returning launches must wake the worker before its network fetch can begin.

Next: feature-detect and enable preload in activation, consume `event.preloadResponse` before falling back to fetch, and preserve real online 4xx/5xx responses and network-failure-only offline fallback. Do not merely enable preload while still issuing a duplicate fetch. Measure HTML TTFB on a cold worker on supported devices. This can overlap worker startup and networking; the gain is not quantified here. [MDN navigation preload](https://developer.mozilla.org/en-US/docs/Web/API/NavigationPreloadManager), [Chrome network-first guidance](https://developer.chrome.com/docs/workbox/navigation-preload).

### 5. P2 — Define the returning/offline shell explicitly (inherited limitation plus new wallpaper gap)

The asset allowlist in `scripts/pwa/plugin.ts:29–35` and worker runtime policy cache JS/CSS/fonts, including the emitted glass worker, but exclude images. With HTTP cache disabled, a repeat controlled overview caches 44 entries after redesign versus 38 before; the new worker fetch succeeds offline (200), while the new 16.9 KB mobile wallpaper fails offline. Live HTTP caching already helps normal repeat visits; this probe intentionally separates it from service-worker guarantees.

Both versions navigate offline to the reconnect page, even after a warm visit, because private portal/login HTML and API responses are deliberately not persisted. Initial visits only seed the seven core offline/icon/manifest files plus assets requested after worker control; after redesign this probe had ten cache entries after the first visit, then 44 after reload. It is not a fully precached app shell.

Next: include selected hashed startup images/wallpaper in a small bounded public-asset cache, after critical loading, and keep the fallback readable when images are absent. If offline cold launch is a product requirement, introduce an explicitly public shell with authenticated data isolated and cleared on account changes. Do not cache personalized HTML or student API responses just to obtain an offline screenshot. This is a separate feature, not a quick cache-all change. For the current online-required product, prioritize items 1–4 first.

## PWA checks and existing strengths

- Service-worker unit tests: 7 passed. Push client unit tests: 14 passed. These cover cache read/write failures, retained chunks, private/query/authenticated request exclusion, device ownership, locale reconciliation and notification registration cleanup.
- Production PWA browser suite passes after pinning its English fixture. It checks installation guidance, Russian offline recovery, private-cache exclusion, safe push navigation, retained assets and queued updates. Installation/display events and push payloads are simulated; no real notification was sent. It runs Chromium even for iPhone-shaped views, not Safari.
- Original browser suite initially timed out at its English account selector. The test previously saved only the preview account, so browser language detection could select another locale. The only repository test change explicitly saves `gou-locale=en` for that English context; the Russian context remains Russian. The temporary copy with this exact fixture change passed the suite. Product locale behavior is unchanged.
- Startup browser suite passes for student/teacher entry from `/` and `/portal`, missing CSS/JS, reduced motion, local fonts and continuous loading animation. These are launch-shell checks, not full teacher/admin screen coverage.
- Manifest/start URL/scope/icons remain intact. Worker caching/navigation/update logic is unchanged across pushes apart from Chinese push wording. Old immutable chunks are retained, cache writes do not delay the response, and updates avoid replacing an active session until the tested reload/reopen conditions.
- The emitted 2.4 KB glass worker is in the generated ASSETS allowlist and successfully loads offline after caching; this suspected regression was ruled out.
- Live main JavaScript response: `Content-Encoding: br`, `Cache-Control: public, max-age=31536000, immutable`. Live worker: Brotli plus `Cache-Control: no-cache`. Compression and immutable script caching are already enabled; they are not missing fixes.

## Scope and reproduction

Implemented here: the audit artifacts and deterministic English browser-test setup. No application code, deployment, database, animation or cache strategy was changed.

Not verified: physical Android/iOS installed-app launch timings, Safari update/push delivery, real GPU frame rate or INP, production backend latency, non-English loading medians, every student/teacher/admin/certificate route, or actual offline learning functionality. Lighthouse best-practices scores of 100 do not certify PWA completeness.

Reproduce loading with `AURA_COMPARE_LOCALE=en AURA_BEFORE_URL=http://127.0.0.1:4271 AURA_AFTER_URL=http://127.0.0.1:4272 AURA_COMPARE_OUTPUT=/tmp/aura-pwa-push-audit-2026-10-30 node scripts/compare-glisse-performance.mjs`, serving the two standalone build outputs. Browser suites require Playwright via AURA_PLAYWRIGHT_PATH and a production build. Raw Lighthouse reports, cache probe and header capture are under `/tmp/aura-pwa-push-audit-2026-10-30/`; companion committed JSON retains all 36 measurements, medians, requested asset inventories, cache probe and live header evidence. Temporary build folders include local configuration and must not be published.
