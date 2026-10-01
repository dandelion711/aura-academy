# Performance workflow: multiple-cohort audit

Historical baseline, audited 30 September 2026 at commit `2faba02`. The fixes are documented in [the implementation notes](cohort-performance-implementation.md); the audit reproductions in this directory describe the pre-fix version.

Audited 30 September 2026. Verdict: partial support. Evaluation storage and staff entry distinguish cohorts, but the student performance summary and monthly publication workflow do not provide independent cohort performance.

## Scope and evidence

Reviewed the current student and staff portals, course-platform adapter/projection, evaluation submission, monthly reports, notifications, report access policies, and certificate assessments. Read-only inspection of the connected Aura University database confirmed the report keys, publication logic, eligibility calculation, and projection behavior described below. Production had three non-draft cohorts, zero students with multiple cohort enrollments, and one evaluation/report/version. Existing production data therefore does not validate multiple-cohort behavior.

Executed the existing notification SQL suite (50 assertions) and attendance/portal-adapter unit tests (10 tests). Added audit reproductions using synthetic local records: nine SQL assertions and a browser check of two cohorts, including an archived cohort. Browser checks used intercepted backend responses and made no production writes. Checked screenshots at 1440px desktop and 390px mobile widths; the tested pages had no horizontal overflow.

## Findings

### 1. P1 — Performance scores pool different cohorts and periods

`StudentPortal.tsx:153–173, 756–780` computes attendance, homework, and classwork from the entire supplied student dataset. It averages the three components equally without filtering by cohort or date range. `integrateStudent` preserves the published performance records. The student has no performance cohort selector or separate cohort score cards.

Browser reproduction: cohort A has classwork 90 and cohort B has 30. Classwork displays 60, and overall displays 87 because the fixture's attendance/homework each default to 100. The student cannot inspect a performance summary for either cohort independently. Historical published scores from a previous cohort continue contributing to the summary.

Recommendation: calculate each cohort's components from its own lesson records and published subject evaluations; provide named cohort cards or a selector. If retaining an aggregate, label its scope and period explicitly.

### 2. P1 — Monthly report eligibility loses pauses and enrollment gaps

`private.sync_course_projection`, in `20260913130313_preserve_course_projection_hooks.sql:38–43`, merges each student's enrollment periods in a cohort into one earliest-start/latest-end span and drops pauses. `private.report_subjects`, in `20260907073116_notification_delivery.sql:78–91`, uses that projected span rather than actual participation. It also requires every eligible subject without checking whether the student had lessons in that subject/month.

Local reproductions confirmed that a cohort paused for the entire reporting month is still required, and that a month between separate enrollment periods is incorrectly treated as enrolled. Another assertion confirmed subjects are required even when no lessons exist. These unnecessary evaluations can block the whole combined report or require administrators to reconcile its checklist manually.

The staff editor and missing-evaluation counts also use cohort membership rather than month-specific eligibility (`StaffPortal.tsx:344–372, 1483–1485`; `MonthlyEvaluations.tsx:232`). The course adapter includes ended enrollments in membership lists. That makes historical entry possible, but also presents students in months where their subjects may not be eligible; the server rejects submissions outside its frozen checklist.

Recommendation: derive the month checklist from authoritative enrollment periods and pauses, with a defined rule for subjects with no participating lessons. Use the same eligibility source for the editor roster and missing-evaluation counts. Preserve existing published snapshots and reconcile checklist changes explicitly.

### 3. P2 — One cohort's missing evaluation blocks every cohort's monthly publication

`monthly_reports` is unique on `(student_id, period_start)` rather than including cohort. `private.publish_complete_report` returns without publishing if any required subject across all cohorts is unsubmitted (`20260907073116_notification_delivery.sql:25–33, 95–106`).

Local reproduction: submit both subjects for cohort A while cohort B remains unsubmitted. No version is published. Submit B, and one combined version and one notification appear, preserving both cohort IDs. Consequently, A's newly submitted scores are also absent from the student's classwork summary until B finishes.

This is consistent with the UI's stated combined-report design, but does not satisfy independent cohort reporting. Recommendation: publish per cohort and month if cohorts should progress independently; otherwise retain the combined report and expose completion status separately for each cohort.

### 4. P2 — Student summary does not identify cohorts reliably

`StudentPortal.tsx:785–789` labels the card “Current classes” but renders only joined level strings from `data.classes`. It does not show cohort names or filter ended/archived courses. `filterCourseState` retains courses from historical enrollments; `integrateStudent` passes those courses to this card.

Browser reproduction: an archived second cohort with an ended enrollment still appears as `B2 · B1` under “Current classes”. Two cohorts with the same level are indistinguishable. With empty level values, the card can display only the separator instead of “Not assigned”.

The report list similarly identifies entries by month and revision only (`MonthlyReports.tsx:60–65`), so the cohorts are only discoverable after opening a report. The detail view does display the cohort name beside each subject and renders same-named subjects from different cohorts correctly (`MonthlyReports.tsx:99–108`).

Recommendation: show cohort names and enrollment/course status; separate current participation from historical reports. Summarize included cohorts in report-list entries and group detail rows under cohort headings if reports remain combined.

### 5. P2 — Performance reads have a latent truncation risk

The staff load reads `subject_performance` with a single unpaginated select (`portal-api.ts:712`). The student summary similarly reads all monthly versions in one query (`portal-api.ts:968–976`) and then chooses the latest revision for each report in memory (`1070–1082`). Neither handles a server response row limit or checks completeness.

More cohorts, students, months, and revisions increase the number of rows. Once the API cap is exceeded, missing evaluations may appear unstarted in staff UI and the student's classwork history may omit reports. The monthly report list has a separate load-more mechanism, so its visible history and the score's input history can diverge.

This is a code-path risk, not an observed production truncation: the live dataset is small, and the live API row cap was not inspected. Recommendation: paginate evaluation reads and obtain the latest published report versions through a scoped, paginated query or server endpoint.

### 6. P2 — Deployed evaluation validation differs from the repository

The repository migration `20260916120000_require_completed_month_evaluations.sql` rejects the active month. The live definition of `private.save_subject_evaluation` still uses `p_period > current_month`, allowing the active month, and its error says “A current or past month”. The UI month picker only allows completed months.

This was confirmed by reading the deployed function definition, without submitting a live evaluation. A client bypassing the picker could therefore submit incomplete-month evaluations and publish them once the combined checklist is complete. Recommendation: reconcile the deployed function with the checked-in migration and verify through a read-only definition check followed by a local validation test.

## What already works

- Evaluation keys are `(class_subject_id, student_id, period_start)`. The same global subject in two cohorts has different cohort-subject IDs and does not overwrite another cohort's score. Both the database and staff record selection preserve those identifiers.
- Staff performance entry has a cohort selector and subject selector. Saves use the selected cohort-subject; its identity determines the cohort on the server.
- Publication locks the student-month report before evaluation writes, requires submissions rather than drafts, skips identical republication, and preserves prior snapshots for revisions. Existing SQL tests exercise those behaviors.
- Published snapshots retain subject/cohort IDs and names. Students can read their own published reports; teachers cannot read the combined snapshots through the report policies. Existing RLS tests passed. The staff progress RPC exposes names and submission status across that student's report, without scores or feedback from those combined snapshots.
- Report details render the two cohorts' same-named subjects, scores, and feedback clearly in the tested mobile layout.
- Certificate `performance_score` is a separate, manually entered assessment keyed by `(class_id, student_id)` (`20260929081852_certificate_portal.sql:32–45`; `CertificateForms.tsx:161–179`). It supports cohort separation, but is not automatically populated from the student portal's overall score.

## Reproduction artifacts

- [Local SQL reproduction](performance-audit/reproduction.sql): run `node scripts/test-database.mjs docs/performance-audit/reproduction.sql` from the repository root. The assertions document observed current behavior, including defects; passing them does not certify complete cohort support.
- [Synthetic browser reproduction](performance-audit/browser.mjs): start Vite on port 8080 and run `node --experimental-strip-types docs/performance-audit/browser.mjs`, supplying `AURA_PLAYWRIGHT_PATH` when Playwright comes from the bundled runtime. It intercepts backend requests and requires the existing `.env.local` backend URL only to match those requests.
- [Desktop summary](performance-audit/two-cohort-performance-desktop.png), [mobile summary](performance-audit/two-cohort-performance-mobile.png), and [mobile report](performance-audit/two-cohort-report-mobile.png).

No application code, migrations, production records, or deployment were changed. Staff cohort switching was verified in source; the synthetic browser check covered the student performance summary and report detail, not the entire staff entry flow. No high-volume API-cap reproduction was performed.
