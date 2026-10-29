# Student portal mobile optimization — 29 October 2026

The main mobile startup regression came from synchronous refraction-map rasterization and loading every full portal language catalog. This change preserves the unpushed glass design and moves its expensive image calculation off the main thread, while deferring unselected catalogs. No changes have been pushed or deployed.

## Review of the unpushed work

- Reviewed the diff against cached `origin/main` (`55f783e`), 49 local commits plus the two pre-existing working-tree edits at the start of this task. Traced shared glass surfaces, menus, student navigation, widget transitions, localization, PWA translation consumers and notification presentation. The glass redesign, Chinese localization, wallpaper and navigation changes are retained.
- The existing overview edits remove the class/subject count badge and soften heading text shadows. They were included in both local comparison builds and are now committed with the optimization.
- The pending diff also includes calendar gateway-path handling, daily refresh hints, one-hour reminders, and a Chinese push-locale migration. These were reviewed as release dependencies; no backend migration or function was applied or reverified against production in this task.
- The older navigation test still expected white workflow gutters, fixed document scroll height during live data resizing, and an opaque contact shadow until removal. Its white-gutter assertion failed on the pre-optimization build too. Updated assertions follow the intended tinted wallpaper and fading-shadow design while retaining width, footprint, focus, scroll restoration and shadow cleanup checks. The updated suite passes 200 assertions.

## Implemented behavior

Previously, Glisse computed per-pixel displacement and rim images synchronously in idle callbacks on the main thread. Large cards could occupy that thread for hundreds of milliseconds despite being scheduled as idle work. GlassPanel now sends the same Glisse 0.4.3 math to an OffscreenCanvas worker. The main thread only measures surfaces and attaches the resulting images/filter definitions. A resize debounce avoids computing every intermediate size; recent lens dimensions are reused, with a bounded unused cache and retention for mounted panels and closing snapshots.

The native buttons, Glisse Menu interactions, glass colors, blur, rim optics and optical density are preserved. Chromium retains its live-backdrop SVG filter. WebKit/Firefox retain the existing unmarked-backdrop blur/rim behavior; consumers requiring Glisse’s marked-backdrop copying or enhanced rim use its original renderer. Worker errors or absent support also fall back to original Glass. No node_modules patch or feature removal is used. Upstream MIT attribution is retained in the adapted worker math and shipped in `public/licenses/glisse-panel-MIT.txt`.

Previously, importing portal translations loaded English, Russian and Chinese together. English remains immediately available, while Russian and Chinese now load in separate chunks when selected. React consumers wait for the selected catalog, and manual language changes load before changing the visible language or saved preference. The current workspace remains mounted while a catalog is pending. Failed downloads preserve the active language and show the existing translated retry message; already-loaded languages can switch offline. Login retains its small catalog/error handling.

## Controlled production comparison

- Before: application `a821e13` (documentation-only HEAD `f97762a`) plus the existing overview/shadow edits, built at the start of the comparison task.
- After: `eaf498e`, including those same edits plus the worker/catalog optimization.
- Chrome/156.0.8078.48, Lighthouse 12.6.1, Node 25.9.0. Both versions use standalone Node production builds on loopback with identical intercepted student data, fresh browser contexts, alternating version order and three runs per page/device/version: **36 successful audits, without Lighthouse run warnings**.
- Both versions explicitly use English (`AURA_COMPARE_LOCALE=en`). The earlier GitHub-versus-local report did not pin the application language; it is annotated as an uncontrolled-locale historical comparison and should not be used to quantify this optimization.
- No other test suites or builds ran during the final collection. First-session UI behavior is retained. Local responses are uncompressed and backend calls are synthetic; these are comparative loading measurements, not deployed CDN or field timings.

| Device | Page | Performance before → after | LCP before → after | Blocking time before → after |
|---|---|---:|---:|---:|
| Mobile | Login | 61 → 60 | 7.24 → 7.28 s | 22 → 10 ms |
| Mobile | Student overview | 35 → 53 | 16.25 → 14.70 s | 1234 → 266 ms |
| Mobile | Student performance | 54 → 56 | 16.13 → 14.62 s | 269 → 209 ms |
| Desktop | Login | 93 → 93 | 1.33 → 1.34 s | 0 → 0 ms |
| Desktop | Student overview | 79 → 81 | 3.01 → 2.79 s | 46 → 18 ms |
| Desktop | Student performance | 80 → 81 | 2.96 → 2.76 s | 39 → 0 ms |

Mobile overview median blocking time fell **78%**. All three optimized scores (52–55) exceeded all three baseline scores (32–35). The LCP element remained the same glass overview panel in the inspected first runs, unlike the older GitHub comparison. This is an improvement, not a claim that mobile loading is fully optimized or that physical-device interaction latency was measured.

## Requested JavaScript

Decimal KB. Gzip values are calculated from the actual requested files at level 9, not observed CDN transfer sizes.

| Page | Before → after | Change | Estimated gzip before → after |
|---|---:|---:|---:|
| Login | 844.0 → 848.1 KB | +4.2 KB | 261.1 → 262.4 KB |
| Student overview | 2123.3 → 1849.6 KB | −273.7 KB | 631.6 → 551.3 KB |
| Student performance | 2120.8 → 1847.0 KB | −273.7 KB | 630.2 → 549.9 KB |

The worker itself is a 2,243-byte emitted asset. Russian and Chinese portal chunks remain available but are not requested on English startup. The worker moves optical calculations off the main thread; it does not remove the cost of filtering/compositing glass on a device GPU.

## Verification and remaining limits

- 560 unit tests and TypeScript checks pass. Standalone Node and Cloudflare production builds pass.
- Worker displacement/rim pixels match installed upstream Glisse at 390, 320 and 768 pixels with 2× pixel density. Resize dimensions, blocked worker requests and missing Worker support are tested. Delayed, failed, retried and offline language changes preserve the workspace/preferences as appropriate.
- Chromium menu checks pass at 1440/768/390/320 pixels, including keyboard interaction, notification reads, account settings, mobile navigation, reduced motion, classic controls, long inbox scrolling and retry states.
- Chromium and WebKit overview matrices pass at 1440/768/390/320 pixels, including all six launcher/return flows, keyboard focus, contrast/transparency fallbacks and classic/Russian/Chinese 320px layouts. A separate WebKit probe confirms all six panels actually use the worker at 1440 and 390 pixels.
- Wallpaper tests pass across desktop, portrait and landscape, including neighbor/shadow pixel comparisons, source tint, launch/return cleanup and menu workflow switching; teacher/admin preview navigation is also covered. Chinese entry, public courses, login and student overview/persistence pass at 1440/390/320 pixels.
- Changed-source lint has no errors. Full lint still fails on the existing `src/lib/course-platform/domain.ts:164` `no-explicit-any` issue; it is unchanged. Existing React refresh export warnings remain.
- Trail graph rebuilt. Trail checks report lexical conflicts in test/prose identifiers and historical guidance; the implementation preserves the optical/menu and storage-origin requirements. Reasons are recorded in the code commit and learning.
- Not verified: physical-phone GPU/frame rate, real-device Safari browser chrome, installed-PWA startup/offline/push, live backend timing, every teacher/admin/certificate workflow or production deployment. Service workers are blocked in the UI fixture matrices.

Raw Lighthouse HTML/JSON: `/tmp/aura-mobile-optimization-final/`. Companion JSON retains every run, medians, locale/environment metadata and requested asset inventories. Source and the original working-tree edits are committed locally in `eaf498e`; this report is a separate local documentation commit.

API references: [OffscreenCanvas worker PNG encoding](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas/convertToBlob), [React use and cached promises](https://react.dev/reference/react/use).
