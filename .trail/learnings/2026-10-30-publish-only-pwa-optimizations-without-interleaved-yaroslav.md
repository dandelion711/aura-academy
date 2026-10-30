---
title: Publish only PWA optimizations without interleaved exam commits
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
For optimization-only publication, start from origin/main 1343191 in an isolated worktree and apply the PWA and deferred-workflow changes. The original local history interleaves local-exam commit 2f70de3 before the optimizations and backend-exam commit 0e95e9f afterward; pushing the original main would publish both. Remove only the StudentExamOverview import/JSX inherited from the excluded local-exam feature, and omit its exam-store type-only patch because the file does not exist on the remote baseline. Keep the English PWA fixture explicit.
## Tried and ruled out
Do not push the original main or a prefix ending at the optimization documentation commit: both contain the earlier local-exam ancestor. Preserve that original checkout and its commits. Historical optimization measurements intentionally compare against 2f70de3; they are provenance, not a benchmark of the optimization-only release based on 1343191.
## Watch out
The optimization-only branch has new commit identities. Future integration of the original main must reconcile this branch rather than force-pushing over it. Verify typecheck, production build, PWA worker/browser checks and navigation on the isolated release. No exam source, package changes or Supabase files belong in this release diff.
