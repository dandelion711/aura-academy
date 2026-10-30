---
title: Compare pushed PWA releases with pinned locale and separate cache probes
author: Yaroslav
date: 2026-10-30
branch: main
touches:
  - scripts/test-pwa-browser.mjs
  - docs/performance-audit/pwa-push-comparison-2026-10-30.json
  - docs/performance-audit/pwa-push-comparison-2026-10-30.md
---

## Decided
Audited previous origin/main push 55f783e against latest 1343191; fresh fetch and live build-info both confirmed the latest SHA. Three English-pinned runs for login/student overview/performance on mobile and desktop produced 36 successful Lighthouse audits. Mobile overview median score fell 59 to 52 and blocking rose 63 to 349 ms despite English portal JS falling 1911.8 to 1850.2 KB. Results and cache/header evidence are in docs/performance-audit/pwa-push-comparison-2026-10-30.{md,json}. Pin the English preview context in test-pwa-browser.mjs; browser locale detection otherwise breaks its English selectors.
## Tried and ruled out
The glass worker is in ASSETS and loads offline after caching. Live script responses already use Brotli and immutable one-year caching. A fresh baseline archive build reproduced all 63 reused baseline JS/CSS assets byte-for-byte. Do not recycle intermediate October 29 optimization results as final-push measurements. Puppeteer page-only offline emulation did not reliably exercise worker networking; the separate cache probe uses Playwright context-wide offline instead.
## Watch out
Local Lighthouse responses are uncompressed with synthetic APIs and do not establish production latency or physical installed-PWA performance. LCP selects an install image before redesign and glass after; interpret TBT and readiness alongside it. Both versions retain network-first private HTML, reconnect-only offline navigation, and disabled navigation preload. JS/CSS/fonts are service-worker cached; the new wallpaper is not, although ordinary HTTP caching can help online visits. Cache probe disabled HTTP cache to isolate that distinction. Recommendations are unimplemented; only the test locale setup changed.
