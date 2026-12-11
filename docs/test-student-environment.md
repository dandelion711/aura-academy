# Test student environment

Prepared on 10 October 2026 for **test.student@aura.academy**. The preview frontend was refreshed
to the current `main` on 11 December 2026 with
`wrangler versions upload --preview-alias test-student` (production traffic is unchanged).

[Open the test preview](https://test-student-aura-academy.yaroslav-dolzhenkov.workers.dev/login)
and sign in with the account's existing password. The password and sign-in settings were not changed.
This preview contains the current teacher evaluation feature. It uses the hosted database with
seven synthetic courses for this account; it is not a separate database. The production website
was not promoted to this preview version.

## Courses and expected results

| Course                                        | What to test                                                                                                                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TEST 01 · Midterm evaluation required         | A pending notification opens the midterm form. The midterm score and record link are locked. Submitting reveals **0**, a valid exam score. The final score **87** is already visible. |
| TEST 02 · Final evaluation required           | A pending notification opens the final form. Midterm **78** is visible; final **88** unlocks after its own evaluation.                                                                |
| TEST 03 · No exam records yet                 | Exam boxes show **No records yet**. Use this course to record fresh exams from the teacher account and test the default switches and notices.                                         |
| TEST 04 · Administrator-approved waiver       | Midterm **75** and final **90** are visible without an evaluation. A synthetic approval attestation is recorded.                                                                      |
| TEST 05 · Existing records unlocked           | Midterm **81** and final **92** emulate previously uploaded records. There is no retrospective evaluation lock or request.                                                            |
| TEST 06 · Completed evaluations & certificate | Both evaluations are complete, midterm **80** and final **90** are visible, and an active sample certificate is available.                                                            |
| TEST 07 · Revoked certificate                 | A revoked sample certificate remains verifiable with its revocation status.                                                                                                           |

Only this test student is enrolled in these courses. Their subject is **TEST Chinese language**.
All uploaded record links point to a public dummy PDF. Certificates and receipt descriptions
are labeled as samples or tests.

## Student checklist

1. Open the notification bell. Follow each teacher evaluation request to its matching course and exam.
2. Open **Performance & certificates** and the certificate portal's course progress. Confirm that
   each required exam shows a lock and a form prompt, while other exam results remain visible.
3. Before entering answers, confirm that the form explains anonymity and administrator-only access.
   Switch the UI between English and Russian to check the translated form.
4. Try leaving a required score blank, entering a decimal, and exceeding its allowed range.
   The four required scores accept integers in **0–20, 0–20, 0–40, 0–20**, with gray range guidance.
   Both written questions are optional.
5. Submit TEST 01's midterm evaluation. Confirm that the score **0** and original record link appear
   and the notification resolves. Complete TEST 02's final independently.
6. Check TEST 03's empty exam boxes and TEST 04/05's unlocked records.
7. View TEST 06's certificate and download its PDF. Check the certificate serial on this preview:
   [IT-ZHO-11440](https://test-student-aura-academy.yaroslav-dolzhenkov.workers.dev/verify/IT-ZHO-11440).
   Check the revoked sample:
   [NS-ZHO-30664](https://test-student-aura-academy.yaroslav-dolzhenkov.workers.dev/verify/NS-ZHO-30664).
   The PDF QR code uses the application's configured canonical website, so use these preview links
   to test the current frontend.

TEST 01 also includes September's monthly report, four attendance examples (present, late,
absent and excused), homework examples with pending notices, and a synthetic **USD 50** receipt
against **USD 10 per lesson** tuition. These are display fixtures; no payment was collected.
Other test courses have zero tuition and all test teaching pay rates are zero.

## Teacher checklist

Sign in on the same preview as **yaroslav.dolzhenkov@icloud.com** and select only a **TEST** course.

1. In TEST 03, enter a midterm score or original record link. The evaluation requirement starts on.
   Save, then sign in as the student to check the new request and lock.
2. Disable the midterm requirement. Confirm that the administrator approval warning and required
   attestation appear. Use this only for synthetic test records with administrator approval.
3. Record a final exam. Its evaluation requirement starts off. Enable it to request another
   evaluation and verify the final's separate notification and lock.
4. After student submission, check completion status. Teachers must not be able to view answers
   or the administrator evaluation export.

For optional device push, enable notifications in the student's settings **before** creating a
fresh request in TEST 03. The pre-seeded in-app notices do not retroactively push to a device
that was registered afterward. Use the in-app bell to test those notices.

## Administrator checklist

Sign in on the same preview as **admin@aura.university**.

1. In the certificate portal, open **Teacher evaluations** and filter to TEST 06. Its two seed
   responses are **01-2CT8O** and **02-2CT8O**, dated **2026-10-10**, for midterm and final.
2. Export CSV. Check the ID, date, course, exam, four scores and two optional answers. Student
   names, emails and account IDs must be absent. New answers from TEST 01/02 appear in their
   respective course filters with that course's own stable five-character code.
3. Use TEST 03 to test assessment editing and certificate issuance. A certificate must not be
   issued while a required evaluation is pending.
4. The active sample's public verification page offers an examination-paper request form.
   If testing it, use a TEST requester and **test.student@aura.academy**. Review only the resulting
   TEST request in the administrator portal. The revoked sample has no request form.
5. Use only TEST courses when experimenting with attendance, homework, billing, reports,
   certificates, notices or course management. A schoolwide announcement targets real users;
   select a TEST course for a test announcement.

## Setup and validation

The evaluation migrations were applied to the hosted project, and the web-push link policy
was updated. The Cloudflare frontend is a version preview; the production deployment history
was unchanged. Database checks compared records for all other students across 18 existing
student-related tables before and after setup and found no changes.

The fixture generator produces SQL without connecting to a database:

```sh
node --experimental-strip-types scripts/prepare-test-student.mjs
node scripts/test-test-student.mjs
```

The second command validates the fixture in a disposable local database, including an unrelated
student whose data must remain unchanged. The hosted checks also verified student answer access
is denied, administrator access is permitted, and submitting a valid evaluation unlocks the exam.
That submission check was rolled back so the forms remain pending for manual testing. The preview
sign-in page and both sample certificate verification pages were checked in a browser.

Do not rerun `supabase/fixtures/testing/test-student-setup.sql` against the hosted database.
The setup intentionally refuses to overwrite existing TEST courses, preserving manual testing
progress. A future reset should target this test account and these TEST courses explicitly.
