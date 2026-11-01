---
title: Glisse 0.5 upgrades controls while worker optics stay on 0.4.3
author: Yaroslav
date: 2026-11-01
branch: main
touches:
  - package.json
  - package-lock.json
  - bun.lock
  - src/components/ui/glass-panel.tsx
  - scripts/test-glass-map-pixels.mjs
  - scripts/test-mobile-portal-startup.mjs
  - scripts/fixtures/glisse-0.4.3-optics.txt
  - docs/glisse-update-2026-11-01.md
---

## Decided
At the user's request, update the exact Glisse pin and both lockfiles to npm latest 0.5.0 (published Oct 30). This supersedes the earlier 0.4.3 dependency pin, while preserving Aura's existing off-main-thread 0.4.3 panel optics, cache and lazy scheduling. Actual Glisse controls and Glass fallback use 0.5.0. The new upstream lens/rim algorithm is not ported to the worker. Both published bundles retain the Menu shape-spring implementation. See docs/glisse-update-2026-11-01.md for upstream log links and verification scope.

## Tried and ruled out
Extracting private maps/lens functions from installed Glisse no longer works in 0.5.0: its glass renderer changed, so the old slice reaches unrelated code. Freeze the original unmodified 0.4.3 optics as a test-only MIT-licensed reference rather than claiming the worker matches 0.5.0. Do not remove the optimized worker to update the dependency. Context7 does not index Glisse; use official npm metadata and upstream commit history. GitHub has no published releases.

## Watch out
Production Node build, 54 raw pixel cases, Chromium nine-control/menu matrices and mobile worker-error/no-worker startup checks pass. WebKit menu matrices pass, but the long-menu script uses Chromium-only CDP and the broader nine-control suite timed out at billing; a separate settled-startup billing probe passes. Full typecheck has the same four existing exam errors with 0.4.3 and 0.5.0. A symlink to a package outside node_modules gives extra false React type-resolution errors; baseline checks must copy the package into node_modules. trail check flags the version bump against old pin learnings; the explicit user-requested update supersedes that pin and retains the learned worker behavior. Branch-wide unrelated live-exam documentation matches are outside this update.
