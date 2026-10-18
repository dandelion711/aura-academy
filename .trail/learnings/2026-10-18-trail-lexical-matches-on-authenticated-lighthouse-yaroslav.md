---
title: Trail lexical matches on authenticated Lighthouse and audit guards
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
The authenticated Lighthouse profile implementation and audit-account Edge Function guards are consistent with the intended behavior. The portal checks sign in, verify the expected active role, and fail if collection redirects away. The guards use the Auth-verified app_metadata flag and tests assert mutations are rejected while allowed reads remain available.

## Tried and ruled out
`trail check` produced 13 lexical matches against current code and docs. These are false positives: portal sign-in findings concerned unauthenticated `/portal` measurement, while this change adds real login and redirect validation; metadata findings concerned user-editable metadata, while these guards consume verified `app_metadata`; the edge-function scope finding is addressed by adding guards to the four functions named in the docs. The public summary and rejection tests also describe or test these protections.

## Watch out
When committing this change, explain the false positive matches in the commit message. Do not weaken authenticated collection, verified metadata checks, or mutation-denial coverage to satisfy lexical matching.
