# Limited teacher cohort management

Teachers have a **My cohorts** workspace for basic details, cohort timetables, student enrollment, account creation, and student sign-in links. A teacher creating a cohort is automatically assigned as its manager and can finish its initial setup in one save. Teachers can also manage cohorts explicitly assigned to them by an admin. Teaching assignments and management assignments are independent: teaching does not grant management, and management does not grant lesson teaching.

Admins use **Manage cohort managers** in a cohort's teaching-plan panel, or the **Assign cohort managers** action. They can grant or revoke management for active teachers without changing the teaching roster. Teacher creators automatically receive manager access. Admins can subsequently revoke or change that assignment.

Creation reuses five guided steps: **Details → Timetables → Students → Payments → Review**. Teachers can set full tuition, individual student prices, payment lead time, received payments and receipt references, and their teacher compensation rate. The teacher is assigned automatically to new timetables. Teachers can create a student account in setup or while enrolling a student into a managed cohort, then share the email, password and one-time sign-in link together. Admins retain staffing changes.

## Payment boundary

Initial `tuition.set`, `rate.set`, and `receipt.record` operations are permitted only in the same atomic command batch that creates their owning cohort. Once that cohort is saved, every subsequent pricing, payment, refund, reversal, and payroll adjustment is admin-only—even for its creator or an assigned manager. Saving a draft also closes this initial-setup window. An unchanged lost-response retry is idempotent and cannot duplicate receipts.

Adding a new cohort to a batch cannot authorize financial changes in a different existing cohort. Teacher receipt payloads cannot allocate funds to other cohorts, use arbitrary receipt identities, or alter previously recorded payments. Initial financial reviews show only the cohort being created; ordinary teacher loads and later management reviews continue to hide student finances.

## Allowed teacher actions

- Create and activate a cohort, with initial tuition, student prices, received payments, and compensation.
- Edit the name, level, and color of cohorts they created or were assigned to manage by an admin.
- Add a personal timetable or edit the permanent timetables of a managed cohort while preserving teacher assignments, subject identity, room assignment, and earlier lessons. Teachers cannot resume admin-paused timetables or make temporary teaching assignments permanent.
- Search existing active students and add or end dated enrollments in a managed cohort.
- Activate a draft cohort they manage after review.
- Create student accounts, with automatically generated, editable passwords that teachers can share with the student; they cannot change or delete student accounts.
- Create sign-in links for active students they created or who are enrolled in a cohort they manage. Teachers may revoke only links they issued.
- Record attendance and change individual lessons only when assigned to those lessons, including teaching-only cohorts they cannot manage.

Admins retain manager assignment, staffing, student account editing and deletion, subject catalog changes, cohort dates/timezone and later course-language changes, all subsequent financial adjustments, archiving, and deletion. Routine timetable and enrollment changes still use the existing billing rules.

## Backend enforcement

`Course.createdBy` is assigned by the authenticated command engine. When an authenticated teacher creates a cohort, the engine automatically sets `Course.managerIds` to that teacher. Later assignment changes use the admin-only `course.managers` command. PostgreSQL requires a new teacher-created cohort to have exactly its creator as manager, rejects arbitrary assignments, and protects existing manager lists from teacher changes. Teaching membership is projected separately into `class_teachers` and never supplies management permission.

The shared domain enforces the teacher allowlist and fields for every command, tracking which cohorts were created earlier in that batch. The Edge Function authenticates the authoritative active profile, validates referenced account roles, filters snapshots and reviews, and requires warning acknowledgement. PostgreSQL independently checks the active actor, audit ownership, management grants, command fields, fresh creation, immutable creator provenance, manager-assignment privilege, and optimistic revision. The account Edge Function grants teachers only student creation and records account provenance in a private table. Login-link issuance checks that provenance or an active enrollment in a managed cohort. Privileged account/link and snapshot/commit RPCs remain unavailable to browser roles.

## Deployment and verification

The hosted Aura University backend has these migrations applied:

- `20261012035404_teacher_cohort_management.sql`
- `20261012043434_separate_cohort_management_and_initial_payments.sql`
- `20261012091401_teacher_student_accounts_and_manager_only_cohorts.sql`
- `20261012094424_automatically_assign_teacher_cohort_creator.sql`

`course-platform` Edge Function version **19** and `manage-user` version **4** are deployed. The existing `student-login-link` Edge Function uses the updated database permission rules. The frontend implementation is in this workspace; this task did not publish a frontend release.

Hosted verification ran 28 command/grant permission checks in a rolled-back transaction. They cover initial payments, denied later financial writes, automatic creator management, teaching-only denial, admin-assigned manager access and revocation, assigned lesson actions, and privileged RPC grants. A separate rolled-back check verified teacher-created and managed-student links, unrelated and paused teacher denial, revocation, and account-provenance RPC isolation. No scratch users, links, or cohorts remained.

Local checks passed the full 396-test suite, 20 focused domain/Edge-handler tests, 35 focused PostgreSQL assertions, 34 login-link SQL assertions, the complete SQL suite, the teacher browser flow, TypeScript, Deno, targeted lint, and the production build. Browser tests intercept all Supabase requests and cover student creation and link sharing, initial payments, lost-response retry, automatic creator access, explicit manager access, teaching-only exclusion, management actions, mobile layout, and Russian navigation/creation labels.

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

## Backdated teacher creation — 17 October 2026

Teachers can create cohorts whose beginning date is in the past. Guided setup
includes historical lessons, enrollment, tuition, and the creator's compensation
in the existing review. Closed financial periods remain protected. The historical
flag is permitted only for `plan.set`, `enrollment.set`, `tuition.set`, and `rate.set`
in the same atomic batch that creates the cohort; later historical configuration
changes remain restricted.

The hosted database migration `teacher_backdated_cohort_setup` is applied (local
source: `20261017135438_teacher_backdated_cohort_setup.sql`). `course-platform`
version **23** is active with JWT verification enabled. The release used the
previously deployed version 22 sources with only the teacher historical-setup
allowlist change, leaving unrelated local learning-feature changes out of this
backend release. Downloaded version 23 sources matched the uploaded files.

Validation passed 26 teacher domain/Edge/account tests, 48 isolated PostgreSQL
assertions using a backdated creation fixture, 22 guided-setup tests, TypeScript,
and Deno checking of the exact deployed source. That source also passed backdated
lesson/charge generation, retry, and later-edit denial checks. Twelve read-only
hosted permission checks covered all four historical configuration operations,
creation-only scope, and rejection of a false historical flag. No test cohorts or
accounts were created on the hosted database.

The matching local frontend removes the beginning-date minimum and reuses the
existing historical-review guidance for teachers. A frontend release was not
published in this backend deployment.
