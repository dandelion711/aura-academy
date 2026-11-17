---
title: Deployment archives isolate analytics from concurrent local edits
author: Yaroslav
date: 2026-11-03
branch: main
touches:
  - docs/admin-analytics-implementation.md
  - docs/exam-ui-screenshots/01-teacher-schedule.png
  - docs/exam-ui-screenshots/02-teacher-exam-list.png
  - docs/exam-ui-screenshots/03-teacher-exam-details.png
  - docs/exam-ui-screenshots/04-teacher-monitoring-and-log.png
  - docs/exam-ui-screenshots/05-teacher-errors-only.png
  - docs/exam-ui-screenshots/06-student-overview.png
  - docs/exam-ui-screenshots/07-student-camera-setup.png
  - docs/exam-ui-screenshots/08-student-positioning.png
  - docs/exam-ui-screenshots/09-student-exam-notices.png
---

## Decided
During the authorized analytics deployment, unrelated wallpaper/package edits appeared in the shared checkout. Rebuilt from a clean git archive of feature commit 0189d0c in a temporary directory, supplying only existing public VITE configuration and the explicit build commit. Redeployed that isolated build to aura-academy. The final Cloudflare version is 57e288b2-6f7e-4b0e-a5c6-b9ac04612437; build-info and exact analytics asset SHA-256 comparisons on aura-academy.uk match the clean release. Leave concurrent edits untouched and uncommitted.

## Tried and ruled out
A build-info commit label by itself does not prove a shared checkout had no uncommitted source edits. A release from an archived commit removes that ambiguity without checking out or reverting another task's work. Do not include unrelated working-tree files in the deployment documentation commit.

## Watch out
The documentation-only deployment diff produced eleven lexical trail-check conflicts, all at implementation-document lines describing existing admin access tests and release metadata. This does not introduce service-role clients into the browser, infer authorization from JWT alone, alter ledger calculations, impersonate students, or claim screenshot/browser verification. Commit the accurate deployment record with this explicit review rather than changing its terminology to silence the matcher.
