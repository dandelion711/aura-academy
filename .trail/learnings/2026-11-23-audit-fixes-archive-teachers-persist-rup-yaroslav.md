---
title: "Audit fixes: archive teachers, persist RUP rate, and split StaffPortal/domain"
author: Yaroslav
date: 2026-11-23
branch: main
touches:
  - bun.lock
  - package-lock.json
  - package.json
  - scripts/test-teacher-student-accounts.mjs
  - src/components/auth/InAppBrowserGuide.tsx
  - src/components/auth/StudentLinkPage.tsx
  - src/components/portal/StaffLearningViews.tsx
  - src/components/portal/StaffOverview.tsx
  - src/components/portal/StaffPeopleDirectory.tsx
  - src/components/portal/StaffPortal.tsx
---

## Decided
- Teachers can no longer be deleted; admins archive them (`status = 'archived'` + Auth ban) via `manage-user` (`action: "archive"`), hiding them from active loads while keeping all historical sessions, cohorts, and earnings intact. Students with course-platform records are blocked from deletion (`user_has_course_records`).
- Removed dead `"invited"` status from `manage-user`, `portal-data`, `portal-api`, and `StaffPeopleDirectory`; staff always create confirmed credentialed accounts directly. `manage-user` validates status before mutating Auth, bans on `paused`/`archived` and unbans on `active`, and rolls back Auth on profile/billing failure.
- Stored USD→RUP exchange rates in `private.exchange_rates` via `get_exchange_rate` / `upsert_exchange_rate`. `admin-analytics` returns the saved value immediately (refreshing only if missing or >24h old), and a daily `pg_cron` job (`aura-rup-rate-daily`) calls `course-maintenance` with `{"action":"rup-rate"}` to refresh from `cbpmr.net`. RUP quotes allow +1 day for UTC+2/+3 while ECB quotes remain strictly <= today.
- Split `domain.ts` (`types.ts`, `time.ts`, `ledger.ts`) and `StaffPortal.tsx` (`StaffPortalPrimitives.tsx`, `StaffOverview.tsx`, `StaffPeopleDirectory.tsx`, `StaffLearningViews.tsx`), replaced `zod`/`gsap`/`@gsap/react` with plain TypeScript validation and Web Animations API, isolated `web-push` per-job errors, indexed `portal_course_assessments`, and switched `course_platform_commit` to set-based upserts.

## Tried and ruled out
- Applying next-day date tolerance to all currencies in `src/lib/analytics/rates.ts` broke the ECB tomorrow-date rejection invariant; scoped next-day tolerance strictly to `RUP`.
- Filtering archived profiles via `.neq("status", "archived")` in `course-platform/index.ts` fails in `scripts/test-teacher-cohorts-edge.mjs` whose mock Supabase builder omits `.neq`; filter archived profiles in JS after loading.
- Reviewed all 20 `trail check` flags on the split `StaffLearningViews.tsx` / `StaffOverview.tsx` and `InAppBrowserGuide.tsx` / `StudentLinkPage.tsx`: all are lexical matches from moving unchanged components and replacing GSAP refs, with zero behavioral regressions (616 unit tests, 25 script tests, 29 SQL test suites pass).

## Watch out
- Deploying `course-platform`, `course-maintenance`, or `admin-analytics` must bundle the split modules (`types.ts`, `time.ts`, `ledger.ts`, and `src/lib/csv.ts`).
- `20261123080000_archived_teacher_status.sql` must remain in its own migration/transaction before any migration referencing `user_status = 'archived'`.
