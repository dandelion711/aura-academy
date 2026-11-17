---
title: Monthly analytics deployed with live cross-role access checks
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
The owner authorized deployment after the local analytics implementation. Deployed feature commit 0189d0c directly to the existing aura-academy Cloudflare Worker, preserving remote variables, and deployed admin-analytics version 1 to the existing Aura University Supabase project with verify_jwt=true. Relative source dependencies are included. The production custom-domain build-info reports the exact feature commit. No database changes were needed and no older unpublished Git commits were pushed.

## Tried and ruled out
Do not equate an uploaded Worker with the release being live: verify build-info on the real custom domain and fetch the split analytics assets there. Do not infer administrator access from a valid JWT alone. Live calls using existing audit credentials confirmed admin 200, student/teacher 403, absent/invalid JWT 401 and invalid period 400. Financial response bodies were not printed; test sessions were signed out afterward.

## Watch out
Desktop and phone screen checks remain with the owner. This release has HTTP and asset checks, not browser certification. Trail's prose keyword matches in the implementation document do not change the previously reviewed ledger/access invariants; updated documentation records deployment status and verification only. The production feature commit remains 0189d0c even when this later documentation commit is added locally.
