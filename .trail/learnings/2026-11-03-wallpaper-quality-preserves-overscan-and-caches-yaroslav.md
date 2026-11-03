---
title: Wallpaper quality preserves overscan and caches across browser restarts
author: Yaroslav
date: 2026-11-03
branch: main
touches:
  - docs/admin-analytics-implementation.md
  - package.json
  - src/assets/portal/student-waves-desktop.avif
  - src/assets/portal/student-waves-mobile.avif
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
---

## Decided
Keep the user's existing fixed wallpaper inset of -20vmax and the 1024px desktop/portrait breakpoint. Re-encode the original supplied PNGs at their native 1672x941 and 941x1672 dimensions using Sharp AVIF quality 90, effort 7, 4:4:4 chroma and 10-bit output. This supersedes the earlier quality-65 encoding choice; it does not add resolution. Desktop/mobile files are 59079/54727 bytes. At 1920x1080 the background is approximately 71% larger than ordinary cover because both axes extend by 40vmax. Existing release-allowlisted, requested-image caching already includes these files, so do not change the worker just to cache the replacements.

## Tried and ruled out
Do not resize the small originals and claim recovered detail. Quality 95 made the desktop 183626 bytes for only another 1 dB PSNR versus quality 90. Page-level offline emulation after restarting Chrome did not disconnect the service worker's navigation preload; the regression instead stops its own local production server, disables HTTP cache, and verifies offline SHA-256 hashes plus decoding after a full persistent-profile browser restart.

## Watch out
The new test:pwa:wallpaper checks seven desktop/mobile viewport/DPR combinations, both breakpoint edges, unchanged overscan, release allowlisting, offline fallback and no private-route caching. Physical installed PWA and Safari behavior remain unverified; cache eviction/clearing is possible and private portal navigation still needs connectivity. Build, 11 worker tests, the existing PWA browser suite, wallpaper test and changed-script lint pass. Project typecheck still reports pre-existing ExamMedia.tsx maxBitrate and StudentExamSetup.tsx unused VideoOff errors. Branch-wide trail check reports 20 historical lexical conflicts in bun.lock and docs/admin-analytics-implementation.md, neither touched here; this asset/test/docs update does not reintroduce the rejected app behavior.
