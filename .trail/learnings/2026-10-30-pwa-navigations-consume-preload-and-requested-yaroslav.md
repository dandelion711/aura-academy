---
title: PWA navigations consume preload and requested public startup images cache by release
author: Yaroslav
date: 2026-10-30
branch: main
touches:
  - package-lock.json
  - package.json
  - scripts/pwa/plugin.ts
  - scripts/pwa/service-worker.js
  - scripts/test-pwa-browser.mjs
  - scripts/test-pwa-worker.mjs
  - src/components/exams/ExamScheduler.tsx
  - src/components/exams/ExamWorkspace.tsx
  - src/components/exams/StudentExamSetup.tsx
  - src/components/portal/CoursePortalFinance.tsx
---

## Decided
Enable optional navigation preload during production worker activation and consume preloadResponse before ordinary fetch. Keep online error status responses, network-failure-only offline fallback, no private HTML/API caching, and existing update timing. Enable failures are nonfatal. Extend generated asset allowlist only to hashed startup logo/icon/mascot/wallpaper images; cache on request, not bulk precache. Release cleanup still bounds retained versions.
## Tried and ruled out
Enabling preload without consuming it duplicates navigation requests. Caching arbitrary images or personalized HTML to claim offline support is unnecessary. Tests cover absent/rejected preload, 404/503 preservation, no duplicate fetch, image allowlist and authorization bypass. Production PWA browser suite verifies preload enabled and requested startup image offline retrieval, plus existing update/offline/push simulations.
## Watch out
This improves returning network-first launches; the portal still requires a connection and offline navigation still opens reconnect guidance. Unknown image URLs are never written to Cache Storage. Trail check may match historical audit documentation to implementation prohibitions; these changes do not alter optics, localization, authorization or active-session update policy.
