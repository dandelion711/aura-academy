---
title: Publish analytics separately from unrelated local main commits
author: Yaroslav
date: 2026-11-17
branch: codex/publish-analytics
touches:
  - docs/admin-analytics-implementation.md
  - package-lock.json
  - package.json
  - scripts/test-analytics-loading.mjs
  - scripts/test-analytics-metrics-browser.mjs
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/analytics/AdminAnalytics.tsx
  - src/components/portal/analytics/AnalyticsControls.tsx
  - src/components/portal/analytics/CashflowChart.tsx
  - src/components/portal/analytics/analytics.css
---

## Decided
Publish the complete analytics feature from an isolated checkout based on origin/main, including staff navigation, report/API/UI, summary projection, CSV, rates, backend source/config and focused checks. Local main contained many unrelated unpushed changes, so do not push its full history. Glisse 0.6.0 and its lockfile are necessary because remote main's 0.4.3 lacks SegmentedControl imported by AnalyticsControls.
## Tried and ruled out
The first isolated build against remote dependencies failed because SegmentedControl was missing. Including the already-tested dependency pin resolves it. Keep wallpaper, auth, cohort, certificate and exam changes outside this release. Trail check's 20 matches are in existing analytics documentation and preserve wallet allocation, current admin authorization, delivered recognition and separate projection rules.
## Watch out
Verified 600 automated tests, typecheck, production build, focused Chromium metric regression and bundle isolation. Backend projection was already deployed separately. This Git push does not itself certify frontend hosting deployment or physical device optics. Original local main remains intact and may diverge from the analytics-only remote commit.
