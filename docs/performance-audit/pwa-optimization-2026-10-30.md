# PWA startup optimization — 30 October 2026

Student overview now requests about 498 KB less JavaScript (26.5%). Mobile lab LCP improved from 14.91 to 12.35 seconds in the isolated comparison. Login downloads 24 KB less JavaScript; its Lighthouse score remains 61. This improves initial loading while keeping the glass design and tested widget navigation.

## Implemented behavior

Previously, importing StudentPortal also imported detailed attendance, billing, homework history, performance, reporting and evaluation screens. The overview now loads its own code and small shared headings/tiles. Detailed screens live together in StudentWorkflow.tsx and download on the first detail visit. This is one combined detail bundle, not a separate bundle for each tab.

Normal student navigation first resolves that module while retaining the overview, then commits the destination and starts its existing expansion. The resolved component is retained so React.lazy cannot insert a placeholder frame at the start of the animation. Outdated navigation requests are ignored and pending navigation is cancelled on unmount. If a download fails, the existing portal refresh-error notice is used and the current screen remains. Direct detail URLs and embedded staff previews retain the existing WidgetBoundary loading presentation. StudentPortalContent remains exported for staff previews; financial visibility rules, data loading, exam overview and translated text are preserved.

The initial lazy version broke the navigation suite's midpoint-entrance assertion by animating a placeholder before real detail content mounted. Resolving the component before navigation fixes that. The test's click helper now waits for the destination URL before checking the animation, because the first click may download code before navigation commits. All existing assertions remain, including scrollbar, focus, width, snapshot and contact-shadow cleanup checks.

Previously, login's glass-button module also imported the class-selector implementation and its Radix dependencies. GlassClassSelect now lives in portal-glass-select.tsx; both finance and student workflow callers use it directly. Login retains its glass sign-in button/menu, existing error messages and lightweight catalog, while avoiding those selector dependencies. No design density, optics, animation duration or visual fallback was reduced.

Previously, returning PWA navigation waited for the worker before starting its HTML fetch. The worker now enables optional navigation preload and consumes its response before ordinary fetch, avoiding a duplicate request. Unsupported browsers and preload failures retain normal fetching. Online 404/503 responses keep their status, personalized HTML/API responses are not cached, and network failure still opens the reconnect page. See [MDN navigation preload](https://developer.mozilla.org/en-US/docs/Web/API/NavigationPreloadManager).

The generated asset allowlist now includes hashed startup logos, icons, mascots and student wallpapers. They enter the existing release cache only when requested, avoiding a bulk download on install. Unknown images, authenticated requests and query-bearing requests are excluded from writes as before. Release cleanup bounds retained versions. This improves offline availability of public artwork; it does not implement offline lessons or cache private student data.

A small existing exam-store type error is also corrected: the expiry map explicitly returns Exam, so TypeScript retains the status union instead of widening it to string. Runtime behavior is unchanged.

## Controlled loading comparison

- Before: `2f70de3` (the pre-optimization code including the initial local-exam feature), built from an archive in `/tmp/aura-pwa-opt-baseline`.
- After: production source corresponding to `3859088` plus `d1c799c`, built in `/tmp/aura-pwa-opt-candidate`. These commits contain the PWA policy and entry-code changes respectively. Only the optimization source and the exam type annotation were overlaid onto an archive; concurrent exam-backend, LiveKit, dependency and Supabase edits in the shared checkout were excluded.
- Both use shared installed libraries and standalone Node builds, served at 127.0.0.1:4271/4272. The final complete candidate build is used for measurements. English is explicitly pinned, authenticated backend data is synthetic and identical, each audit has a fresh browser context, and version order alternates. Three samples per version/page: **12 successful mobile audits**, Chrome 156.0.8078.48, Lighthouse 12.6.1, Node 25.9.0, with no Lighthouse warnings or runtime errors.
- Local responses are uncompressed and the backend is intercepted. Absolute LCP values are not live CDN performance. The comparison is fresh browser loading, not a returning installed-app benchmark. No production build or UI test suite ran during collection; small lint/guidance/commit operations ran during portions of collection. Main-thread timings are noisy, as the ranges below show.

| Mobile page      |  JS before → after | Estimated gzip before → after | Performance score |             LCP |          TBT |
| ---------------- | -----------------: | ----------------------------: | ----------------: | --------------: | -----------: |
| Login            |   848.3 → 824.3 KB |              262.4 → 253.8 KB |           61 → 61 |   7.28 → 7.06 s |    3 → 37 ms |
| Student overview | 1878.7 → 1380.7 KB |              561.2 → 420.2 KB |           42 → 52 | 14.91 → 12.35 s | 673 → 360 ms |

Sizes are decimal KB from unique requested JS files in the first sample of each page/version. Gzip is independently calculated at level 9, not measured CDN transfer size. Requested CSS is unchanged: 155.5 KB login and 165.4 KB overview. The prior push audit used an earlier baseline without the exam feature; do not subtract its medians from these to quantify this change.

Overview LCP ranges are 14.88–15.61 s before and 12.26–12.55 s after. In the inspected first runs, LCP selects the same glass-panel selector in both designs. Its improvement is useful evidence but remains a decorative-element metric rather than proof of usable-content readiness. Overview score ranges are 29–57 before and 50–56 after; TBT ranges are 146–2291 ms before and 249–441 ms after. The lower blocking median is promising but does not establish a precise CPU improvement. Login score is unchanged across all samples, and its TBT ranges overlap (1–43 ms before, 5–84 ms after); no CPU improvement is claimed for login.

## Verification and limits

- 570 unit tests pass, including 11 worker cases. New cases cover optional/denied preload activation, consuming successful/error preload responses without a second fetch, missing/rejected preload fallback, offline navigation and image/authentication caching exclusions.
- Standalone production build and TypeScript check pass for the isolated candidate. Changed-source lint has no errors; StudentPortalShared's mixed component/helper exports produce one React-refresh warning.
- Production PWA browser suite passes with actual preload state enabled and a requested startup image retrieved offline, alongside retained-chunk handling, private-cache exclusion, simulated installation/push behavior, Russian offline recovery and queued-update checks.
- The delayed-download browser check confirms no StudentWorkflow request on overview, preserves the same workspace and URL while its download is held, and successfully renders homework history after release.
- The existing widget navigation suite passes **200 assertions** across 1920/1440/390/844-width student views, landscape, staff previews and real-scrollbar fixtures. It also passed against the baseline. The startup browser suite passes student/teacher entry paths, missing CSS/JS, local fonts, reduced motion and continuous loading animation.
- The current checkout contains unrelated concurrent exam/backend/dependency edits. They are not included in these optimization commits or measurements, and were not reverted. The isolated type check certifies the optimization candidate rather than every concurrent working-tree change.
- Not verified: real phone GPU/frame rate, Safari physical-device behavior, field INP, real installed-app launch timings, real push delivery, live backend latency, all staff/admin/certificate screens or non-English loading medians. No deployment or push was performed.

The first detail visit now pays the deferred download; this trades unused initial code for work needed on demand. An existing full-screen loading presentation remains for direct entry. Optional future work is splitting the combined detail bundle further, profiling remaining material initialization/compositing on a physical phone, and recording returning installed-app startup with navigation preload. The product still needs a connection to cold-launch its private portal.

Raw Lighthouse reports: `/tmp/aura-pwa-optimization-results-2026-10-30/`. The committed companion JSON retains all 12 runs, medians, environment metadata and exact requested asset inventories. Reproduction uses the existing `scripts/compare-glisse-performance.mjs` harness restricted to mobile `/login` and `/portal`, with AURA_COMPARE_LOCALE=en and AURA_BEFORE_URL/AURA_AFTER_URL pointing at the isolated production servers. Temporary build folders include local configuration and must not be published.

## Optimization-only publication

The publication branch starts from remote `1343191` and excludes the interleaved local and backend exam features. It reapplies the PWA/workflow/select optimizations, omits the local-exam overview widget and exam-store type annotation, and explicitly pins the English PWA fixture. The measurements above remain the original comparison against `2f70de3`; they are not a new benchmark of this release. The isolated optimization-only release is separately checked for build, types, PWA lifecycle and widget navigation before pushing.
