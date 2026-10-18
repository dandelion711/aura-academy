---
title: Isolate expected Lighthouse failures from Actions summaries
author: Yaroslav
date: 2026-10-18
branch: main
touches:
  - scripts/lighthouse/config.test.mjs
---

## Decided
The missing-credentials runner test now redirects GITHUB_STEP_SUMMARY to a test-owned temporary file. It verifies both that expected diagnostics are generated there and that a simulated inherited workflow summary remains unchanged.

## Tried and ruled out
Credential rotation and changes to the workflow secret mapping were unnecessary. All six secrets existed before the affected run; all eight jobs in the latest run succeeded, including three real student desktop portal audits. Reproducing the configuration tests with a synthetic Actions summary confirmed that the deliberately failing test had appended its report to the parent summary.

## Watch out
Subprocess integration tests inherit Actions command-file environment variables even when their cwd and generated reports are isolated. Expected failure output must use test-owned files. Existing completed runs retain their old summary; the patch takes effect when future runs use the updated test.
