# Aura Academy

Aura Academy is a TanStack Start application with public marketing pages and a role-based learning center for students, teachers, and administrators.

## Run locally

```bash
npm ci
npm run dev -- --port 8080
```

Open [http://localhost:8080](http://localhost:8080). Without Supabase environment variables the app automatically uses preview data. The login screen contains working preview credentials for all three roles.

## Connect a fresh Supabase project

1. Create or select a new Supabase project.
2. Link this folder and apply the checked-in migration:

   ```bash
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   npx supabase functions deploy manage-user
   ```

3. Copy `.env.example` to `.env.local` and add the new project's URL and publishable key. Never put a secret/service-role key in a `VITE_` variable.
4. In Authentication settings, disable public sign-ups. Accounts are provisioned by teachers and administrators through the protected `manage-user` Edge Function.
5. Create the first user in Authentication, then promote it once in the SQL Editor:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where email = 'YOUR_ADMIN_EMAIL';

   update public.profiles
   set role = 'admin', status = 'active'
   where email = 'YOUR_ADMIN_EMAIL';
   ```

6. Sign in as that administrator and create teacher accounts from the Teachers area. Teachers can then create classes and student accounts.

## Deploy to Cloudflare Workers

For failed builds or an outdated live deployment, see the [Cloudflare fixes quick guide](docs/cloudflare-fixes.md).

The Supabase URL and publishable key are compiled into the browser bundle by Vite. Before
deploying, set these **build variables** for the production environment in Cloudflare:

| Variable                        | Value                                                                    |
| ------------------------------- | ------------------------------------------------------------------------ |
| `VITE_SUPABASE_URL`             | Your Supabase project URL, for example `https://PROJECT_REF.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The project's Supabase publishable key                                   |

In the Cloudflare dashboard, open **Workers & Pages → aura-academy → Settings → Build →
Build variables and secrets**, add both values, then trigger a new deployment. Add the same
variables to Preview too if preview deployments should use the live sign-in flow.

These are not Worker runtime bindings: a Vite `VITE_` value must exist while `npm run build`
runs, and changing it requires a redeploy. The publishable key is designed for browser use;
never set a Supabase `service_role` or secret key as a `VITE_` variable.

## Website health reports

Every push runs Lighthouse CI against the live Cloudflare site, with mobile and
desktop reports for Performance, Accessibility, Best Practices, and SEO.
[Open the reports in GitHub Actions](https://github.com/dandelion711/aura-academy/actions/workflows/lighthouse.yml)
or read the [Lighthouse setup and report guide](docs/lighthouse-ci.md).

## Deploy to Yandex Cloud alongside Cloudflare

The project also supports Yandex Serverless Containers through a separate Nitro
Node build and Docker image. Cloudflare remains the default build target.

```bash
npm run build:yandex
PORT=8080 npm run start:yandex
```

See [Yandex hosting setup](docs/yandex-hosting.md) for resource creation, image
deployment with `npm run deploy:yandex`, API Gateway routing, and custom HTTPS domains.
Both hosts connect to the same Supabase backend.

The active Yandex deployment and verification results are recorded in
[Yandex deployment](docs/yandex-deployment.md).

## Mobile web app (PWA)

Aura supports home-screen installation on iOS and Android, offline recovery,
user-approved app updates, and optional device push for existing inbox notices.
See [PWA support and activation](docs/pwa-support.md) for offline limits, server
setup, deployment requirements, and verification. Production push requires the
new migration, Edge Function credentials, Vault scheduler configuration, and a
matching `VITE_WEB_PUSH_PUBLIC_KEY` in the website build.

## Security model

- Students can read their own attendance, billing, performance, submissions, exams, and certificates.
- Teachers can manage only classes assigned to them and students enrolled in those classes.
- Administrators can manage all school data and teacher accounts.
- Role checks live in the database and Edge Function. Browser-editable user metadata is never used for authorization.
- Every public table has RLS enabled and explicit Data API grants.
- Supabase secret keys are used only inside the Edge Function.

## Checks

```bash
npm run typecheck
npm test
npm run lint
npm run build
npm run test:db
```

`npm test` discovers TypeScript unit tests under `src/` and `supabase/functions/`.
`npm run test:db` uses an isolated local PGlite database; it does not contact production.
Keep `package-lock.json` and the Cloudflare `bun.lock` synchronized when changing dependencies.
The root frontend does not use Deno; Edge Functions retain their own Deno configuration and locks.

See the [application cleanup report](docs/application-cleanup-2026-10-18.md) for the removal inventory and validation results.

The database test requires Docker and a running local Supabase stack.

### Cleanup audits

```bash
npm run audit:unused      # Knip: unused files, exports, types, and dependencies
npm run audit:duplicates  # jscpd: duplicate production code; reports in .jscpd/
npm run audit:outdated    # npm: installed/wanted/latest dependency versions
```

Knip recognizes the route files, standalone scripts, unit tests, and deployed Edge Function
entry points. Its Deno dependency exceptions are documented in the
[second cleanup report](docs/application-cleanup-round-2-2026-10-18.md).
The duplicate scan excludes unit fixtures and generated routes; findings need review before
extracting shared code. `npm outdated` exits with status 1 when newer versions are available.
The lint check currently has one remaining error at the course command payload's open
`any` type, plus seven existing Fast Refresh warnings.

## In-app notifications and monthly reports

Notifications are durable recipient-owned records, generated in the same transaction as the
source change. The portal refreshes the inbox through Supabase Realtime, on reconnect/focus,
and once a minute while visible. Unread state is shared across devices. Preview sessions
have an empty inbox and never write to the live database.

Teachers save evaluation drafts and explicitly submit each subject for a **completed month**.
The first draft freezes the required subjects for that **student, cohort, and month**.
Eligibility requires a non-cancelled lesson during actual participation: managed courses use
all authoritative enrollment periods and pauses; legacy courses use lesson/enrollment dates.
The final required submission publishes that cohort's immutable report and notification
independently of other cohorts. Corrections remain drafts until resubmitted; identical
resubmissions are silent. The transaction locks the student/cohort/month header before writing.

Students choose a named class in Performance, including paused, completed, and archived history.
Attendance, homework, and latest published classwork scores are calculated only for that class,
with equal weight. Missing components show an ungraded state, rather than an artificial 0/100.
The overview links to each class's score. Report history offers previous versions, and report
links preserve the selected class. Performance reads are paginated so large histories are complete.

Administrators review missing evaluations and reconcile each cohort's checklist in
**Notifications → Delivery oversight**. A reason is required, and the previous checklist is
retained in the audit table. Clearing a published checklist creates an explicit withdrawn
version and removes its scores from current calculations while preserving the older versions.

The `cohort_performance_reports` migration retains original combined reports and notification
links, copying their cohort portions into independent histories without sending duplicate notices.
Apply that migration before releasing the updated frontend. It also enforces the completed-month
rule even when a client bypasses the picker. The separate certificate performance assessment
remains a manually reviewed score per student/cohort.

Validation: `npm test`, `npm run test:db`, `npm run test:performance:upgrade`, and
`npm run test:performance:browser` (start Vite on port 8081; set `AURA_PLAYWRIGHT_PATH` when needed).
See [implementation notes](docs/cohort-performance-implementation.md) for migration and verification details.

Homework statuses `incomplete`, `poor`, and `not_assigned` notify the affected student. Repeated
saves are silent; later status changes resolve earlier notices. Automatically generated completed
registers do not notify. Announcements notify the selected student cohort or staff audience;
teachers must select an assigned cohort, while administrators can publish schoolwide.

Payment reminders use each `cohort_student_billing.paid_through` date and open the matching cohort account. The `aura-notifications-hourly`
Supabase Cron job creates reminders at/after 09:00 Asia/Dubai seven calendar days before coverage
ends, with one reminder per student/date and catch-up through the coverage end date. Coverage edits
also reconcile reminders immediately. Missing dates remain unset; they are never treated as a
synthetic deadline. Coverage remains valid through the end of its Dubai calendar date.
Administrators see missing dates, the last successful run, and failed Cron runs in Delivery oversight.
No email or browser push is configured.

Course edits no longer create "Course updated" notifications. Apply
`20261001070454_remove_course_update_notifications.sql` to remove existing generated
notices and retire legacy pending deliveries. The full inbox notification catalog
and triggers are documented in [Notification reference](docs/notifications.md).

### Deploying this change

Deploy the notification migration and matching frontend together. The migration revokes direct
subject-score writes, so the previous frontend's evaluation form is incompatible with the new
submission API. Do not roll back only the frontend after applying it. Preserve existing scores;
no historical notification backfill runs automatically. After applying the migration, run
`select private.run_notification_schedule();` once as the database owner, then verify the hourly
job is active and `notifications` is in the `supabase_realtime` publication. Supabase-hosted
Postgres must have the `pg_cron` extension available.

Run `npm test` for billing calendar boundaries and `supabase test db` with a local Supabase stack
for the SQL suites. `supabase/tests/notification_delivery_test.sql` exercises publication,
revisions, audience isolation, read receipts, homework transitions, reminder timing, catch-up,
and access control using temporary fixture users in a rolled-back transaction. Actual concurrent
sessions and hosted Cron/Realtime transport should additionally be verified during rollout.

## Student billing

Admins set a standard lesson price and a discounted lesson price for each student/cohort in **Payments → Student billing**.
The **Payments** button records a receipt (amount, payment date, and optional reference) and shows
payment history, lesson allocation, outstanding charges for started lessons, and unallocated credit.
The same coverage and history are visible in the student's Billing page. Billing dates use Asia/Dubai.

The database allocates payments oldest lesson first within their designated cohort and currency. Every scheduled or
completed lesson costs one lesson price regardless of duration; cancelled lessons and excused absences cost
nothing. Changing or removing an excused mark recalculates that student’s charge and credit. Partial payments combine, and excess money remains credit until more lessons are scheduled.
A cohort date is paid through only when all its lessons on that date and earlier dates are fully covered. The
calculation uses actual lesson records, so it never projects coverage beyond the generated schedule.
Lesson changes, payment changes, enrollment pauses/resumptions, and price changes refresh coverage.
Completed enrollment pauses are retained so resuming does not introduce charges for the gap.

Prices are snapshotted per lesson. Started, paid, and partially paid lessons keep their price; future
unpaid lessons use the updated rate. An unset standard price does not create free tuition. A positive
standard price with a zero discounted price explicitly represents a full scholarship. Receipt IDs
make retries idempotent. Payments must be positive, use the account currency, and have a date no later
than today. The account currency cannot change after receipts or priced past lessons exist.

The automatic billing migration preserves previously acknowledged dates as read-only
`opening_paid_through` coverage, clearly labeled in the admin details, without inventing receipts.
The migration and matching frontend must be deployed together: admins can no longer write
`paid_through` directly. Student lesson charges are readable only by that student and admins;
only private database triggers may write them. Existing payment reminders consume the calculated date.

`supabase/tests/student_billing_test.sql` checks allocation, date boundaries, price persistence,
rate snapshots, cancellations, enrollment changes, payment corrections, rounding, and access control
in a rolled-back transaction. Run it with the other SQL suites using `supabase test db`.

## Cohort schedule dates

Admins set beginning and ending dates in **Cohorts → Schedule → Cohort dates**. Dates are inclusive
in each weekly slot’s timezone. Explicit dates generate the full weekly schedule, including cohorts
that begin beyond 90 days from today. Cohorts without explicit dates retain the existing 90-day default.
Changes preserve existing lesson IDs and records: upcoming occurrences outside the date range are
excluded from attendance/homework and billing; extending the range restores those occurrences.
Deliberately cancelled lessons and past history remain intact. Future lessons appear as Scheduled
in attendance and homework and are excluded from completion-rate denominators. Schedule lists page
through all database rows rather than silently truncating long cohorts.

Run `supabase/tests/cohort_dates_excused_test.sql` for inclusive dates, schedule propagation,
record preservation, teacher/student visibility, and excused attendance allocation regressions.

## Dated schedule changes

Admins manage schedule history in **Cohorts → Schedule**. Add a weekly series with an explicit
beginning date, then choose **From this date onward**, **For a date range**, or **This lesson only**
when editing it. Review the before/after times, durations, teachers, existing billing exposure,
and overlap warnings before saving. A reason is required. When review detects a past correction, it
shows a warning and requires explicit agreement before generating the historically authorized
impact preview. A new weekly series does not inherit the cohort's entire history.

Bounded changes resume the previous plan afterward. Pause a series for a holiday range or end it
from a date; neither operation deletes attendance, homework, or payment receipts. A later change
can resume an ended series. Two weekly lessons are two separate series, each with its own dates.
Every 2–8 weeks is supported with the initial series beginning date as its interval anchor.

Each occurrence keeps its original series/date identity independently of the current timestamp.
Change boundaries refer to that original date. Changing the weekday moves the occurrence within
the same Monday–Sunday week; the preview shows the actual resulting date. Individual moves and
cancellations override the recurring plan and survive subsequent regeneration, including cohort
boundary edits. Edit that occurrence explicitly to change its exception. Completed or elapsed
lessons are preserved unless a historical correction is explicitly requested for their dates.
Daylight-saving gaps and ambiguous recurring local times are rejected for reviewed changes;
choose an unambiguous time or a dated exception. Times in the weekly plan include the named zone;
the student's lesson list labels its browser-local timezone.

Teacher replacement removes only the outgoing generated teacher assignment, preserving separate
co-teacher rows and historical earnings. Ended or out-of-date assignments leave future lessons
unassigned instead of accruing earnings to an ineligible teacher. The review flags unassigned
lessons and overlapping cohort/teacher times. Financial audit snapshots stay in a private table;
public schedule history contains the plan and reason, without billing previews.

The server locks the cohort during saves, verifies the preview token, and records an idempotent
request ID. The newest saved applicable change wins when ranges overlap. Payment allocation is
recalculated using actual lesson records; the review reports current affected charges and
allocations, not a forecast of the resulting balance. Unknown historical timetable changes are
never inferred during migration. Existing duplicate or ambiguous occurrence records are retained
for deliberate review rather than merged or deleted.

### Validation and rollout

`npm test` checks timezone conversion, DST boundaries, calendar ranges, and temporary overrides.
`npm run test:db` runs all SQL suites in isolated embedded PostgreSQL, including schedule history,
historical corrections, teacher replacement, privacy, payment preservation, stale previews, and
horizon renewal. The embedded runner uses minimal Auth/pgTAP shims. Hosted Cron, Realtime transport,
and truly concurrent database sessions are outside this test runner's scope.

Apply `20260908104437_dated_schedule_changes.sql` with the matching frontend. It revokes direct
client slot writes in favor of reviewed schedule RPCs, so the old schedule editor cannot be used
after this migration. It is compatible with both the legacy assignment role/focus columns and
their removal. Do not roll back only the frontend to the old direct-write editor.

The migration creates the `aura-cohort-schedules-daily` Cron job at 00:15 UTC. It renews the 90-day
horizon for open-ended, non-archived cohorts without backfilling elapsed lessons. After deployment,
verify this job is active, check the admin/teacher/student schedule views, and check the hosted
database advisors. The database migration and matching frontend must be released together.

On 2026-09-08, the dated schedule migration and
`20260908104625_remove_teaching_assignment_role_and_focus.sql` were applied to Aura Academy's
database. All 26 existing lesson IDs, start times, and statuses were preserved, and the renewal
job was confirmed active. The matching frontend is available in this local workspace; website
publishing and GitHub pushes were excluded at the owner's request. The local migration filenames
match the database's recorded versions.

### Cancelled lessons and cohort extensions

Staff can use **Schedule → Cancel and replace a lesson**. Assigned teachers can cancel their own
upcoming scheduled lessons; administrators can cancel any upcoming lesson. The existing admin
single-lesson cancellation editor uses the same rule. A review shows the replacement's date,
time, teacher and the new cohort end before saving.

Each cancellation adds exactly one replacement for the same subject after the current cohort
end. The search considers all of that subject's dated weekly series, changed times/weekdays,
alternating weeks, temporary pauses, active teacher assignment dates, and existing cohort/teacher
conflicts. It skips ambiguous or nonexistent DST times. If there is no eligible slot within three
years, the action leaves the lesson unchanged and asks for an administrator to adjust the plan.
Open-ended cohorts need an explicit end date before this action can determine their extension.

`classes.regular_ends_on` keeps normal generation bounded while `ends_on` includes replacements.
Extending one subject does not generate extra lessons for other subjects. Replacement rows retain
a link to their cancelled source and survive recurring schedule regeneration. Cancelling a
replacement creates its successor; request retries do not create duplicates. Cancellation reason
and original lesson records remain available, receipts stay unchanged, and standard billing
allocates released credit chronologically within the same cohort; replacement lessons use that cohort’s current billing/teacher rates.

Historical corrections explicitly selected in the admin editor do not add replacements. Restoring
an original lesson cancels its unused future replacements, with all records retained; restoration
is blocked if a replacement has already been used. Restoration does not automatically shorten the
cohort end date. An administrator can explicitly review and change it. Saving unchanged cohort dates
does not turn an automatic replacement extension into additional regular lessons.

The cancellation migration does not backfill replacements for previously cancelled lessons.
`supabase/tests/lesson_cancellation_test.sql` tests replacement counts, permissions, retries,
changed timetables, pauses, conflicts, billing credit, restoration and cancellation chains.

Applied `20260908111458_lesson_cancellation_makeups.sql` to Aura Academy's database on
2026-09-08. All 26 existing lesson IDs, start times and statuses were unchanged. The website
changes remain local; no website deployment or GitHub push was performed.

### Cohort-specific rates and credit

`cohort_student_billing` stores one account per student/cohort enrollment, including standard and
discounted lesson prices, currency, opening coverage, and calculated paid-through date. Each receipt
has a `payments.class_id`; credit is allocated only within that cohort and currency, in actual lesson
order. Students can choose their cohort on the Billing page; administrators can filter both student
billing and teacher earnings by cohort. Paused/former enrollments retain their financial history.

Teacher hourly rates remain keyed by `(class_id, teacher_id)`, with each lesson's assigned teacher
rate snapshot multiplied by its actual scheduled duration. The same cohort can pay multiple teachers
different rates. Saving a teacher's rates and payment profile is atomic; past earnings remain fixed.
Cancellation, replacement, movement, excused attendance, and enrollment changes recalculate the
corresponding student cohort accounts without sharing payment credit between cohorts.

Existing student terms are copied into their existing cohort accounts. Once a cohort has explicit
terms, legacy defaults cannot replace them. Legacy editors cannot change one global price for a
student with multiple cohorts. Paid/part-paid or started lesson prices are permanently locked against
routine repricing, including after a payment correction or movement of credit. Future uncommitted
lessons use their cohort's updated prices. Cancelled/excused lessons are still waived.

Old receipts are assigned automatically only for a student with exactly one cohort. Ambiguous
receipts retain their IDs, amounts, and currencies but are held as unassigned credit; the admin
payment dialog can explicitly assign them to a cohort. They never count toward multiple balances.
Coverage reminders now include the cohort in their identity, wording and destination, so two
cohorts with the same coverage date generate separate reminders.

`supabase/tests/cohort_billing_test.sql` covers student/cohort isolation, different rates and
currencies, replacement credit, teacher snapshots, atomic saves, reminders and financial privacy.
`npm run test:db -- --billing-upgrade` verifies receipt and price preservation during migration,
including ambiguous historical payments and their subsequent assignment.

Applied `20260908162215_cohort_student_billing.sql` on 2026-09-08. Verification confirmed that
all 27 existing charge records retained their prices and currencies, and all 55 lesson records
retained their IDs, times and statuses. There were no existing receipts requiring assignment.
The matching frontend remains local; no website deployment or GitHub push was performed.

## Restored student and teacher portals

Live student and teacher screens use the original portal layout with the new scheduling and
financial engine. See [the integration notes](docs/student-teacher-portal-integration.md) for
behavior, validation, and the paired database/API/frontend release requirements.

## Certificate portal

`/certificates` uses the existing Supabase account and includes a public serial lookup.
Students see published course enrollments (including historical courses), their assessment
scores and links, and their certificates. Teachers and administrators can browse all
certificates and review examination-paper requests. Assigned teachers and administrators
record assessments, set course grading weights, and issue certificates for enrolled students.
Only administrators can revoke or erase a certificate. Database grants, RLS and triggers enforce
these rules independently of the UI.

Each course defaults to midterm 20%, final exam 40%, and performance 40%. Weights must total
100%; scores are out of 100. A missing score is ungraded, never an implicit zero. Issuance
requires all three scores; original-record HTTPS links are optional for now. Draft courses are
excluded from the grading and issuance menus and rejected by the database. Existing exam/monthly performance data are
not automatically treated as final course assessments; staff explicitly enter the appropriate
scores. When available, store original papers in an access-controlled document system and
use stable HTTPS URLs, rather than expiring links.

`course_assessments` is the source of truth for course grades and original-record links.
Certificate issuance and evidence snapshots read it, and the student's exam widget shows its
midterm/final scores for the selected cohort. The unused legacy `exam_results` table is removed
by a guarded migration that refuses to run if legacy rows or unexpected dependencies remain.

Staff can add English templates with an award title, statement and additional required fields.
The issue form collects the student's legal name, awarding organization, course level or award,
study dates and hours, issue date, issuer position and public contacts. Staff confirm that
all text is in English. The organization name should be its approved public name; the certificate
does not claim government accreditation. Course-language autocomplete and server validation
use the 183 current entries in [ISO 639 Set 1](https://www.iso.org/iso-639-language-code)
(formerly ISO 639-1), rather than the roughly 7,900-entry Set 3 list. The serial retains
its three-letter format using each Set 1 language's corresponding Set 3 code: ENG for English
and ZHO for Chinese. The code is not inferred from the current class language label, because
projected Chinese classes can carry an English default. The document language is always English.
The database generates a random `AA-XXX-00000` serial,
a unique verification token, staff-selected issue date and authenticated issuer identity. The document
snapshots its template, all grades and weights, and issuer contacts. Separate private-access
evidence rows preserve the original assessment URLs. Editing course grades or templates cannot
rewrite an issued certificate. Corrections require admin revocation and a new certificate.

`/verify/<token>` (also accepts an exact serial) shows the certificate, QR code, issuer contacts,
and any revocation. Public endpoints allow only exact lookups, never bulk certificate listing;
they omit account IDs and original paper links. Legacy certificates remain available in the
signed-in list without fabricating missing metadata or publishing them automatically.

Employers and other organizations can submit their contact details, requested components and purpose
from a verified certificate page. Requests are rate limited to three per email per hour and
appear under **Paper requests** for staff review. Staff verify authority and deliver papers
through their approved channel, then update status and internal notes. The portal does not
send email or automatically grant access to files. The rate limit is basic abuse protection,
not verified requester identity. Certificate erasure removes associated requests and evidence.

### Teacher evaluations

New midterm uploads require a teacher evaluation before students can view the score or
original record link. Finals offer the same requirement, switched off by default. Before
an exam has a score or a record link, its certificate-portal box shows **No records yet**.
Teachers can disable the midterm requirement after confirming administrator approval;
the submission form displays the approval warning. This confirmation records the teacher's
attestation, rather than creating an administrator approval workflow.

Each exam has its own evaluation: four required integer scores (0–20, 0–20, 0–40, 0–20)
and two optional written answers. The form uses the UI's English or Russian language.
Before any questions, the form explains that evaluation is anonymous and only administrators
can view answers. Answers contain no student identity or link to completion receipts. A private
receipt unlocks the exam; teachers see completion status without responses. Administrators use
the **Teacher evaluations** tab to filter by course and export CSV. Each response has an ID
such as `01-AB12C`: a submission sequence per course and a stable random five-character
course code. The date uses `YYYY-MM-DD` in the school's Asia/Dubai timezone, without a precise
time. CSV includes ID, date, course, exam and all six answers; it excludes student identities.
Submitted answers are immutable. Completing one exam's evaluation does not unlock the other.

The student assessment RPC masks pending scores, links and shared feedback. RLS also
blocks raw assessment and issued-evidence reads while requirements are pending. Teachers
and administrators can issue certificates with saved grades even when evaluations are
unfinished; the certificate and its public verification page publish the grade snapshot.
Certificate issuance does not mark evaluations complete or unlock original exam records.
Apply `20261106115215_allow_certificate_without_evaluation.sql` to enable this issuance policy.
The learning center shows a lock and opens the evaluation directly in Performance. A notification opens
the matching course and exam form; submission resolves the notification and reveals the result.

Apply `20261010125509_certificate_teacher_evaluations.sql` followed by
`20261010132545_teacher_evaluation_notifications.sql` and then
`20261010134629_anonymous_teacher_evaluations.sql` before deploying this frontend.
The migration preserves visibility for previously uploaded midterms; existing assessment
rows without a midterm upload receive the new requirement. These three migrations were applied
to the hosted project on 10 October 2026. Run
`node scripts/test-database.mjs --teacher-evaluation-upgrade` to verify this upgrade behavior.
The anonymity migration converts existing responses, preserves completion, and removes the
identified answer table. Verify it with `node scripts/test-database.mjs --anonymous-evaluation-upgrade`.

### Rollout and validation

The certificate, access optimization, issuance refinement, and language-list migrations (through
`20260930074510_use_iso_639_1_certificate_languages.sql`) were applied to the Aura University
Supabase project. Deploy the matching frontend when ready. No additional
Supabase account or Edge Function is required. The migrations add tables and certificate
columns and tighten the old certificate write permissions. They do not change existing
certificate content or backfill invented grades. The current frontend is available in a
[test-student version preview](https://test-student-aura-academy.yaroslav-dolzhenkov.workers.dev/login);
the production website has not been promoted to that version and no GitHub push was performed.
The test account has seven synthetic course scenarios, described in the
[test student guide](docs/test-student-environment.md). The web-push Edge Function link policy
was updated to preserve the requested exam in notification links.

The remote migration history has several older version differences and does not yet include
`20260916120000_require_completed_month_evaluations.sql`. Reconcile that history before
using a broad `supabase db push`; these certificate migrations were applied individually.

- `npm test` includes weighted grading and link validation tests.
- `npm run test:db` includes certificate access-control, snapshot, serial, template,
  public verification, request, revocation and erasure assertions in embedded PostgreSQL.
- With Vite running on port 8080, `npm run test:certificates:browser` exercises student,
  teacher, admin and public flows with intercepted Supabase requests and saves screenshots
  to `/tmp/aura-certificate-browser`. Set `AURA_PLAYWRIGHT_PATH` when using a shared Playwright
  installation; Chrome is the default browser channel. No production data is written.
- Run `npx tsc --noEmit` and `npm run build` before rollout. Hosted Supabase transport and
  truly concurrent issuance should be verified during rollout; the embedded SQL runner
  uses minimal Supabase Auth shims.

### Certificate PDF presentation

The verification page downloads a single A4 PDF directly, using a fixed desktop-size
capture even on phones. The PDF contains the language artwork, grades, issuer name,
position, email and phone, serial number, and QR code. Revocation details are part of
the document when applicable. PDFs preserve the visual layout as a high-resolution
image; the QR area also has a clickable verification link.

English (`en` / historical `ENG`) and Chinese (`zh` / historical `ZHO`) backgrounds
are stored in `public/certificates`. Add a dedicated asset and mapping in
`src/lib/certificates/presentation.ts` when offering another language. Other languages
currently use the literary background as a fallback.

Verification URLs use the canonical public deployment in that same module:
`https://aura-academy.yaroslav-dolzhenkov.workers.dev`. They never inherit a development
server's address. Update the canonical origin if the academy moves to a new domain.
Previously downloaded PDFs must be downloaded again to receive the corrected QR.

`npm run test:certificates:browser` intercepts backend traffic and checks direct PDF
downloads on desktop and mobile, one-page output, public verification links, both
artwork variants, issuer contact details, and revocation visibility. No live records
are written by this test.

### Cohort erasure

Administrators can open a cohort workspace and choose **Erase cohort**. The dialog
requires the exact cohort name and explains that erasure is permanent. Apply
`20261011174922_erase_cohort.sql` and deploy the updated `course-platform` Edge Function
before releasing this frontend.

Erasure removes the cohort's engine records and relational portal records in one
transaction, including lessons, homework, attendance, enrollments, billing,
earnings, reports, certificates, notifications, and owned history. Shared accounts,
subject catalogs, resources, and other cohorts remain. Shared receipts retain other
cohorts' allocations and source references; combined historical reports retain
other cohorts' subjects. Shared drafts retain valid unrelated changes. External
documents referenced by URLs remain at their original providers.

The database checks active administrator access, the confirmation name, and the
workspace revision. Concurrent edits require a fresh confirmation; late failures
roll back the entire erasure. Normal commits still enforce immutable financial
history. Draft saves use the same lock and reject references to erased cohorts.

Verification: `npm test`, `npm run test:db`, `npm run test:course:db`, and
`npm run test:cohort-admin:browser` (with Vite running and Playwright configured).
