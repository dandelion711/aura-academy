---
title: Prevent Lighthouse CI push collisions and auth readiness races
author: Yaroslav
date: 2026-12-02
branch: main
id: l-11c63b19
scope: repo
status: active
src: agent
touches:
  - ".github/workflows/lighthouse.yml"
  - docs/lighthouse-ci.md
  - scripts/lighthouse/auth.cjs
  - scripts/lighthouse/browser.integration.mjs
  - scripts/lighthouse/suite.mjs
  - scripts/lighthouse/suite.test.mjs
---

## Decided
- Restrict automatic Lighthouse CI push triggers to `main` and add `concurrency` (`group: lighthouse-ci-production`, `cancel-in-progress: true`) in `.github/workflows/lighthouse.yml` so rapid pushes cancel superseded runs instead of failing with "Production changed during the audit" and racing over the same 3 Supabase audit accounts.
- Harden `scripts/lighthouse/auth.cjs` by replacing 30-second `networkidle0` waits with 60-second `domcontentloaded` waits (relying on `waitForWorkspace` for DOM readiness), giving already-restored sessions a brief settle window before interacting with `#email`, tolerating a single transient HTTP 401 on `GET /rest/v1/profiles` while `AuthProvider` retries (`PGRST303`), and reporting sanitized `(stage: ErrorName)` diagnostics without leaking credentials.
- Retry a failed profile once in `scripts/lighthouse/suite.mjs` only when `summary.json` confirms the deployment matched and stayed unchanged (`shouldRetryProfile`), never retrying deployment failures, missing credentials, or mid-run release changes.

## Tried and ruled out
- Keeping `waitUntil: "networkidle0"` with Puppeteer's default 30-second timeout caused sporadic timeouts on `/login` and `/portal` reloads when background fetches or slow Supabase responses stayed open.
- Relying on a single `page.waitForResponse` for `/rest/v1/profiles` failed whenever Supabase returned a temporary 401 `PGRST303` that the app itself automatically retried and recovered from.
- Blindly retrying all failed profiles in `suite.mjs` was ruled out because deployment mismatches and missing credentials cannot succeed on retry.

## In the code
- `.github/workflows/lighthouse.yml`
- `scripts/lighthouse/auth.cjs`
- `scripts/lighthouse/suite.mjs`
- `scripts/lighthouse/suite.test.mjs`
- `scripts/lighthouse/browser.integration.mjs`
- `docs/lighthouse-ci.md`
