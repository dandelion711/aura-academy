# Cohort performance implementation

Implemented on 2026-10-01. The database migration was applied to Aura University
(`vwazzlonsewdakxmqirg`) at 06:45:56 UTC as version `20261001064556`. The frontend
has not been deployed.
The [original audit](performance-multicohort-audit.md) describes the previous behavior.

## Calculation and display

Performance is calculated separately for each cohort. Attendance and homework count all
noncancelled scheduled lessons, including future and unmarked lessons, as completed by
default for percentages. Past late/absent attendance marks retain their existing one/two
lesson penalties; past incomplete/poor homework marks reduce the homework percentage.
Lessons without assigned homework or a homework record count as completed for percentages.
Saved markings, calendar states, and attendance/homework mix charts remain unchanged.
Classwork is the rounded arithmetic mean of all subject markings in the latest published
revision of each monthly report for that cohort, across its available history. Draft scores
and superseded revisions do not count.

The overall score is the rounded mean of attendance, homework, and classwork, with equal
weight for each component. Existing attendance penalties remain unchanged. Missing components
display a dash and leave the overall score unset; an actual zero remains zero.

The student workplace uses the existing portal cards and class selector conventions. Classes
have distinct names and Current, Paused, Upcoming, Completed, or Archived labels. The overview
shows separate cohort scores. The selected cohort persists in the URL and scopes reports,
exams, and certificates. Historical certificates without a class remain visible separately.
Report history defaults to the latest revisions, with an option to show previous versions.

Certificate widgets open `/certificates`, including the empty state and certificates without
a class. Exam results read the same `course_assessments` records as the certificate portal,
showing recorded midterm/final scores and available exam documents for the selected cohort.
Missing scores are omitted; recorded zero scores remain visible.

Verified screenshots: [student desktop](performance-audit/implemented-student-desktop.png),
[student mobile](performance-audit/implemented-student-mobile.png), and
[teacher evaluation](performance-audit/implemented-teacher-desktop.png).

Teachers and administrators use the same server-provided cohort checklist for evaluation
rosters, subject choices, and completion counts. Former students remain available when they
had eligible lessons in the requested month. Empty or invalid month selections have explicit
states. English and Russian copy are included.

## Reports and eligibility

Reports are identified by student, cohort, and completed month. Each cohort publishes and
revises independently, and its notification opens that cohort's report. Actual noncancelled
lessons determine required subjects. Managed courses use authoritative enrollment periods,
including re-enrollment gaps and pauses, and actual session dates. Legacy courses use their
lesson timestamps, cohort timezone, and enrollment/pause records. Imported historical lessons
are not excluded because their database records were created later.

Admin reconciliation cannot move subjects across cohorts. Clearing a previously published
checklist creates an explicit withdrawal revision: previous history remains accessible but
the withdrawn score no longer contributes to performance. Repeating the same withdrawal
does not create another revision. Empty drafts do not publish.

The certificate issuance workflow's separately reviewed performance assessment remains
independent of this dashboard score.

## Migration and release

Apply `supabase/migrations/20261001064556_cohort_performance_reports.sql` before releasing
the matching frontend. It adds cohort identity to reports and the authenticated,
security-invoker `cohort_report_versions` view. Existing report RLS controls still apply.
The frontend requires that view; releasing the frontend alone is insufficient.

The migration preserves original combined report IDs, snapshots, timestamps, and notification
links as immutable legacy records. It copies each cohort's portions into independent report
histories without duplicate notifications. If a cohort disappeared from a later historical
revision, the copied empty revision preserves that withdrawal instead of reviving an older
score. Draft and submitted subject records are preserved.

## Verification

- `npm test`: 205 passing unit tests, including cohort isolation, missing/zero scores,
  latest revisions, withdrawals, status ordering, pagination, and translation catalogs.
- `npm run test:db`: 433 SQL assertions across the full database suite, including 24
  dedicated cohort-performance assertions for publication, eligibility, reconciliation,
  revision history, and access control.
- `npm run test:performance:upgrade`: 13 migration assertions using pre-existing combined
  reports, including unchanged original snapshots/notices and historical withdrawals.
- `npm run test:course:db`: 32 integration assertions. Its cancellation fixture now selects
  a scheduled lesson rather than one the fixture had already marked delivered.
- TypeScript checking, targeted ESLint, and production client/SSR build.
- `npm run test:performance:browser`: synthetic student and teacher accounts covering
  different scores in two cohorts, archived history, revisions, deep links, reload/back,
  mobile overflow, certificate scope, withdrawals, cohort-specific saves, and month states.

Run Vite on port 8081 for the browser test and set `AURA_PLAYWRIGHT_PATH` if Playwright is
provided by an external runtime. Browser requests are intercepted fixtures; database tests
run PostgreSQL locally through PGlite with Auth/pgTAP shims. Hosted authentication,
Realtime transport, and concurrent database sessions have not been exercised against
production. Migration verification confirmed one preserved legacy report and one new cohort
report/version, unchanged hashes of the original report version and report notification,
RLS enabled on both report tables, an authenticated-only security-invoker view, and no
direct client write or private helper access. The security advisor returned no findings
for the new cohort report view or helper; existing project advisories remain outside this change.
The local migration filename matches the applied migration version to prevent duplicate application.

## Legacy exam cleanup

Applied `20261001070031_remove_legacy_exam_results.sql` to Aura University on
2026-10-01 at 07:00:31 UTC. The unused `exam_results` table contained no rows and
was removed with RESTRICT. The migration locks the table and refuses removal if
legacy data is present. Historical migrations remain unchanged.

Verified live: the table is absent, assessment/certificate/evidence hashes are
unchanged, and both certificate issuance/evidence triggers remain present. The
full local database suite passed 452 SQL assertions, including certificate
issuance and the updated assertion that the legacy table is absent.
