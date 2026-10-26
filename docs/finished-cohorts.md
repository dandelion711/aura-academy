# Finished cohorts

A cohort can be `draft`, `active`, `finished`, or `archived`. Finished means teaching has ended while administrative wrap-up continues. It is an explicit staff decision; reaching an end date does not automatically change the saved state.

`src/lib/cohort-status.ts` defines the shared lifecycle and inactive predicate used by the engine, portal directories and certificate types. Finished and archived cohorts are hidden by the default-off **Show inactive cohorts** switch in the admin cohort manager, Classes cards, and teacher cohort directory. The admin status filter also supports Finished.

Admins can choose **Mark as finished**, use the existing reviewed status form, and later **Reopen cohort** or archive it. A draft must be published before it can be finished. Lifecycle changes remain admin-only, apart from teachers' existing permission to publish their drafts.

Finishing requires every non-cancelled lesson to have ended. Staff must resolve upcoming or ongoing lessons first; finishing does not silently cancel teaching, forgive debt, or refund receipts. The engine and relational database enforce this. The database checks the final transaction projection so a reviewed batch can resolve its lessons before finishing.

Finished cohorts stop recurring lesson generation and new monthly subscription forecasts. Uncommitted future monthly forecasts are released; current and committed charges remain. Reopening restores the normal generation and billing rules. New enrollment and timetable changes require reopening; past attendance, homework, reports, certificates, receipts, balances and payroll history remain available.

Students' current overview, homework summary and active attendance summaries exclude finished cohorts. Performance history identifies explicitly finished cohorts as **Finished**, including cohorts without end dates. Existing date/enrollment-based **Completed** labels remain available for cohorts whose saved status is still active. Full learning and billing history remains accessible.

Teachers can collect final payments for cohorts they manage or previously taught, even after dated assignments/enrollments end. The finished roster includes former enrollments for this purpose. Adding students, ending enrollments and editing timetables are hidden from teachers for finished cohorts. Archiving continues to disable teacher payment collection.

## Validation

- 545 unit tests passed, including six lifecycle tests and dedicated student overview/performance cases.
- All 28 isolated database suites passed (866 assertions), plus 23 finished-cohort integration assertions and 48 teacher permission/commit assertions.
- Admin browser checks passed for hidden/default directory behavior, Finished filtering, finish/reopen form defaults, and the wrap-up banner. Teacher checks passed for hidden/default behavior, access to the expired student roster and final-payment control, and suppression of enrollment actions. Existing desktop/mobile portal flows also passed.
- TypeScript, both backend function Deno checks and the production build passed. Targeted lint passed with the pre-existing `Command.data` explicit-any rule excluded for `domain.ts`; the default rule still flags that existing declaration.
- Browser tests intercept backend requests; they do not claim that every production screen or real-device interaction was exercised.

## Release

Apply `20261026112200_finished_cohort_state.sql` and then `20261026112355_finished_cohort_guards.sql` as separate migrations. Publish both `course-platform` and `course-maintenance` with the shared lifecycle module. Keep their existing authentication settings. No existing cohort is automatically marked finished by this release.

## Deployed on 26 October 2026

The shared Aura University backend (`vwazzlonsewdakxmqirg`) now runs `course-platform` version **30** and `course-maintenance` version **17**. All 12 and 9 deployed source files respectively were retrieved and matched byte for byte against the release from commit `89683b8`. Existing authentication settings were preserved.

Hosted migration history records `20261026131333_finished_cohort_state` and `20261026131340_finished_cohort_guards`. These correspond to the two local migration files above; apply them individually rather than using a broad migration push against the existing differing history.

Live read-only checks confirmed `{draft,active,finished,archived}`, all three lifecycle triggers, final teacher-receipt support, the finished timetable restriction, and the legacy extension guard. Guard functions are not directly executable by anonymous or signed-in clients. No finished cohort has an inconsistent active flag. Both unauthenticated endpoint probes returned HTTP 401. Security-advisor findings were unchanged from the pre-deployment baseline.

No existing cohort, student account, payment or teaching record was changed for the live verification. The frontend changes are committed for publication through the normal Git release flow; no live frontend interaction was claimed by these backend checks.
