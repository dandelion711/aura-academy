---
title: Login mobile Lighthouse loses points to paint delay with CI variability
author: Yaroslav
date: 2026-10-18
branch: main
touches:
  - docs/performance-audit/login-lighthouse-2026-10-18.md
  - docs/public-page-performance.md
---

## Decided
Inspection of production run 39121630501 at d20bfa3 found /login medians of 67 mobile and 97 desktop; / entry scored 57 mobile and 96 desktop. The representative direct-login report loses 22 points to LCP, 6.9 to FCP, and 4.3 to Speed Index; TBT (35 ms) and CLS (0) get full credit. The LCP mascot is already a preloaded, high-priority 14 KB WebP. Its observed completion at 382 ms precedes first paint/LCP at 2468 ms; the dominant issue is rendering delay. Login eagerly imports both portal catalogs through usePortalI18n, transferring about 68 KiB, and the shared entry transfers about 204 KiB. Findings and remediation order are in docs/performance-audit/login-lighthouse-2026-10-18.md.

## Tried and ruled out
No application changes were made. Two fresh local production mobile runs with Lighthouse 12.6.1 and Chrome 155 scored 90 and 91, versus CI's 66/67/76. Versions and simulated profile match, but OS, machine, and network differ. This does not establish that the CI result is wrong or that bundle size alone explains the slow CI paint. Direct login does not wait for auth to render or use the entry startup overlay. Further mascot compression and blaming a login entrance animation are unsupported explanations.

## Watch out
The reports' simulated LCP breakdown and observed LCP phases use different timelines. Do not add them together. CI upload lacks raw traces; capture slow-run traces before assigning the extra observed pre-paint wait to a specific subsystem. The / entry route does wait for session restoration and client navigation, adding a distinct cost; preserve PWA recovery and signed-in routing if changing it. Historical local scores in docs/public-page-performance.md are not current production verification.
