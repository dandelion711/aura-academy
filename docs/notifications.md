# Portal inbox notifications

The portal delivers the following in-app notifications through the bell and inbox.
Optional device push for these same inbox notices is implemented through the PWA.
Production delivery requires the deployment and activation steps in
[PWA support](pwa-support.md). No email or course-update notification is configured.

| Notification                                | Recipient                                                        | Trigger                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Announcement (title supplied by the author) | Active users in the selected audience, excluding the author      | A new announcement is published. A staff announcement goes to teachers and administrators; a student announcement goes to all active student accounts, or active enrolled students in the selected active cohort. Teachers must target an assigned cohort; administrators can publish schoolwide.                       |
| Your monthly report is ready                | The report's student                                             | All required subject evaluations for a completed month and cohort have been submitted, publishing the first report version. Drafts and partial submissions are silent.                                                                                                                                                  |
| Your monthly report has been updated        | The report's student                                             | Changed submitted scores, notes, or teacher attribution publish a new complete report version. An administrator's checklist reconciliation can also publish a changed complete version, including withdrawing a previously published report by clearing its checklist. Identical resubmissions are silent.              |
| Homework not completed                      | The affected student                                             | Authorized staff insert an `incomplete` homework record or change its status to `incomplete` for a lesson that is not cancelled.                                                                                                                                                                                        |
| Homework needs improvement                  | The affected student                                             | Authorized staff insert a `poor` homework record or change its status to `poor` for a lesson that is not cancelled.                                                                                                                                                                                                     |
| No homework assigned                        | The affected student                                             | Authorized staff insert a `not_assigned` homework record or change its status to `not_assigned` for a lesson that is not cancelled.                                                                                                                                                                                     |
| Payment coverage ends soon                  | An active student with an active, open enrollment in that cohort | Coverage enters the reminder window: from 09:00 Asia/Dubai seven calendar days before `paid_through`, through the coverage end date. The hourly scheduler checks this window; billing record inserts and coverage-date changes also reconcile immediately. One notice is stored per student, cohort, and coverage date. |

Teacher evaluation requests are sent when a teacher records an exam that requires evaluation,
or enables the requirement for an already recorded exam. The notice opens the matching
course and exam form directly in **Performance & certificates**. The exam card shows a lock
and a prompt while its score and original record link are withheld. Submission unlocks that
exam and resolves its notice. Midterm and final requests are independent.

Score edits do not duplicate requests. Disabling the requirement or removing the exam record
resolves an obsolete notice. Re-enabling an outstanding requirement reuses its notice.
Existing uploaded records remain unlocked and receive no retrospective notifications.
Opted-in devices use the existing push queue; delivery requires the PWA setup described above.
Apply `20261010132545_teacher_evaluation_notifications.sql` after the teacher evaluation
migration, then `20261010134629_anonymous_teacher_evaluations.sql`, and deploy the matching
frontend and push link policy. The evaluation migrations were applied to the hosted database
on 10 October 2026, and the web-push Edge Function link policy was updated. The matching frontend
is available in the [test-student preview](test-student-environment.md); the production website
has not been promoted to that version.

Homework saves with an unchanged status are silent. A changed status resolves the
previous notice for that lesson; `completed` resolves it without creating a notice.
Automatically generated completed homework registers are silent.

Editing an announcement updates its existing notification title without creating a
new notification. Deleting it resolves the existing notice. Its audience cannot be
changed; publish a new announcement to target another audience.

Coverage changes and closed enrollments resolve obsolete payment reminders during
reconciliation. Missing coverage dates do not trigger reminders. Restoring the same
coverage date can reactivate its existing reminder instead of duplicating it.

Read and resolved notices remain in inbox history, but do not contribute to the
unread badge. Paused accounts cannot read their inbox. Staff delivery oversight
shows missing billing dates and scheduler health; these are dashboard diagnostics.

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
