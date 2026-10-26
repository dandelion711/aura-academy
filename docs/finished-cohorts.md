# Finished cohorts

A cohort can be `draft`, `active`, `finished`, or `archived`. Finished means teaching has ended while administrative wrap-up continues. It is an explicit staff decision; reaching an end date does not automatically change the saved state.

`src/lib/cohort-status.ts` defines the shared lifecycle and inactive predicate used by the engine, portal directories and certificate types. Finished and archived cohorts are hidden by the default-off **Show inactive cohorts** switch in the admin cohort manager, Classes cards, and teacher cohort directory. The admin status filter also supports Finished.

Admins can choose **Mark as finished**, use the existing reviewed status form, and later **Reopen cohort** or archive it. A draft must be published before it can be finished. Lifecycle changes remain admin-only, apart from teachers' existing permission to publish their drafts.

Finishing permanently removes unused scheduled and cancelled lessons, their empty homework slots, lesson-teacher links, calendar versions and linked tuition/payroll forecasts. Prepayments remain as wallet funds when their unused lesson charges are removed. Completed teaching, recorded attendance/homework, invoices, manual financial adjustments, payouts and closed-period charges remain. Lessons needed to explain those records are kept even if their saved status is scheduled or cancelled. Protected upcoming or ongoing lessons must be resolved before finishing.

The review lists lesson removals and financial changes before applying. The server reads authoritative learning evidence and includes removals in the review token. A revision-locked database cleanup locks lesson/attendance/homework rows and rechecks learning and financial evidence before deleting anything. The existing immutable-history guard remains in force for all other edits. A new marking or financial agreement after review stops the save atomically.

Finished cohorts stop recurring lesson generation and monthly forecasts. Uncommitted future monthly forecasts are deleted; current and committed agreements remain. Reopening restores normal generation for future dates; it does not restore deleted past lessons. New enrollment and timetable changes require reopening. Student memberships, teaching rules, rates, subjects, reports, certificates, receipts and audit history remain for administrative wrap-up and historical context. No existing finished cohort is cleaned by deploying this change; apply Finished again to review cleanup for an already finished cohort.

Students' current overview, homework summary and active attendance summaries exclude finished cohorts. Performance history identifies explicitly finished cohorts as **Finished**, including cohorts without end dates. Existing date/enrollment-based **Completed** labels remain available for cohorts whose saved status is still active. Full learning and billing history remains accessible.

Teachers can collect final payments for cohorts they manage or previously taught, even after dated assignments/enrollments end. The finished roster includes former enrollments for this purpose. Adding students, ending enrollments and editing timetables are hidden from teachers for finished cohorts. Archiving continues to disable teacher payment collection.

## Initial feature validation

- 545 unit tests passed, including six lifecycle tests and dedicated student overview/performance cases.
- All 28 isolated database suites passed (866 assertions), plus 23 finished-cohort integration assertions and 48 teacher permission/commit assertions.
- Admin browser checks passed for hidden/default directory behavior, Finished filtering, finish/reopen form defaults, and the wrap-up banner. Teacher checks passed for hidden/default behavior, access to the expired student roster and final-payment control, and suppression of enrollment actions. Existing desktop/mobile portal flows also passed.
- TypeScript, both backend function Deno checks and the production build passed. Targeted lint passed with the pre-existing `Command.data` explicit-any rule excluded for `domain.ts`; the default rule still flags that existing declaration.
- Browser tests intercept backend requests; they do not claim that every production screen or real-device interaction was exercised.

## Release

Apply `20261026112200_finished_cohort_state.sql` and then `20261026112355_finished_cohort_guards.sql` as separate migrations. Publish both `course-platform` and `course-maintenance` with the shared lifecycle module. Keep their existing authentication settings. No existing cohort is automatically marked finished by this release.

## Initial deployment on 26 October 2026

The initial release to the shared Aura University backend (`vwazzlonsewdakxmqirg`) used `course-platform` version **30** and `course-maintenance` version **17**. All 12 and 9 deployed source files respectively were retrieved and matched byte for byte against the release from commit `89683b8`. Existing authentication settings were preserved.

Hosted migration history records `20261026131333_finished_cohort_state` and `20261026131340_finished_cohort_guards`. These correspond to the two local migration files above; apply them individually rather than using a broad migration push against the existing differing history.

Live read-only checks confirmed `{draft,active,finished,archived}`, all three lifecycle triggers, final teacher-receipt support, the finished timetable restriction, and the legacy extension guard. Guard functions are not directly executable by anonymous or signed-in clients. No finished cohort has an inconsistent active flag. Both unauthenticated endpoint probes returned HTTP 401. Security-advisor findings were unchanged from the pre-deployment baseline.

No existing cohort, student account, payment or teaching record was changed for the live verification. The frontend changes are committed for publication through the normal Git release flow; no live frontend interaction was claimed by these backend checks.

## Cleanup validation (27 October 2026)

- All 549 unit tests passed, plus 9 isolated tests of the real Edge handler. Cleanup tests cover prepaid credit, cancelled predecessors, marked learning, explicit invoices/adjustments, payouts, closed periods, review isolation and retry safety.
- All 28 database suites passed (866 assertions). The finished-cohort integration adds 37 assertions for actual deletion from source and relational tables, preservation of homework and receipts, stale-review rejection, monthly forecast cleanup, legacy cohorts and access restrictions. The separate teacher integration passed all 48 assertions.
- The admin browser flow passed, including the permanent-removal warning and 40-lesson deletion list on desktop and mobile. These requests are intercepted; live production user interactions are not claimed.
- TypeScript, both backend Deno checks, targeted lint (with the existing domain explicit-any exception) and the production build passed.

Deploy `20261026134902_finished_cohort_cleanup.sql`, followed by both backend services with `finished-cleanup.ts`. The new lookup is executable only by the service role; private cleanup functions have no direct client execute permission. The legacy cleanup trigger is privileged only to clean the cohort whose status changed and checks active admin access for direct client updates. Existing records are not bulk-deleted by the migration.

### Cleanup deployment

Deployed to the shared Aura University backend on **27 October 2026**. Hosted migration `20261026161726_finished_cohort_cleanup` corresponds to local `20261026134902_finished_cohort_cleanup.sql`. `course-platform` version **32** (13 files) and `course-maintenance` version **18** (10 files) are ACTIVE; all deployed files match commit `2ffb36c` byte for byte, with existing authentication settings preserved.

Live read-only checks verified the commit cleanup hook, legacy trigger, working empty protection lookup and denied direct client execution of cleanup/lookup functions. Both unauthenticated service probes returned HTTP 401. Security-advisor findings were unchanged. No existing finished cohorts were bulk-cleaned by the deployment; future admin finish actions, including reapplying Finished, perform the reviewed cleanup. Frontend review behavior was verified with intercepted desktop/mobile browser tests; live frontend interactions were not exercised.
