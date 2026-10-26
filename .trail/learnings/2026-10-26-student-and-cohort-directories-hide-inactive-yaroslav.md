---
title: Student and cohort directories hide inactive records by default
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - ".github/workflows/lighthouse.yml"
  - docs/lighthouse-ci.md
  - lighthouserc.cjs
  - package.json
  - scripts/lighthouse/auth.cjs
  - scripts/lighthouse/browser.integration.mjs
  - scripts/lighthouse/config.test.mjs
  - scripts/lighthouse/run.mjs
  - scripts/lighthouse/summary.mjs
  - scripts/lighthouse/summary.test.mjs
---

## Decided
Use a local, default-false Show inactive switch for the student directory, admin cohort directory, class cards, and teacher cohort management list. Students with status other than active are inactive; archived cohorts are inactive, while drafts remain discoverable. Filter before pagination/counting and keep the full source snapshot for details, billing, and history. The shared native checkbox switch supports keyboard focus and a 44px label target with English/Russian labels.

## Tried and ruled out
Do not change account or course status when flipping this visibility filter. Do not discard archived data from snapshots or hide drafts. A visually hidden 1px checkbox behind a decorative track blocked browser pointer checks; use an invisible input covering the track instead. Search fixtures need a unique archived cohort name because broad search also matches students in other cohorts.

## Watch out
Admin and teacher intercepted browser suites pass with real directory show/hide checks, drafts, counts, search, pagination, and existing mobile layouts. Typecheck and touched-source lint pass. These filters apply to directories, not historical enrollments or financial records. The shared checkout contains unrelated changes; only this task's edits were prepared for commit. Branch-wide trail check flags 20 pre-existing Lighthouse workflow/documentation/package keyword conflicts, outside this change; no prior decision is reversed here.
