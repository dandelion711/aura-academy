---
title: Lighthouse public checks and negative regression coverage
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
Authentication is required only for the student, teacher, and admin profiles measuring /portal. The public profile deliberately measures / and /login with a signed-out browser.

## Tried and ruled out
Trail check matched a rejected-approach sentence about unauthenticated portal measurement against public-page documentation and a negative regression test. Those were lexical false positives, not a return to the rejected behavior. The public description and test title now state the intended scope more directly.

## Watch out
A regression test that supplies an unexpected final destination and asserts a failure protects authenticated coverage. Keep it. Local integration tests must resolve their temporary directory through realpath on macOS before computing the LHCI hook path, because the child process resolves /var to /private/var.
