---
title: Portal retention deployed on the live release without reverting certificates
author: Yaroslav
date: 2026-11-06
branch: main
touches:
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
  - docs/exam-ui-screenshots/07-student-camera-setup.png
  - docs/exam-ui-screenshots/08-student-positioning.png
  - docs/exam-ui-screenshots/09-student-exam-notices.png
  - docs/exam-ui-screenshots/10-student-ready.png
---

## Decided
Deployed portal workspace retention feature commit 7605300 by replaying it onto actual live source a4ea3cf, rather than publishing the original local main tree. The live tree already contained the independent-certificate fix absent from local main. Clean managed release branch codex/release-portal-retention produced source 3c951d06b29a13e7cc029796201e33fadafff5cb. Cloudflare aura-academy version d51be553-a20e-4646-b33f-b3c07b90c454 serves 100% of traffic; preserved remote variables with --keep-vars. No backend or database deployment was required.

## Tried and ruled out
Do not deploy local main blindly when live build-info names a separate release lineage. Compare actual source trees and replay only this feature on the existing live release. Node fetch timed out on the Mac's route while curl worked; curl then verified the custom-domain build identifier and downloaded asset bytes.

## Watch out
Production build and packaging dry run succeeded; 14 student overview/performance tests passed. aura-academy.uk returned 200 for root, login, portal, service worker, manifest and offline page. Service worker plus StudentPortal JS/CSS, StudentWorkflow, portal and glass split assets exactly matched local SHA-256 hashes. This verifies release delivery, not Temnikova's account or installed macOS PWA behavior. Earlier feature browser checks and the known exam typecheck/scrollbar assertions remain described in the feature commit. Previous production version 99b77e7c-c1c2-4373-9ef3-c62a2fb7a16d is available for rollback. Trail lexical findings are reviewed in the original feature commit; preparation intentionally supersedes the older zero-history-on-overview student rule while retaining refresh and navigation invariants.
