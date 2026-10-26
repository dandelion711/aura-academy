---
title: Certificate Lighthouse coverage with one cross-role audit overview
author: Yaroslav
date: 2026-10-26
branch: main
touches:
  - ".github/workflows/lighthouse.yml"
  - ".gitignore"
  - docs/lighthouse-ci.md
  - lighthouserc.cjs
  - scripts/lighthouse/profiles.cjs
  - scripts/lighthouse/auth.cjs
  - scripts/lighthouse/run.mjs
  - scripts/lighthouse/suite.mjs
  - scripts/lighthouse/suite.test.mjs
  - scripts/lighthouse/overview.mjs
  - scripts/lighthouse/overview.test.mjs
  - scripts/lighthouse/summary.mjs
  - scripts/lighthouse/config.test.mjs
  - scripts/lighthouse/summary.test.mjs
  - scripts/lighthouse/browser.integration.mjs
  - src/components/certificates/CertificatePortal.tsx
---

## Decided
All three authenticated roles now audit /portal and /certificates; public still audits / and /login. There are 16 page/device results, each a median of three runs (48 audits). The workflow replaces eight role/device jobs and their separate summaries with verification once, two per-device sequential suites, and an always-run overview job. Browsers remain isolated between roles and each child receives only its own credential pair. The overview puts failures and warnings first, then one complete score table, with Markdown/JSON/CSV exports. Detailed report archives are grouped by device and keep per-role folders.

## Tried and ruled out
Do not average account/device scores together, accept missing reports as healthy, mix deployed commits, or reuse stale profile summaries after a failed collector. Keep low scores as warnings; collection, coverage, deployment, and tooling failures fail the overview. Authentication hooks run again for the second URL and must handle an already-restored session while re-verifying the active database role. Keep certificate readiness tied to the actual loaded academic workspace, not just its heading. Private pages retain noindex and omit SEO. Individual certificate documents and public certificate verification are outside this navigation audit.

## Watch out
Failed-job reruns can retain a successful device artifact from an older run attempt. Download attempt archives separately and choose the newest per device; never merge overlapping files or fall back to an older successful report when the newest one is incomplete. The suite waits for deployment on public collection and rechecks without another 15-minute wait for subsequent roles. Thirty tooling tests, 38 mutation-restriction tests, Chrome/LHCI synthetic two-page integration with all roles, typecheck, lint, and production build passed locally; the changed GitHub workflow has not run live. Whole-worktree trail check reports lexical matches, including unrelated existing edits. Relevant authentication matches describe preserved protections, not reversals; new job counts/certificate coverage deliberately supersede the old layout. Documentation matches on billing, calendar status, service-role access, and historical performance numbers do not alter those systems. Explain these false positives in a future commit or PR description; do not weaken coverage or touch unrelated changes to appease matching.
