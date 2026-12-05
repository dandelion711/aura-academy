---
title: Publish only PWA optimizations from an isolated worktree
author: Yaroslav
date: 2026-10-30
branch: codex/pwa-only-push
touches:
  - scripts/test-pwa-browser.mjs
  - scripts/test-widget-navigation-browser.mjs
  - src/components/portal/CoursePortalFinance.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/ui/portal-glass.tsx
  - docs/performance-audit/pwa-optimization-2026-10-30.json
  - docs/performance-audit/pwa-optimization-2026-10-30.md
  - scripts/test-student-workflow-loading.mjs
  - src/components/portal/StudentPortalShared.tsx
  - src/components/portal/StudentWorkflow.tsx
---

## Decided
For optimization-only publication, start from origin/main 1343191 in an isolated worktree and apply the PWA and deferred-workflow changes. Start from a clean remote baseline so unrelated local commits are not published. Keep the English PWA fixture explicit.
## Tried and ruled out
Do not push the original main or a prefix ending at the optimization documentation commit: both contain earlier unrelated local commits. Preserve that original checkout and its commits. Historical optimization measurements intentionally compare against 2f70de3; they are provenance, not a benchmark of the optimization-only release based on 1343191.
## Watch out
The optimization-only branch has new commit identities. Future integration of the original main must reconcile this branch rather than force-pushing over it. Verify typecheck, production build, PWA worker/browser checks and navigation on the isolated release. No unrelated feature source, package changes or Supabase files belong in this release diff.
