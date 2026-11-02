---
title: Release cohort history scopes without publishing interleaved exam UI
author: Yaroslav
date: 2026-11-02
branch: codex/cohort-history-release
touches:
  - docs/portal-history-loading-2026-11-02.md
  - scripts/test-portal-history-browser.mjs
  - scripts/test-portal-history-database.mjs
  - scripts/test-teacher-cohorts-edge.mjs
  - src/components/portal/CoursePlatform.tsx
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/StudentView.tsx
  - src/components/portal/TeacherCohorts.tsx
  - src/context/NotificationProvider.tsx
---

## Decided
Integrate the owner's on-demand cohort-history read policy onto origin/main for production. The development checkout includes unpublished exam UI and newer material changes; do not publish that full checkout wholesale. Resolve the history commit onto production, retain its deliberate absence of exam navigation/components, and include the small pending-read helper required by the new scoped API cache keys. Keep the full development implementation in its own existing commit.

## Tried and ruled out
A successful build in the development checkout is not proof the production feature scope is right. Preserve production's dependency lockfiles and install separately in the release worktree. The history migration's optional exam list wrapper is installed only when the existing live_exam_api backend is present, so a fresh production database does not require the unpublished exam module. Existing live database already has that API and the wrapper.

## Watch out
Production release passes full TypeScript checking and 362 course/certificate/preview/in-flight/real-handler tests. Scoped SQL tests and intercepted student desktop/mobile plus teacher/admin history checks verify startup omission and on-demand access. Original development checkout's two exam TypeScript errors remain outside this production release. Publishing uses the existing Cloudflare project and production branch; verify live build-info.json against the release commit, not just HTTP 200. No canonical school, billing or recovery records are deleted by this read policy. Trail check lexical matches describe the intentional current/history projection; role checks, evaluation gates and full-wallet calculations remain authoritative.
