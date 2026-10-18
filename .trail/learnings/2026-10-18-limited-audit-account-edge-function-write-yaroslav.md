---
title: Limited audit-account Edge Function write guards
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
  - scripts/test-teacher-cohorts-edge.mjs
---

## Decided
Audit accounts with verified Auth app_metadata.lighthouse_audit=true now receive HTTP 403 for all manage-user actions, course-platform actions other than load/students/preview, student-login-link creation/revocation, and web-push-test sends. The same guards cover the audit administrator. Local source and the four live functions have the guards; existing deployed function source and JWT settings were preserved when applying the live insertions.

## Tried and ruled out
The request is deliberately limited to straightforward Edge Function guards. No complete database, Storage, RPC, or self-service Auth restriction was attempted. Neither request payload fields nor user-editable user_metadata can override the verified audit flag.

## Watch out
Course preview is pure and must remain available. Login-link inspection/redemption and PWA session handoff stay enabled. The deployed manage-user baseline differs from the checkout in teacher account password behavior; only the guard was added live. A future full deployment from this checkout would also ship that separate pre-existing difference. Run npm run test:lighthouse:read-only for handler, mutation-denial, ordinary-account, and session regression checks.
