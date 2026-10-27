---
title: Glisse before-after audits use isolated production builds and real combobox interactions
author: Yaroslav
date: 2026-10-27
branch: main
touches:
  - scripts/test-performance-portals.mjs
  - src/components/portal/StudentPortal.tsx
  - docs/performance-audit/glisse-before-after-2026-10-27.json
  - docs/performance-audit/glisse-before-after-2026-10-27.md
  - scripts/compare-glisse-performance.mjs
  - scripts/glisse-browser-fixture.mjs
  - scripts/test-glisse-browser.mjs
---

## Decided
Compare baseline 588a864 with the Glisse implementation using standalone Node production builds, intercepted identical student data, cold browser contexts, three runs per page/device/version and alternating version order. The committed report and JSON under docs/performance-audit/glisse-before-after-2026-10-27 capture 36 Chrome/Lighthouse audits. Glisse adds about 52 KB of requested JavaScript (16 KB gzip) and median performance scores fall 1-2 points on five combinations; mobile overview is unchanged. Browser checks cover the nine controls at 320, 390 and 1440 pixels, including reduced motion, translations, notification reads, account settings, calendar, navigation and keyboard class selection.

## Tried and ruled out
Do not build two Nitro versions concurrently with a shared node_modules directory: both write its .nitro cache and one can delete the other's SSR output. Build sequentially. Seed localStorage only when the injected document origin matches the application; Lighthouse visits documents that cannot access storage. Wait for closing popup elements to detach before reopening or sending keys; otherwise a browser test may target the departing popup. Native selectOption/inputValue cannot exercise the new Radix combobox.

## Watch out
Local standalone Node responses are uncompressed; absolute throttled load times are not deployed CDN measurements. The first-session install invitation can become the LCP element. Private best-practice scores also include a synthetic CORS-header warning. Full lint still finds an existing no-explicit-any error in domain.ts:164, and the older performance/certificate browser suite stalls at its certificate heading on both baseline and Glisse. These are recorded separately from passing checks. The optional legacy billing classId needs a stable nonempty selection fallback. The branch-wide trail check may flag prose in the earlier assessment and this report; the report documents observed limitations and does not restore rejected approaches.
