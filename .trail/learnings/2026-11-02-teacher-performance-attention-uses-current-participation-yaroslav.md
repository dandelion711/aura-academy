---
title: Teacher performance attention uses current participation
author: Yaroslav
date: 2026-11-02
branch: main
touches:
  - scripts/test-performance-portals.mjs
  - src/components/exams/ExamWorkspace.tsx
  - src/components/portal/CoursePlatform.tsx
  - src/components/portal/StaffPortal.tsx
  - src/components/portal/StudentPortal.tsx
  - src/components/portal/StudentView.tsx
  - src/components/portal/TeacherCohorts.tsx
  - src/context/NotificationProvider.tsx
  - src/lib/course-platform/api.ts
  - src/lib/course-platform/portal-adapter.ts
---

## Decided
Count missing monthly evaluations in the staff overview only for active student accounts with an active enrollment today in that cohort's timezone. Preserve historical report progress for the evaluation editor and report history.
## Tried and ruled out
Report progress alone includes students who were eligible in prior months, and portal class studentIds include every enrollment period, including paused and ended ones.
## Watch out
Use enrollmentStatus with the cohort's local date, and retain an active control student in dashboard browser checks so a zero count cannot pass while reports are still loading.
