---
title: Keep portal startup mounted across the entry redirect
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
The root layout owns PortalStartup through PortalStartupBoundary for both / and /portal. The portal reports dashboard commit through usePortalStartupReady. Keep the same loader DOM across the entry redirect so CSS animation timelines continue; preserve account-scoped readiness and hide startup for login or account-retry errors.

## Tried and ruled out
Keeping a loader in each route restarts its animations during / to /portal navigation, even though direct /portal hydration preserves them. The browser regression reproduced disconnected glow nodes on the old implementation. Testing only direct /portal misses this defect.

## Watch out
Run the production build before scripts/test-pwa-startup.mjs. Cover both entry paths for student and teacher, retaining node and CSSAnimation identity through hydration, redirect, lazy dashboard loading, and reveal. Startup background lives on .aura-startup-backdrop, not the transparent overlay. Other working-tree changes may already exist; preserve them.
