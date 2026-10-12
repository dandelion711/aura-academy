# Teacher lesson changes

The attendance and class schedule flows now offer **Edit lesson date** and **Cancel lesson**. Editing moves the same lesson in the cohort timezone. Cancellation keeps its history and attendance without creating a replacement or extending the cohort. Both actions require a reason and a review before saving.

Teachers can change only their assigned lessons. Date changes reject invalid times, dates outside the cohort, and overlapping cohort, teacher, or room bookings. The course engine preserves its closed-period checks. Permanent cancellations also remain cancelled when a lesson-count or hours-target timetable regenerates. Existing billing and teacher-pay rules recalculate eligibility while retaining payment receipts.

The shared form uses the portal's navy accent, sky selection surface, rounded cards, and existing controls. Choices and fields stack on narrow screens. The new copy is available in English and Russian.

## Release

The hosted project has `supabase/migrations/20261011180427_teacher_lesson_changes.sql` applied and `course-platform` Edge Function version 16 deployed with the updated shared course domain. The migration extends the assigned-teacher command allowlist and adds reviewed, idempotent RPCs for legacy cohorts. The frontend release includes the matching lesson-change controls.

Production authorization checks confirmed that an assigned teacher passes the reschedule permission check and an unassigned teacher is rejected. The checks ran in a rolled-back transaction and did not move any production lessons. Local verification passed 165 course-domain tests, 25 legacy lesson-change SQL assertions, and 53 course/database integration assertions.

## Verification

- `npm test`
- `npx tsc --noEmit`
- `node scripts/test-database.mjs supabase/tests/teacher_lesson_changes_test.sql`
- `node --experimental-strip-types scripts/test-course-platform-database.mjs`
- `node --experimental-strip-types scripts/test-learning-portals.mjs --lesson-cancellation` (also with `--open-ended`; requires a running Vite server and Playwright)
- `npm run build`

Browser integration uses synthetic accounts and intercepted backend requests. Database tests run in isolated PostgreSQL via PGlite.
