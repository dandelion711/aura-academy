# Portal inbox notifications

The portal delivers in-app notifications through the bell and inbox, with localized
English, Russian, and Chinese (EN/RU/ZH) titles and bodies rendered from structured
`target` metadata. Optional device push for these same inbox notices is implemented
through the PWA. Production delivery requires the deployment and activation steps in
[PWA support](pwa-support.md). No email or course-update notification is configured.

## Active notifications

| Notification                                  | Recipient                                                          | Trigger                                                                                                                                                                                                                                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Announcement (title supplied by the author)   | Active users in the selected audience, excluding the author        | A new announcement is published. A staff announcement goes to teachers and administrators; a student announcement goes to all active student accounts, or active enrolled students in the selected active cohort (`left_at IS NULL OR left_at > now()`, so fixed-end-date cohorts are included). Teachers must target an assigned cohort; administrators can publish schoolwide. |
| Monthly report ready / updated                | The report's student                                               | All required subject evaluations for a completed month and cohort are submitted, publishing the first report version. Changed submitted scores, notes, or teacher attribution publish a new complete version (including checklist reconciliation). Drafts, partial submissions, and identical resubmissions are silent.                |
| Homework not completed / needs improvement    | The affected student                                               | Authorized staff insert or update a homework record to `incomplete` or `poor` for a lesson that is not cancelled and where homework is enabled. `not_assigned` no longer triggers alerts.                                                                                                                                         |
| Payment reminder (due soon / overdue)         | Active student with an open enrollment or managed-cohort obligation| Open-enrollment cohorts: coverage enters the window 7 calendar days before `paid_through` through the coverage end date (checked hourly at 09:00 Asia/Dubai and on billing/date changes). Managed cohorts: obligation `due` dates (derived from `dueDays`) trigger `payment-due` from 7 days before the due date through the due date, and `payment-overdue` after the due date. |
| Payment receipt / refund confirmation         | The affected student                                               | A payment receipt or refund is recorded for the student's account.                                                                                                                                                                                                                                                                |
| Teacher evaluation request                    | The report's student                                               | A teacher records an exam that requires evaluation, or enables the requirement for an already recorded exam. Opens the matching course and exam form in **Performance & certificates**; submitting the evaluation unlocks the exam and resolves the notice. Midterm and final requests are independent.                            |
| Certificate issued                            | The certificate's student                                          | A certificate is issued for the student.                                                                                                                                                                                                                                                                                          |
| Exam result available                         | The exam's student                                                 | An exam score/result is published when teacher evaluation is not required or has already been unlocked.                                                                                                                                                                                                                           |
| Short-notice schedule change (48h) / assigned | Affected student or teacher                                        | Student: a lesson is cancelled or rescheduled within 48 hours. Teacher: a schedule change occurs within 48 hours, or an administrator assigns a class/schedule to the teacher.                                                                                                                                                    |
| Unmarked attendance digest                    | The lesson's teacher                                               | Daily digest of past lessons with unmarked attendance.                                                                                                                                                                                                                                                                            |
| Earnings approved / paid                      | The teacher                                                        | Teacher earnings are approved or marked paid.                                                                                                                                                                                                                                                                                     |

## Lifecycle, localization, and retention

- **Bell & inbox UX:** The bell dropdown displays `"No unread notifications."` when there are no unread notices. Inbox filters are scoped to the user's role. Read and resolved notices remain in inbox history, but do not contribute to the unread badge. Paused accounts cannot read their inbox.
- **Tap-to-read navigation:** Opening a push notification passes `notice=<id>` (or `OPEN_NOTIFICATION` with `notificationId` to an active tab), marks the notification read, and opens the target view. Active tabs only prompt for confirmation before navigating when a dialog or form is currently open.
- **Homework lifecycle:** Saves with an unchanged status are silent. A changed status resolves the previous notice for that lesson; `completed`, `not_assigned`, disabled homework, or cancelled lessons resolve or skip alerts without creating a new notice. Automatically generated completed homework registers are silent.
- **Announcement lifecycle:** Editing an announcement updates its existing notification without creating a duplicate. Deleting it resolves the existing notice. Audience cannot be changed after publishing.
- **Payment reminder lifecycle:** Payments, obligation closures, coverage changes, and closed enrollments resolve obsolete `payment-due` / `payment-overdue` and `paid_through` reminders during reconciliation. Missing dates do not trigger reminders. Restoring the same coverage date can reactivate its existing reminder instead of duplicating it.
- **Teacher evaluation lifecycle:** Score edits do not duplicate requests. Disabling the evaluation requirement or removing the exam record resolves an obsolete notice; re-enabling an outstanding requirement reuses its notice.
- **Retention & diagnostics:** Read and resolved notifications are pruned after 365 days. Staff delivery oversight includes passive push health metrics (`push_pending`, `push_failed_24h`), missing billing dates, and scheduler health.

## Removing course-update notices

`20261001070454_remove_course_update_notifications.sql` deletes previously generated
`course-update/` notices, retires pending jobs, and makes the existing delivery entry
point silently retire any jobs queued by old clients. The course command engine no
longer creates these jobs. Other announcements, even those titled "Course updated",
are preserved.

`20261003091740_retire_course_update_jobs.sql` immediately retires pending jobs
submitted by older clients on insert or update and removes the course-update Cron
job. Both migrations were applied to the live database on 3 October 2026.

Validate the populated-database migration with:

```sh
npm run test:db -- --course-notifications-upgrade
```
