---
title: Read-only Lighthouse accounts need backend enforcement
author: Yaroslav
date: 2026-10-18
branch: main
touches:
  - ".github/workflows/lighthouse.yml"
  - AGENTS.md
  - docs/lighthouse-ci.md
  - lighthouserc.cjs
  - package-lock.json
  - package.json
  - scripts/lighthouse/run.mjs
  - scripts/lighthouse/summary.mjs
  - scripts/lighthouse/summary.test.mjs
  - ".puppeteerrc.cjs"
---

## Decided
The lighthouse_audit app_metadata flag currently identifies dedicated accounts; no mutation guard consumes it. Their student, teacher, and admin profile roles still confer normal capabilities. A future read-only capability should preserve those display roles and read access while denying academy-data mutations across direct database access, mutating RPCs, Edge Functions, and file uploads.

## Tried and ruled out
Inspection only; no permissions were changed. Row-level policies alone do not cover the service-role client used by the course-platform Edge Function.

## Watch out
Keep login, token refresh, and necessary session housekeeping working. Retaining identical page content and controls should keep navigation Lighthouse scores comparable; hiding controls or producing failed startup requests changes the measured page. Account permission restrictions and the amount of visible test data are separate concerns.
