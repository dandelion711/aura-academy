# Cohort scores and exams

Implemented locally on 2026-10-13. The feature has not been deployed.

Admins and teachers can independently disable classwork scores, homework scores,
attendance scores, and exams in the Details step of cohort creation. All four start
enabled. The Review step shows each choice, and the created cohort's workspace
shows the saved choices. English and Russian copy is included.

## Behavior

- Only enabled attendance, homework, and published classwork scores enter the
  equal-weight overall performance average. Missing enabled evidence leaves the
  result ungraded; disabled evidence does not block it. Recorded zeroes remain scores.
- Disabling every performance category shows an explicit disabled state. Disabling
  attendance scores also removes those cohorts from the overview attendance rate.
- Attendance tracking, lesson outcomes, tuition, teacher pay, and homework activities
  remain available. These controls disable their performance scores.
- Disabling classwork removes monthly evaluation inputs, student report widgets,
  required subject checklists, and associated missing-evaluation work. The database
  rejects attempts to submit a classwork evaluation to such a cohort.
- Disabling exams removes midterm/final recording and result widgets. The database
  rejects exam scores and links, clears unused exam evaluation requirements, and
  does not require exam evaluations for certificate issuance.

Certificate performance remains a separately reviewed assessment when at least
one performance category is enabled. Enabled certificate components retain their
relative grading weights, normalized to 100%. If their previous weights were all
zero, the enabled components receive equal weights. Disabled components do not
need scores or links. With all four options disabled, staff can issue a certificate
without any assessment row; the document omits its grade section. Public requests
cannot request disabled assessment papers. Issued documents continue to use their
original immutable grade snapshots.

## Persistence and compatibility

`learningFeatures` is stored in the canonical course state and setup draft.
`classes.learning_features` projects the same four booleans into relational records
and the certificate directory. Missing settings in historical courses and saved
setup drafts default to all enabled. Existing scores and documents are not rewritten.

Choices are fixed at creation. The command engine validates their shape, and the
service-only database commit checks them against the creation command. Both commit
and relational update guards prevent later changes. Teacher creation permissions
allow this field without broadening any other management permissions. Existing RLS
and membership checks still control reads and writes; new trigger functions are
private, have an explicit empty search path, and are not client-callable endpoints.

The migration is
`supabase/migrations/20261013102735_cohort_learning_features.sql`.
Release it first, deploy the `course-platform` Edge Function with its updated shared
modules, then release the frontend. Releasing the frontend alone is insufficient:
the prior Edge Function rejects the new teacher creation field, and the prior
database lacks its projection and certificate behavior.

## Verification

- `npm test`: 446 passing tests, including every score combination, missing versus
  zero evidence, cohort isolation, admin/teacher creation, idempotent retries,
  malformed settings, saved setup recovery, old draft defaults, and certificate weights.
- `npm run test:db`: 827 passing SQL assertions across the full isolated suite.
  The new SQL suite also loops through all 16 combinations for report eligibility,
  disabled writes, publication, and certificate issuance, including ungraded issuance.
- `npm run test:cohort-features`: 99 commit/projection assertions covering both
  roles across all 16 combinations, plus the feature SQL suite's 11 top-level assertions.
- Course platform integration: 53 SQL assertions. Teacher management regression:
  45 SQL assertions. Edge handler authorization: 4 tests.
- Admin and teacher creation browser flows: controls, saved recovery, save retries,
  and mobile layout. Student performance browser flow: disabled score/report/exam
  widgets and preserved attendance/homework activities.
- `npm run test:cohort-features:browser`: nine role/mode combinations for
  performance-only, exams-only, and ungraded certificate workflows, covering inputs,
  weight display, readiness, public certificate rendering, and request availability.
- Full certificate browser regression: student, teacher, administrator, and public
  workflows, including PDF generation and evaluation gates.
- TypeScript, production build, and targeted ESLint passed for the feature files.
  The shared course engine retains seven pre-existing lint errors (`any` and `prefer-const`).

Browser tests intercept every backend request and SQL tests use isolated PGlite.
They do not mutate hosted accounts or production data. Set `AURA_PLAYWRIGHT_PATH`
when Playwright is provided by a shared runtime, and run Vite on port 8080
(or set `AURA_TEST_URL`). Screenshots are written under `/tmp/aura-cohort-features`
and the existing cohort/performance browser output directories.
