# Portal UX writing audit

14 October 2026 · Yandex UX writing skill · English and Russian

The highest-priority problems concern truthful states and essential instructions: unconditional reassurance on the teacher overview, untranslated cohort-review and exit copy, an incorrect explanation of certificate prerequisites, and password errors that assume the wrong cause. The portal does not need a wholesale change of voice. It needs more precise wording at these decision points.

## Scope and evidence

Reviewed source copy and its callers in the student, teacher, and administrative learning portals; shared sign-in and account settings; cohort setup, scheduling, attendance, homework, reporting, billing, and notifications; certificate controls and public verification. Inventoried 1,726 English message keys with corresponding Russian catalog entries. Findings below are a prioritized review of these flows, not a claim that every string was assessed in every rendered state.

Applied the skill's five principles: understandable wording, honesty, correct language, human conversation, and the reader's interests. The original audit was an editorial source review, not a live-browser or reader study. No production action was taken. Implementation after approval is recorded below. Administrative learning screens intentionally remain English; authored course content and issued certificate documents retain their original language. Those are not localization defects.

Existing localization checks passed: `node --experimental-strip-types --test src/i18n/*.test.ts` — 9 tests. Direct calls to the translation function reproduced `Каждые 5 недели`, `Каждые 21 недели`, and `Открыть уведомления, 3 unread`. Passing catalog checks do not establish that all visible copy, interpolated values, or accessible labels are localized.

The proposed copy below is original adaptation, not a quotation from a Yandex interface. High priority means the text misstates a state, cause, requirement, or important consequence. Medium priority means comprehension, recovery, tone, or language needs improvement.

## High-priority findings

### 1. Teacher overview promises a healthy or completed state without enough evidence

Sources: [overview heading](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/StaffPortal.tsx:462), [empty attention panel](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/StaffPortal.tsx:663), [report-loading error](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/StaffPortal.tsx:453).

**Current:** “Your classes are in good shape. Here’s what needs your attention today.” / “Everything is done.” Russian: “Всё выполнено.”

**Problem:** The heading is unconditional, including when missing attendance or evaluations need attention. The empty panel reflects only the tracked attention categories; it does not establish that all teaching work is complete. Report progress can also fail to load while the panel still presents an empty state.

**Proposed:**

| State | English | Russian |
| --- | --- | --- |
| Heading | Review your classes and tasks that need attention. | Ваши группы и задачи, которые требуют внимания. |
| All tracked categories loaded, none outstanding | No outstanding attendance or evaluations. | Нет незаполненной посещаемости и неотправленных оценок. |
| Report progress failed | Could not check evaluation progress. | Не удалось проверить, какие оценки ещё нужно отправить. |

**Implementation condition:** Gate the empty success state on successful loading of every included category. Keep any supported retry action next to its error. A copy replacement alone does not resolve incomplete data being treated as success.

### 2. Russian cohort setup leaves review details and account-persistence instructions in English

Sources: [setup summary](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/CohortSetup.tsx:471), [timetable review](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/CohortSetup.tsx:1428), [exit explanation](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/CohortSetup.tsx:1775), [exit control](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/CohortSetup.tsx:1780).

**Current:** English `countLabel()` summaries; English weekdays and “Weekly” / “Every 2 weeks”; “Student accounts you created will remain in the directory”; “Continue setup.” These bypass translation in a teacher flow that supports Russian.

**Problem:** Readers need the final teaching plan and the exit consequences to be understandable. In particular, leaving setup does not remove already-created student accounts. That fact must be available in the selected language.

**Proposed Russian:** “Еженедельно”; “Студенты: {count}”; “Преподаватели: {count}”; “Расписания: {count}”; “Созданные учётные записи студентов останутся в списке студентов”; “Продолжить настройку”; “Сохранить и выйти.” Use localized weekdays, not slices of English weekday names.

**Implementation condition:** Translate whole review and exit strings, visible count summaries, and “Setup summary” accessible labels. Preserve the existing distinction between saving a signed-in user's setup and discarding preview work. The account-persistence warning must remain conditional on accounts having been created.

### 3. Certificate empty state invents an assessment prerequisite for every course

Sources: [empty certificate list](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/certificates/CertificatePortal.tsx:735), [courses without grades](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/certificates/CertificatePortal.tsx:524).

**Current:** “No certificates issued yet. The academy issues certificates after reviewing your completed assessments.”

**Problem:** The same portal supports cohorts with scores and exams disabled and says certificates can be issued without grades. The empty state incorrectly makes completed assessments sound like a universal requirement.

**Proposed English:** “No certificates issued yet. Your certificates will appear here when the academy issues them.”

**Proposed Russian:** “Сертификаты пока не выданы. Они появятся здесь, когда академия их выдаст.”

**Reason:** Describes the actual empty state without inventing eligibility conditions or a deadline. Keep “View course progress” as the existing next step. Explain course-specific prerequisites only where they are known.

### 4. Account changes label every password-verification failure as a wrong password

Source: [verification-error mapping](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/context/AuthProvider.tsx:201).

**Current:** “Your current password is incorrect.” / “Текущий пароль неверен.” for any returned verification error.

**Problem:** The caller does not distinguish credential rejection from connectivity, rate limits, or a service failure. The text asserts a cause it has not established and can send readers into unnecessary password recovery.

**Proposed:** Keep the existing incorrect-password message only for a verified credential failure. For an unclassified verification failure: “Could not verify your current password. Try again.” / “Не удалось проверить текущий пароль. Попробуйте ещё раз.” Use a specific wait instruction only if a reliable retry time is available.

**Implementation condition:** Requires error classification as well as copy. Do not replace every failure with another universal diagnosis such as “Check your connection.”

## Medium-priority findings

### 5. Filtered inbox says the reader has read everything; bulk-action scope is implicit

Sources: [empty inbox](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/NotificationCenter.tsx:251), [bulk control](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/NotificationCenter.tsx:198), [mark-read request](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/lib/notifications.ts:70).

**Current:** “You’re all caught up.” / “Вы всё прочитали.” when the current unread query is empty; “Mark all read” beside the type filter.

**Problem:** An empty query can mean no unread notifications of the selected type, while other types still contain unread items. Resolved notifications are excluded too, so an empty unread list does not prove every notification was read. The bulk call receives no filter and acts beyond the current view.

**Proposed:** “No unread notifications of this type.” / “Нет непрочитанных уведомлений этого типа.” For an unfiltered empty unread view: “No unread notifications.” / “Нет непрочитанных уведомлений.” Bulk control: “Mark all notifications as read” / “Отметить все уведомления прочитанными.”

**Reason:** State the scope instead of claiming a reader action. The longer bulk label makes its consequence clear without adding a confirmation step.

### 6. Email-change instructions are unnatural and the success title ignores the completed branch

Sources: [email-change result](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/pwa/AccountSettingsDialog.tsx:42), [email helper](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/pwa/AccountSettingsDialog.tsx:191), [password helper](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/pwa/AccountSettingsDialog.tsx:268).

**Current:** “Complete the confirmation email before using your new address to sign in.” Title always “Email change requested,” including when the new address is already ready. Helpers name “Supabase” and discuss protected account records and profile-data storage.

**Proposed:**

| State | English | Russian |
| --- | --- | --- |
| Confirmation required | Confirm your new email address. Follow the instructions in the confirmation email before signing in with it. | Подтвердите новый адрес. Следуйте инструкциям в письме, прежде чем входить с новым адресом. |
| Address ready | Email address changed. You can now sign in with your new address. | Адрес изменён. Теперь вы можете входить с новым адресом. |
| Before submission | You may need to confirm the change by email. | Возможно, потребуется подтвердить изменение по электронной почте. |

**Reason:** An email is not something readers “complete.” Match the title to the already-available `emailConfirmationRequired` branch. Remove service names and stored-original-login details from the task instructions; they do not tell readers which address to use. For the password helper, the existing “Use a unique password that you don't use on other websites” gives actionable guidance without making a new security claim. Do not promise which mailbox receives confirmation until the configured behavior is verified.

### 7. Recovery copy exposes technical errors and sometimes implies the wrong cause

Sources: [raw refresh detail](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/BackgroundRefreshNotice.tsx:18), [request-error construction](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/lib/request-error.ts:19), [startup recovery](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/routes/portal.tsx:71), [translation fallback](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/i18n/portal-messages.ts:16).

**Current:** Raw error text is passed to `tr(error)`; unknown messages remain verbatim. Request errors can contain a resource prefix and a technical code. Russian startup recovery universally asks readers to connect to the internet.

**Problem:** Readers can encounter technical English within Russian UI. Retryable profile failures do not establish that the internet connection is the cause. Generic detail can also duplicate the headline instead of giving a usable next step.

**Proposed refresh:** “Could not refresh this information. It may be out of date. Try again.” / “Не удалось обновить данные. Они могут быть неактуальны. Попробуйте ещё раз.” Keep the existing retry control.

**Proposed account startup:** “Could not load your account. Try again or sign in another way.” / “Не удалось загрузить учётную запись. Попробуйте ещё раз или войдите другим способом.” Both actions already exist.

**Implementation condition:** Map known failures to complete localized messages; retain necessary technical detail in a separate diagnostic detail rather than relying on arbitrary error text as the explanation. Do not promise that unsaved edits or payments are safe without verifying the specific failure state. Preserve the payment flow's existing distinction between a saved payment and an uncertain result.

### 8. Homework labels judge the learner and the introduction hides the useful task

Sources: [homework status labels](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/HomeworkTracker.tsx:46), [student introduction](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/HomeworkTracker.tsx:393), [report legend](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/MonthlyReports.tsx:237).

**Current:** “Completed poorly” / “Poor”; “Выполнено плохо” / “Плохо.” Introduction: “Nothing to upload or hunt for. This is your lesson-by-lesson completion record.”

**Proposed labels:** “Completed · Below expectations” / “Below expectations”; “Выполнено · Ниже требований” / “Ниже требований.”

**Proposed introduction:** “View homework completion for each lesson. Select a date to see the details.” / “Проверьте выполнение домашних заданий по занятиям. Выберите дату, чтобы посмотреть подробности.”

**Reason:** Keep the distinction between incomplete work and completed work below the expected standard; describe the work rather than scolding the student. Do not use “Needs revision” unless students can actually revise work and that is what this status means. Preserve the stored `poor` enum and its scoring behavior; change presentation consistently across the tracker, chart, and report legend.

### 9. Recurrence wording breaks Russian number agreement

Sources: [shared timetable pattern](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/TimetableSummary.tsx:41), [repeat selector](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/CohortSchedule.tsx:388), [translation](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/i18n/portal/ru.ts:794).

**Current:** “Каждые {value0} недели.” Reproduced “Каждые 5 недели” and “Каждые 21 недели.”

**Proposed:** Keep “Еженедельно” for weekly lessons. For other intervals use a standalone noun phrase such as “Интервал: {weeks}”, with the existing plural-aware count: “Интервал: 2 недели”, “Интервал: 5 недель”, “Интервал: 21 неделя.” English can retain “Every {count} weeks.”

**Reason:** Whole-number recurrence intervals are supported beyond two weeks. Correct agreement must be checked in the rendered phrase, not merely in the standalone count utility. If retaining the sentence “Раз в …”, provide the appropriate accusative noun forms instead of mechanically inserting the current count output.

### 10. Notification screen-reader label mixes Russian with English

Source: [notification button accessible label](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/NotificationCenter.tsx:71).

**Current rendered label:** “Открыть уведомления, 3 unread.” The suffix is assembled in English before interpolation.

**Proposed:** “Open notifications. Unread: {count}.” / “Открыть уведомления. Непрочитанных: {count}.” With zero unread items, retain “Open notifications” / “Открыть уведомления.”

**Reason:** Accessible text is interface copy too. Translate the complete label and format the count for the effective locale.

### 11. Sentence fragments make Russian instructions grammatically awkward

Sources: [recurring-lesson explanation](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/CohortSchedule.tsx:263), [teacher-rate helper](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/PaymentsWorkspace.tsx:133), [financial-impact explanation](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/CohortSchedule.tsx:487).

**Current:** “Dates refer to this series’ original” + weekday + “occurrences…”; “Set” + teacher name + “’s hourly rate independently…”; amounts inserted between separate translated billing fragments. The teacher helper assembles the Russian infinitive “Задать” with a name and an em-dash fragment; the scheduling helper cannot inflect the weekday naturally.

**Proposed teacher helper:** “Set hourly rates for {teacher} in each cohort and manage the next pay cycle.” / “Настройте ставки за час для преподавателя {teacher} в каждой группе и следующий цикл выплат.”

**Proposed schedule helper:** “Original weekday: {weekday}. Changing the weekday keeps each lesson in its original Monday–Sunday week.” / “Исходный день недели: {weekday}. При смене дня каждое занятие остаётся в своей исходной неделе — с понедельника по воскресенье.” Retain the separate conditional sentence that the previous plan resumes after the ending date.

**Reason:** Translate whole sentences with meaningful placeholders. For financial impacts, keep charges, allocated payments, currencies, and the existing limitation that these are not a forecast of the new balance. Handle unpriced amounts as a complete localized state; do not insert the raw English word `unpriced`.

### 12. Cancellation says “existing rules” instead of explaining the next decision

Source: [cancellation explanation](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/LessonChangeFields.tsx:120).

**Current:** “The lesson stays in your history as cancelled. No replacement will be added. Billing and teacher pay follow the existing rules.”

**Problem:** The first two consequences are clear; the financial sentence asks readers to understand an unspecified rule. At this point they need to know where to check the effect before committing.

**Proposed English:** “The lesson will remain in your history as cancelled. No replacement will be added. Review the effects on student charges and teacher earnings before saving.”

**Proposed Russian:** “Занятие останется в истории как отменённое. Замена не будет добавлена. Перед сохранением проверьте изменения начислений студентам и заработка преподавателей.”

**Implementation condition:** This wording requires the following review to show those effects for every caller of the shared component. Verify that review first. If it lacks the information, add the real amounts or a precise, supported policy explanation. Do not promise a refund or zero teacher pay: the outcome depends on the applicable terms.

### 13. Report controls use internal reconciliation language and understate possible publication

Sources: [report-subject control](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/MonthlyEvaluations.tsx:448), [dialog explanation](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/MonthlyEvaluations.tsx:465), [save control](/Users/aroslavdolzenkov/Downloads/aura-university-sol/src/components/portal/MonthlyEvaluations.tsx:524).

**Current:** “Reconcile subjects”; “Reconcile required subjects”; “Save checklist and check publication.” Success toast: “Report checklist reconciled,” bypassing `tr()`.

**Proposed:** “Change report subjects” / “Изменить предметы отчёта”; “Choose required report subjects” / “Выберите обязательные предметы отчёта”; “Save report subjects” / “Сохранить предметы отчёта.” Keep a prominent condition next to the action: “If every selected subject has been submitted, saving will publish the report or a new version.” / “Если оценки по всем выбранным предметам отправлены, после сохранения будет опубликован отчёт или его новая версия.” Success: “Report subjects saved” / “Предметы отчёта сохранены.”

**Reason:** Readers are choosing report subjects, not reconciling an internal checklist. Preserve the existing warning that selecting no subjects can publish a version withdrawing scores. Claim publication in the success state only if the result confirms it. Where a known result is available, use the corresponding specific save-and-publish label.

## Further editorial improvements

These are lower priority than the state and consequence fixes above.

| Current | Proposed | Reason |
| --- | --- | --- |
| Here’s everything you need for a confident week. | View your next lesson, progress, and updates. / Ближайшее занятие, успеваемость и объявления. | Makes the overview useful without promising completeness or confidence. |
| Nothing to upload or hunt for. | Use the homework introduction in finding 8. | Explains the available task instead of referring to an unrequested alternative. |
| Live sign-in will be available after a Supabase project is connected. | Sign-in is not available yet. You can explore the preview portal. / Вход пока недоступен. Вы можете посмотреть демонстрационный портал. | End users do not need deployment terminology. Preserve technical setup instructions in developer documentation. |
| Choose which sign-in credential you want to change. | Choose what to change: email address or password. / Выберите, что изменить: адрес электронной почты или пароль. | Names the two actual choices. |
| Learning center → Учебный портал, but startup/install copy → учебный центр | Use Учебный портал consistently for the interface destination. | The same destination should have a stable name across login, startup, and settings. |

Suggested terminology: **lesson / занятие** for one scheduled event; **cohort / группа** for an enrolled group and its plan; **course / курс** only when it denotes a distinct course concept. Verify the distinction in each caller before changing “class,” which currently overlaps with both lessons and groups. Use **monthly classwork scores / ежемесячные оценки за работу на занятиях** and **teacher feedback / отзыв о преподавателе** to distinguish student grading from the student-to-teacher questionnaire. Use **certificates / сертификаты** for the destination; “Certificate portal” adds little to a navigation label. Keep “record payment” distinct from an online payment action.

## Wording and distinctions to preserve

- Draft and submission states are separate: “Draft saved,” “Draft — not submitted,” and “Evaluation submitted.” Keep this distinction when shortening.
- Public record requests say the academy will review a request and explain that changing a staff status does not send email or grant file access. Do not turn receipt into fulfillment.
- Destructive account, cohort, and certificate dialogs name the data removed, what remains, and whether deletion can be undone. Standardizing “erase” to “delete permanently” must not shorten away those consequences.
- Sign-in-link dialogs explain one-time use, expiry, replacement, account switching, and who can use a shared link. Keep those conditions near the action.
- The evaluation privacy text explains who can see answers, that names and student IDs are omitted from responses and exports, and why free-text answers should avoid identifying details. Preserve the specific explanation; this audit did not revalidate production anonymity or access controls.
- Billing distinguishes payments recorded, credit, covered lessons, and payments whose result still needs confirmation. Active student billing explains shared funds across courses in the same currency. Older catalog entries saying credit stays within a cohort had no matching active caller in the inspected screens; treat those as cleanup candidates, not evidence of a live contradiction.

## Suggested implementation order and validation

1. Fix the four high-priority issues and the filtered notification state. These need state or error handling alongside wording.
2. Localize all cohort-review/exit text and notification accessible labels. Repair recurrence grammar and replace fragmented sentences with whole messages.
3. Apply the account, homework, cancellation, and reporting rewrites; then unify recurring terminology and trim generic introductions.

Preserve localization keys or update each caller and both catalogs together. Keep named placeholders, authored content, stored enums, privacy conditions, currency distinctions, and irreversible-action consequences intact.

For implementation QA, exercise: missing report-progress data; no outstanding tasks; unread type filters with unread items elsewhere; Russian cohort review and exit after creating an account; certificate flows with grading disabled; pending and immediately completed email changes; credential, connectivity, and rate-limit failures; recurrence intervals 1, 2, 5, 11, 21, and 52; localized accessible labels; cancellation financial review; and report publication or withdrawal after subject changes. Reuse existing i18n and portal-browser checks, extending them only for these meaningful gaps. Do not interpret catalog parity as proof of good writing or reader comprehension.

## Implementation after approval

Implemented the 13 prioritized findings in the local source, including the state and error handling needed to support truthful copy. English lookup keys remain stable where existing copy was revised. New instructions use complete messages with named placeholders in both languages. Russian cohort setup now translates review details, payment instructions, count summaries, accessible labels, and the warning that created student accounts remain after leaving setup. Homework status enums, scoring rules, financial commands, and permission checks are preserved.

The cancellation review needed a role-specific adjustment: the server intentionally omits financial details from teachers' existing-cohort previews. Administrator lesson reviews now display the returned student charges, balances, and teacher earnings before saving. Teacher and legacy previews explicitly say that financial amounts are unavailable and ask the reader to check payment terms; they do not imply that amounts can be reviewed on that screen. No financial access was expanded.

Regression coverage includes Russian recurrence intervals 1, 2, 5, 11, 21, and 52; known versus unknown technical errors; invalid credentials versus service failures and rate limits; delayed/failed report loading and retry; empty filtered notifications with unread items elsewhere; the scope of marking all notifications read; both email-change outcomes; Russian cohort review and exit after account creation; and administrator cancellation review before applying. Browser fixtures use synthetic sessions and intercept backend requests. They do not modify live academy records.

Validation: 457 unit tests passed; TypeScript passed; targeted source lint had no errors (two existing Fast Refresh warnings); production build passed; learning portal, teacher cohort, certificate/public verification, English/Russian writing, and administrator financial-review browser checks passed. Mobile screenshots were inspected for the revised review copy. The build retains its existing large-chunk advisory. These checks verify implementation and layout; they do not replace comprehension testing with readers.
