# Limited teacher cohort management

Teachers have a **My cohorts** workspace for basic details, cohort timetables, and student enrollment. Access comes from creating a cohort or an **explicit admin assignment as a cohort manager**. Teaching assignments, timetable membership, lesson assignments, and management assignments are independent: teaching does not grant management, and management does not grant lesson teaching.

Admins use **Manage cohort managers** in a cohort's teaching-plan panel, or the **Assign cohort managers** action. They can grant or revoke management for active teachers without changing the teaching roster. The creator keeps their original management access.

Creation reuses five guided steps: **Details → Timetables → Students → Payments → Review**. Teachers can set full tuition, individual student prices, payment lead time, received payments and receipt references, and their teacher compensation rate. The teacher is assigned automatically to new timetables. Student account creation and staffing remain admin-only.

## Payment boundary

Initial `tuition.set`, `rate.set`, and `receipt.record` operations are permitted only in the same atomic command batch that creates their owning cohort. Once that cohort is saved, every subsequent pricing, payment, refund, reversal, and payroll adjustment is admin-only—even for its creator or an assigned manager. Saving a draft also closes this initial-setup window. An unchanged lost-response retry is idempotent and cannot duplicate receipts.

Adding a new cohort to a batch cannot authorize financial changes in a different existing cohort. Teacher receipt payloads cannot allocate funds to other cohorts, use arbitrary receipt identities, or alter previously recorded payments. Initial financial reviews show only the cohort being created; ordinary teacher loads and later management reviews continue to hide student finances.

## Allowed teacher actions

- Create and activate a cohort, with initial tuition, student prices, received payments, and compensation.
- Edit the name, level, and color of a created or explicitly managed cohort.
- Add a personal timetable or edit the permanent timetables of a managed cohort while preserving teacher assignments, subject identity, room assignment, and earlier lessons. Teachers cannot resume admin-paused timetables or make temporary teaching assignments permanent.
- Search existing active students and add or end dated enrollments in a managed cohort.
- Activate their own draft after review.
- Record attendance and change individual lessons only when assigned to those lessons, including teaching-only cohorts they cannot manage.

Admins retain manager assignment, staffing, student account creation, subject catalog changes, cohort dates/timezone and later course-language changes, all subsequent financial adjustments, archiving, and deletion. Routine timetable and enrollment changes still use the existing billing rules.

## Backend enforcement

`Course.createdBy` is assigned by the authenticated command engine. `Course.managerIds` is written only through the admin-only `course.managers` command. Teaching membership is projected separately into `class_teachers` and never supplies management permission.

The shared domain enforces the teacher allowlist and fields for every command, tracking which cohorts were created earlier in that batch. The Edge Function authenticates the authoritative active profile, validates referenced account roles, filters snapshots and reviews, and requires warning acknowledgement. PostgreSQL independently checks the active actor, audit ownership, management grants, command fields, fresh creation, immutable creator provenance, manager-assignment privilege, and optimistic revision. Privileged snapshot/commit RPCs remain unavailable to browser roles.

## Deployment and verification

The hosted Aura University backend has both migrations applied:

- `20261012035404_teacher_cohort_management.sql`
- `20261012043434_separate_cohort_management_and_initial_payments.sql`

`course-platform` Edge Function version **17** is deployed with the updated domain, management guard, and scoped initial-payment review. The frontend implementation is in this workspace; this task did not publish a frontend release.

Hosted verification ran 25 command/grant permission checks in a rolled-back transaction. They cover all allowed teacher command types, initial standard/discounted tuition, initial compensation and receipts, denied later financial writes, teaching-only and management-only access, denied self-assignment, assigned lesson actions, and privileged RPC grants. Production remained at revision 259 with seven cohorts; no scratch records remained. Two additional hosted checks confirmed that the legacy cohort-price and teacher-payroll RPCs also reject teacher adjustments.

Local checks passed the full 396-test suite, 17 focused domain/Edge-handler tests, 31 focused PostgreSQL assertions, the complete SQL suite, the teacher and existing admin browser flows, TypeScript, Deno, targeted lint, and the production build. Browser tests intercept all Supabase requests and cover initial payments, lost-response retry, explicit manager access, teaching-only exclusion, management actions, mobile layout, and Russian navigation/creation labels.

Commands:

- `npm test`
- `npm run test:teacher-cohorts`
- `node scripts/test-database.mjs`
- `npx tsc --noEmit`
- `deno check --no-config supabase/functions/course-platform/index.ts`
- `npm run test:teacher-cohorts:browser`
- `npm run test:cohort-setup:browser`
- `npm run build`

Set `AURA_PLAYWRIGHT_PATH` if Playwright is installed outside the repository and start Vite before browser checks. The reusable hosted verification is `scripts/verify-teacher-cohort-permissions.sql` and always ends with `ROLLBACK`.
