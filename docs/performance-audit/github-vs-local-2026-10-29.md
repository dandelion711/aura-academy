# Deployed GitHub build versus local build — 29 October 2026

> Method correction: this historical comparison did not pin the application locale. Chrome language detection could select different languages because the two versions support different locale sets. These measurements are not a language-controlled comparison. The follow-up [mobile optimization audit](mobile-optimization-2026-10-29.md) explicitly pins English for both local versions.

The local build regresses most on the student overview under mobile CPU throttling. Desktop performance is broadly similar, with an improvement on the student performance page. These are controlled loading audits, not field measurements or interaction/frame-rate tests.

## Versions and method

- Baseline: `55f783e74d77c98059ca9c113db31f5712d14b04` (`origin/main`, last fetched 27 October). The live https://aura-academy.uk/build-info.json returned this exact commit and build time `2026-10-27T04:05:47.658Z` during this comparison. GitHub connector access failed and direct GitHub requests timed out or returned 404; newer undeployed GitHub commits could not be ruled out.
- Local: `a821e130745b5911c380d059d84f51254b93f263`, 48 commits ahead, plus the existing uncommitted StudentPortal.tsx and portal-glass.css changes. The removed overview count badge and revised text shadows are included. The JSON records their diff hash.
- Both versions use standalone Node production builds (`npm run build:yandex`), served on 127.0.0.1:4271 and :4272. The local build was produced in the current checkout and its output copied into an isolated temporary directory; the baseline was built from an archive of origin/main. Builds ran sequentially. Shared installed dependencies match the baseline lockfile except the added, unused-by-baseline Glisse package.
- Chrome/156.0.8078.48; Lighthouse 12.6.1; Node 25.9.0. Fresh browser context for every audit, identical intercepted student backend data, alternating version order, three runs per page/device/version: 36 completed audits. Runtime-error, redirect, student workspace and student-data checks passed.
- Default Lighthouse simulated mobile and desktop settings. The fixture retains first-session UI behavior, including install invitations; this is not a returning installed-user measurement.
- Standalone responses are uncompressed. Timings exaggerate the network cost relative to CDN compression and should be read as comparative lab results. The synthetic backend excludes real database/network latency.

## Median results

Scores are out of 100. TBT is total blocking time: time beyond 50 ms spent in long main-thread tasks during loading. Lower is better. LCP is the largest-contentful-paint time; different designs can select different elements.

| Device | Page | Score baseline → local | LCP baseline → local | TBT baseline → local |
|---|---|---:|---:|---:|
| Mobile | Login | 62 → 60 | 6.92 → 7.28 s | 0 → 0 ms |
| Mobile | Student overview | 59 → 37 | 14.76 → 10.97 s | 72 → 1266 ms |
| Mobile | Student performance | 61 → 60 | 14.83 → 10.99 s | 85 → 156 ms |
| Desktop | Login | 94 → 93 | 1.25 → 1.35 s | 0 → 0 ms |
| Desktop | Student overview | 81 → 80 | 2.76 → 3.00 s | 0 → 33 ms |
| Desktop | Student performance | 83 → 87 | 2.78 → 2.15 s | 0 → 53 ms |

The mobile overview score ranges were 58–59 baseline and 33–39 local; blocking time was 65–76 ms baseline and 1,076–2,151 ms local. The local performance-page mobile score ranged 50–60, so its one-point median decline is less conclusive than the overview regression. Desktop overview local scores ranged 80–87 versus 81–82 baseline.

## Downloaded code

Sizes below are requested JavaScript, not the sum of every emitted chunk. Decimal KB. Gzip values are calculated from the requested files with gzip level 9; they are estimates, not observed CDN transfers.

| Page | JavaScript baseline → local | Increase | Estimated gzip baseline → local |
|---|---:|---:|---:|
| Login | 778.0 → 844.0 KB | +66.0 KB | 238.1 → 261.1 KB |
| Student overview | 1911.8 → 2123.3 KB | +211.5 KB | 561.6 → 631.6 KB |
| Student performance | 1909.2 → 2120.8 KB | +211.5 KB | 560.2 → 630.2 KB |

Requested CSS rises by 31.8 KB on every tested page (estimated gzip +6.9 KB). Across the entire output, JavaScript rises from 3,406,204 to 3,607,803 bytes (+201,599) and CSS from 126,118 to 157,952 bytes (+31,834). Total emitted code and requested code differ because pages request different chunk combinations.

## What the traces suggest

- The local mobile overview adds substantial glass-material initialization work. In its first run, the longest attributed glass-material task lasted 989 ms. Main-thread work rose from about 1.9 s to 5.8 s in that run. Lighthouse instrumentation also appears in long-task attribution, so this is evidence of a hotspot rather than proof that every extra millisecond belongs to one function.
- The portal translation chunk rises from 344,337 to 480,530 bytes (+136,193), accounting for much of the student-page code growth.
- Login now requests portal-glass, portal-glass-material and select chunks, even though it is a public page. Those new chunks contribute to its additional code and consistent two-point mobile score decline.
- The mobile overview LCP element changes from a widget preview heading to a glass material element. Its lower LCP time therefore does not establish faster meaningful-content readiness; the much higher blocking time explains why the overall score still falls.

## Recommended next work (not implemented)

1. Profile and reduce glass-material initialization on mobile, particularly synchronous material generation/rasterization. Re-run the mobile overview before shipping performance claims.
2. Split glass-only dependencies out of the public language-switcher import path so login need not download the material code.
3. Load portal translations by selected locale, then measure the requested bundle reduction.

## Scope and artifacts

Verified: production builds, 36 successful loading audits for login and student overview/performance, runtime/redirect/readiness guards, requested asset sizes. Best-practices medians are 100 throughout; accessibility medians remain 95 except local desktop performance at 96. Login SEO is 100 on both devices/versions.

Not verified: homepage (the initial browser probe redirected to login, so no homepage score is included), teacher/admin roles, certificates, other student screens, real backend latency, installed PWA startup, Safari, animation smoothness or interaction latency. No application changes or fixes were made for this comparison.

Raw Lighthouse HTML/JSON reports: `/tmp/aura-build-comparison-2026-10-29/reports/`. The companion committed JSON contains all 36 run measurements, medians, requested asset inventories and version/environment metadata. Existing harness: `scripts/compare-glisse-performance.mjs`, with AURA_BEFORE_URL, AURA_AFTER_URL and AURA_COMPARE_OUTPUT set to the locations above. Temporary build copies contain local environment configuration and must not be published.
