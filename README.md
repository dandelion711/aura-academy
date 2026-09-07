# Aura University

Aura University is a TanStack Start application with public marketing pages and a role-based learning center for students, teachers, and administrators.

## Run locally

```bash
npm install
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

## Security model

- Students can read their own attendance, billing, performance, submissions, exams, and certificates.
- Teachers can manage only classes assigned to them and students enrolled in those classes.
- Administrators can manage all school data and teacher accounts.
- Role checks live in the database and Edge Function. Browser-editable user metadata is never used for authorization.
- Every public table has RLS enabled and explicit Data API grants.
- Supabase secret keys are used only inside the Edge Function.

## Checks

```bash
npm run lint
npm run build
npx supabase test db
```

The database test requires Docker and a running local Supabase stack.

## In-app notifications and monthly reports

Notifications are durable recipient-owned records, generated in the same transaction as the
source change. The portal refreshes the inbox through Supabase Realtime, on reconnect/focus,
and once a minute while visible. Unread state is shared across devices. Preview sessions
have an empty inbox and never write to the live database.

Teachers save evaluation drafts and explicitly submit each subject. The first draft freezes
all required cohort-subjects for that student/month using enrollment dates. The final required
submission publishes one combined, immutable report version and one notification. Existing
scores are retained as drafts during migration; teachers must submit them before publication.
Students read published report versions rather than the mutable subject evaluation table.
Corrections remain drafts until resubmitted. Identical resubmissions are silent. The report
transaction locks its student/month header before any score write to serialize final submissions.

Administrators can review missing evaluations and reconcile a report's subject checklist in
**Notifications → Delivery oversight**. Reconciliation requires a reason, retains its previous
checklist in the audit table, and publishes only if all remaining required subjects are submitted.
Reports contain subject scores and teacher feedback; the separate overall dashboard metrics
retain their existing cumulative scope.

Homework statuses `incomplete`, `poor`, and `not_assigned` notify the affected student. Repeated
saves are silent; later status changes resolve earlier notices. Automatically generated completed
registers do not notify. Announcements notify the selected student cohort or staff audience;
teachers must select an assigned cohort, while administrators can publish schoolwide.

Payment reminders use the saved `billing_accounts.paid_through` date. The `aura-notifications-hourly`
Supabase Cron job creates reminders at/after 09:00 Asia/Dubai seven calendar days before coverage
ends, with one reminder per student/date and catch-up through the coverage end date. Coverage edits
also reconcile reminders immediately. Missing dates remain unset; they are never treated as a
synthetic deadline. Coverage remains valid through the end of its Dubai calendar date.
Administrators see missing dates, the last successful run, and failed Cron runs in Delivery oversight.
No email or browser push is configured.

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

Admins set a standard lesson price and a discounted lesson price in **Payments → Student billing**.
The **Payments** button records a receipt (amount, payment date, and optional reference) and shows
payment history, lesson allocation, outstanding charges for started lessons, and unallocated credit.
The same coverage and history are visible in the student's Billing page. Billing dates use Asia/Dubai.

The database allocates payments oldest lesson first across all enrolled cohorts. Every scheduled or
completed lesson costs one lesson price regardless of duration; cancelled lessons and excused absences cost
nothing. Changing or removing an excused mark recalculates that student’s charge and credit. Partial payments combine, and excess money remains credit until more lessons are scheduled.
A date is paid through only when all lessons on that date and earlier dates are fully covered. The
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
