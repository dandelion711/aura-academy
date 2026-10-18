---
title: Authenticated Lighthouse CI portal audits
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
Lighthouse CI uses four isolated profiles: public (/ and /login), student, teacher, and admin (each /portal). /courses, /about, and /how-it-works are intentionally excluded. Each profile has mobile/desktop jobs and reports under lighthouse-reports/<profile>/<device>.

## Tried and ruled out
Adding /portal without signing in only measures login after a redirect. The Puppeteer hook uses the real login form and database profile role, waits for loaded widgets, and reloads to verify session restoration. Local fixtures must consume the profile response body and use SPA navigation like the real application.

## Watch out
Preserve browser storage for authentication and clear only HTTP/service worker caches after login setup. Private portal pages intentionally use noindex, so do not assert or summarize SEO for them. Treat a portal report that redirects away as a failed audit. Provision accounts through the server-only Auth admin API; CI needs only the six per-role email/password secrets. Never commit generated credential files or the server key. Student/teacher audit accounts start with empty dashboards unless synthetic course data is assigned. Administrator reports can contain live workspace details.
