# Glisse checks and before/after performance

27 October 2026. The Glisse UI works in the targeted Chrome browser checks, but adds a measurable loading and main-thread cost. It is not a performance improvement.

## Verification

| Check                                               | Result                                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application/edge-function unit tests                | 553 passed                                                                                                                                                                                                                                                                                                                          |
| TypeScript                                          | Passed after fixing the legacy billing dropdown's optional class ID                                                                                                                                                                                                                                                                 |
| Cloudflare production build                         | Passed                                                                                                                                                                                                                                                                                                                              |
| Standalone Node production build                    | Passed for baseline and Glisse versions                                                                                                                                                                                                                                                                                             |
| ESLint on changed UI and comparison/browser scripts | Passed                                                                                                                                                                                                                                                                                                                              |
| Full-repository ESLint                              | Fails on existing `src/lib/course-platform/domain.ts:164` (`no-explicit-any`); eight existing refresh warnings. The same `any` exists in the baseline.                                                                                                                                                                              |
| Lighthouse tooling tests                            | 30 passed                                                                                                                                                                                                                                                                                                                           |
| Lighthouse real-browser integration                 | Passed: sign-in, role rejection, session persistence, audit collection                                                                                                                                                                                                                                                              |
| Login and student-link layouts                      | Passed at 360, 390, 768, 1024, 1440 and 1920px                                                                                                                                                                                                                                                                                      |
| Calendar subscription browser flow                  | Passed at 320, 390 and 1440px                                                                                                                                                                                                                                                                                                       |
| Student/teacher learning portals                    | Passed: overview, learning pages, finances and mobile layouts                                                                                                                                                                                                                                                                       |
| Targeted Glisse controls                            | All nine passed at 320, 390 and 1440px; includes English/Russian switching, notification read action, account settings, sidebar navigation, calendar enable flow, overview return, billing and performance class selection, keyboard selection/focus restoration and horizontal-overflow checks. The 320px run uses reduced motion. |
| Existing performance/certificate browser suite      | Stops at `scripts/test-performance-portals.mjs:520` waiting for the certificate heading. The identical failure occurs on baseline `588a864`, before the changed class selector is reached. This suite remains unresolved.                                                                                                           |

The billing fix gives a legacy account without a class ID a stable, nonempty selection value. Previously the new dropdown received `undefined`, which failed TypeScript and did not meet Radix's selection-value contract. The stable value is used consistently to find and display that account. Course-backed billing keeps its own course IDs.

The existing performance browser test was adapted from native `selectOption` calls to the new combobox/option interaction. Its earlier certificate-page failure prevents this suite from verifying those later assertions; the dedicated Glisse browser test verifies class selection separately.

## Comparison method

- Baseline: `588a864`, immediately before the real Glisse integration. Current: `ebe7e1e` plus the legacy billing fallback described above.
- Both versions built with `npm run build:yandex` and served by their standalone Node servers on localhost. The deployed public website was not changed or audited.
- Chrome 156.0.8078.48, Lighthouse 12.6.1, standard mobile/desktop profiles. Mobile uses Lighthouse's simulated throttling and 4× CPU slowdown.
- Three runs for each page/device/version: **36 audits**. Results below are separate medians. Version order alternates between repetitions; browser contexts are fresh for each audit.
- Student audits use the same intercepted synthetic session, two classes and 48 lessons, with no production backend requests for application data. The session is retained through Lighthouse navigation, and the harness rejects portal redirects or missing student workspace/data.
- The normal first-session installation invitation is allowed. Its image may become the largest contentful element, so portal LCP includes that first-session UI.
- These Node servers deliver uncompressed assets. This makes absolute simulated loading times substantially worse than a compressed CDN deployment. Use the deltas to assess this local comparison, not as production speed measurements. Gzip figures below are calculated from the downloaded files and are not the wire transfers in these audits.
- This measures page loading in Chrome. It does not establish frame rate, battery consumption, Safari/Firefox behavior, or performance on physical phones.

## Median Lighthouse performance scores

| Page                | Mobile before | Mobile Glisse | Change | Desktop before | Desktop Glisse | Change |
| ------------------- | ------------: | ------------: | -----: | -------------: | -------------: | -----: |
| Login               |            62 |            60 |     −2 |             95 |             93 |     −2 |
| Student overview    |            59 |            59 |      0 |             82 |             81 |     −1 |
| Student performance |            62 |            60 |     −2 |             83 |             82 |     −1 |

## Median loading and blocking metrics

LCP is the time until the largest contentful element is painted. TBT is main-thread blocking during loading; lower is better for both.

| Page/device         | LCP before | LCP Glisse | Change | TBT before | TBT Glisse |
| ------------------- | ---------: | ---------: | -----: | ---------: | ---------: |
| Login/mobile        |      6.90s |      7.28s | +373ms |        0ms |        0ms |
| Overview/mobile     |     14.90s |     15.33s | +425ms |       72ms |       83ms |
| Performance/mobile  |     14.82s |     15.35s | +524ms |       62ms |      145ms |
| Login/desktop       |      1.24s |      1.32s |  +80ms |        0ms |        0ms |
| Overview/desktop    |      2.76s |      2.82s |  +61ms |        0ms |       36ms |
| Performance/desktop |      2.78s |      2.86s |  +81ms |        0ms |       31ms |

Login and mobile overview have median CLS 0 before and after. Mobile performance CLS changes from 0.0221 to 0.0275; both remain below 0.1. Desktop changes are small (overview 0.00044→0.00045; performance 0.00303→0.00301).

## Download cost

All sizes below are decimal KB and cover JavaScript actually requested by each audited page, not all files in the build.

| Page        |   JS before |   JS Glisse | Increase | Gzip before | Gzip Glisse | Gzip increase |
| ----------- | ----------: | ----------: | -------: | ----------: | ----------: | ------------: |
| Login       |   777.99 KB |   829.69 KB | 51.71 KB |   238.07 KB |   254.06 KB |      16.00 KB |
| Overview    | 1,911.78 KB | 1,964.01 KB | 52.23 KB |   561.58 KB |   577.57 KB |      15.99 KB |
| Performance | 1,909.24 KB | 1,961.48 KB | 52.23 KB |   560.16 KB |   576.15 KB |      15.99 KB |

This is approximately 6.6% more raw JavaScript on login and 2.7% more on the student pages. Gzip increases by approximately 6.7% on login and 2.8–2.9% on student pages.

## Other scores and limitations

Accessibility remains 95 on five page/device combinations; desktop performance rises from 95 to 96. Login SEO and best practices remain 100. Private pages intentionally omit SEO. Student best-practice scores are unchanged at 82 mobile/81 desktop: the reports flag missing source maps and an Authorization wildcard CORS deprecation from the synthetic response headers. The latter belongs to this harness, not the production backend, and these private best-practice scores should not be presented as production scores.

The repeated results support a modest performance regression from the current integration, with a larger increase in mobile performance-page blocking. They do not establish which portion comes from download cost versus glass setup. The Glisse refraction code and the new stylesheet are now loaded through the shared language switcher, including on login. A future optimization should first reduce that initial dependency cost and then repeat these measurements.

## Reproducing and inspecting

Run `node --experimental-strip-types scripts/compare-glisse-performance.mjs` from the repository with the baseline server on port 4171 and the current server on 4172. Override these with `AURA_BEFORE_URL` and `AURA_AFTER_URL`; set `CHROME_PATH` if needed. `AURA_COMPARE_RUNS` defaults to 3 and `AURA_COMPARE_OUTPUT` defaults to `/tmp/aura-glisse-comparison`.

Run `node --experimental-strip-types scripts/test-glisse-browser.mjs` against the current server (`AURA_TEST_URL`, default port 4172). Set `AURA_PLAYWRIGHT_PATH` when Playwright comes from a shared runtime.

Do not run standalone Node builds concurrently if their `node_modules` directories are shared: Nitro writes a shared `.nitro` build cache. Build them sequentially. Do not run heavy checks alongside timed audits.

The compact evidence is committed in [glisse-before-after-2026-10-27.json](glisse-before-after-2026-10-27.json). The 36 detailed HTML/JSON reports from this session are in `/tmp/aura-glisse-comparison-final/`; browser screenshots are in `/tmp/aura-glisse-browser/`. Temporary reports may be removed by the operating system.
