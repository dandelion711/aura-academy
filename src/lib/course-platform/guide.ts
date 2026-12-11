import { operations, type Field } from "./forms.ts";

export type GuideSection = { title: string; paragraphs?: string[]; steps?: string[] };
export type GuideArticle = {
  id: string;
  title: string;
  category: string;
  summary: string;
  example?: string;
  notes?: string[];
  sections?: GuideSection[];
  fields?: {
    key: string;
    label: string;
    description: string;
    optional: boolean;
    checkbox?: boolean;
    defaultValue?: string;
    choices?: string[];
  }[];
};
type ActionHelp = { example: string; notes?: string[]; fields?: Record<string, string> };

const common: Record<string, string> = {
  languageCode:
    "Choose the language students study. Guided cohort creation requires an explicit choice. The saved language appears in course progress and prefills certificate issuance; changing it does not change the document's English wording or student prices.",
  name: "The name displayed in cohort lists and the timetable. Use a name that distinguishes this cohort from older groups.",
  start:
    "The first date on which regular teaching can occur. This does not itself create a lesson; the weekly timetable determines teaching days.",
  end: "The last date allowed for regular teaching. Leave blank for an open-ended plan or a lesson/minute target without a fixed cutoff. Check exceptions and purchased charges in the preview when shortening a course.",
  timezone:
    "Choose a named timezone from the list, for example Asia/Dubai or Europe/Berlin. Your device timezone is identified automatically and is the starting default for new cohorts. Existing cohorts retain their agreed timezone. Every timetable, lesson and teaching date uses this one cohort timezone. Students see the stored meeting timestamp in their own viewing timezone.",
  from: "The first date this change applies, included in the new period. Check it explicitly: forms often start with today’s date. A past date triggers a historical-correction warning during combined review.",
  until:
    "The final included date of this period. Leave blank for no specified end. It is not the first day after the change ends.",
  subjectId:
    "The subject taught in the selected cohort. Create the subject first if it is missing from this list.",
  studentId:
    "The existing student whose participation or account you are changing. This selects an existing profile; it does not create a login.",
  teacherId:
    "The existing teacher whose compensation is being configured in this cohort. Assign this teacher to lessons separately.",
  date: "The local date of the lesson. Review the resulting time, eligibility and charges if the date changes.",
  time: "The lesson’s local start time in its timezone. For example, 14:30 means 2:30 PM. It is not a UTC time.",
  minutes:
    "Planned duration in whole minutes, from 15 to 1440, for example 60. This affects the lesson end time, conflicts, duration targets and hourly pricing.",
  teachers:
    "Select every teacher assigned to this meeting or weekly series. Multiple selections are supported. Leaving it empty leaves the lesson unassigned; it does not add a teacher automatically. Each teacher needs a compensation rate to generate earnings.",
  resourceId:
    "The room or shared online resource reserved for teaching. Leave blank for no reservation. Capacity and preparation buffers are checked when a resource is assigned.",
  currency:
    "The currency code, for example EUR, AED or USD. Enter money in ordinary units (5 means €5 for EUR). Accounts remain separate by currency; changing this field does not exchange existing money.",
  amount:
    "The monetary amount in ordinary currency units, for example 5 or 12.50. Use the currency shown or inherited from the selected record; do not enter cents.",
  toCourseId:
    "The destination cohort for the same student. It must differ from the currently selected source cohort.",
  units:
    "Number of lessons in one package; use a positive whole number. Relevant to package pricing only. Leave the default 1 for other purchase models.",
  reference:
    "A traceable payment, invoice or agreement reference. Use the bank/provider reference or your document number; this is a record, not a payment instruction.",
  payer:
    "Who actually paid, or a useful payer reference. This may be a parent or sponsor and need not match the student’s name.",
  allocations:
    "Use Add allocation to add a row. In each row select Allocation student (beneficiary), Allocation cohort (account) and Allocation amount (ordinary money units). Every row uses the receipt currency and the rows must add up to the total. There is currently no remove-row button; cancel and reopen the action to rebuild an incorrect row list.",
};
const purchaseModel =
  "lesson: one charge per purchased lesson. hour: price per 60 minutes, scaled by planned duration. course: one purchase covering the lessons under this tuition version. package: one purchase per group of N lessons; a final partial package still uses the package price. month: one calendar-month subscription for the whole cohort, including months with no lessons. A participating part of a month is charged in full; proration requires an explicit adjustment.";
const correctionFields = {
  id: "Select the original settled receipt. Pending or failed receipts cannot be refunded, reversed or charged back.",
  amount:
    "Positive amount being corrected, in the original receipt’s currency. It cannot exceed the uncorrected remainder of that receipt.",
  allocations:
    common.allocations +
    " Required for a shared receipt: identify the original accounts being corrected. Each correction must fit the remaining amount allocated to that account. Leave blank for a single-account receipt.",
};
const earningId =
  "Choose the teacher’s earning for the correct lesson and cohort. Money fields inherit this earning’s currency.";
const lessonId =
  "Choose the existing lesson in this cohort, checking its date, local time, subject and status. The change follows this lesson’s identity.";

export const actionHelp: Record<string, ActionHelp> = {
  "course.create": {
    example:
      "Start a new beginner Mandarin group without exposing an unfinished timetable to students.",
    fields: {
      subjectNames:
        "In guided setup, enter a subject in each timetable, for example 精读 or Conversation. Reusing a subject name groups its lessons in the same cohort.",
    },
    notes: [
      "New cohort and the Create cohort action both open guided setup: Details → Timetables → Students → Payments → Review. Review the full plan and save it once, either active or as a draft.",
      "New student accounts are saved when you choose Create account & add. They remain in the directory if you leave setup. Enrollment, tuition, receipts and teacher rates are saved together with the cohort after review.",
    ],
  },
  "course.edit": {
    example:
      "Change an open-ended course into a 36-lesson course, or extend its regular teaching end date.",
    fields: {
      endRule:
        "date: use the regular teaching end date (or a rolling forecast if blank). sessions: aim for a number of non-cancelled teaching meetings. minutes: aim for a total number of planned teaching minutes. Cancelled meetings do not count toward the target.",
      target:
        "The total sessions or minutes for the chosen finish rule; for example 36 with sessions, or 2160 with minutes. For minute targets, actual minutes on confirmed/exceptional delivery can count instead of planned minutes. It is not the number of additional lessons. It is ignored for date-based courses. A finite end date can prevent the timetable from reaching the target and cause review to reject it. Minute targets may shorten the final generated lesson; the remainder must be at least 15 minutes.",
      payExcusedStudents:
        "Unchecked (default): reduce teacher compensation by the proportion of enrolled, unpaused students marked excused. Checked: retain full teacher compensation. This policy is captured when attendance is saved; changing it does not rewrite previous payroll. Recorded payouts remain in history and any overpayment is shown for recovery.",
      dueDays:
        "A whole number from 0 to 365: how many days before a charge’s teaching/period date payment is due. 0 means on that date; 7 means one week before. This changes due dates, not prices. Invoiced charges preserve their due dates.",
      level:
        "Optional cohort level, such as A1 or Intermediate. Descriptive metadata; it does not change eligibility or pricing.",
      color:
        "Optional visual identifier written as a hex color, for example #0369A1. It does not affect scheduling or billing.",
    },
    notes: [
      "Changing the beginning date extends or trims opening timetable, recurrence-anchor, enrollment, tuition and teacher-rate rules together. Later dated revisions and late joins keep their dates; the cohort beginning still limits lesson generation. Changes affecting past dates require historical review. Delivered lessons, settled receipts and closed financial periods remain protected. Shortening the timetable is not a refund instruction.",
    ],
  },
  "course.managers": {
    example: "Let a senior teacher manage a cohort without adding them to its teaching timetable.",
    fields: {
      teacherIds:
        "Select active teacher accounts that should manage this cohort. This is independent of teaching assignments. Leave the selection empty to revoke assigned managers; the creator retains access.",
    },
    notes: [
      "Only administrators can grant or revoke cohort management. Teaching a lesson does not grant management access, and managing a cohort does not grant permission to teach its lessons.",
      "Teachers can set initial tuition, discounts, received payments, and their teaching rates when creating a cohort. Later payment changes remain administrator-only.",
    ],
  },
  "course.status": {
    example:
      "Publish a configured draft, mark a taught cohort as finished for wrap-up, then archive it when administration is complete.",
    fields: {
      status:
        "active: publish a draft or reopen a finished or archived cohort. finished: teaching has ended; hide from active lists, stop lesson generation and uncommitted future monthly forecasts, and retain history and final payment access. archived: put the cohort away and disable teacher payment collection. Published cohorts cannot return to draft.",
    },
    notes: [
      "Resolve all upcoming and ongoing lessons before finishing. Unused past scheduled and cancelled lessons, their empty homework slots and tuition/payroll forecasts move to private deprecated storage. They are preserved for backend recovery and are not loaded by the website. Lessons with saved learning evidence, agreed adjustments, payouts or closed-period charges remain available. Attendance, reports, certificates, receipts and audit history remain. Reopening does not automatically restore deprecated records. Teachers can complete attendance and collect final payments, but new enrollment and timetable changes require reopening. Neither finishing nor archiving refunds money or forgives debt. Reopening can generate future lessons and monthly charges; review the calendar and balances.",
    ],
  },
  "course.clone": {
    example: "Reuse last term’s teaching configuration for a new intake.",
    fields: {
      name: "A distinct name for the new draft cohort.",
      start:
        "The new beginning date. Existing timetable dates and cohort tuition dates shift by the difference from the source start date.",
    },
    notes: [
      "Copies cohort details, weekly plans and cohort-level tuition. It does not copy student enrollments, receipts, attendance or teacher compensation rates. Check weekdays, temporary versions and teacher/resource assignments before publishing.",
    ],
  },
  "plan.set": {
    example:
      "Move Friday lessons from 12:00 to 14:30 beginning August 18, then add a separate Tuesday 16:00 series.",
    fields: {
      series:
        "Select an existing series to change it. Blank creates an additional independent series. Different start times need separate series. The form may preselect a current series: clear it deliberately when adding another weekly lesson.",
      days: "Select the teaching weekdays (Sun through Sat). Every checked day in this series uses the same local time, duration, teachers and subject.",
      every:
        "Repeat every N weeks: 1 is weekly, 2 is fortnightly. Use a whole number from 1 to 52.",
      anchor:
        "A date in an active recurrence week. With every 2 weeks, this selects which alternating weeks run. Choose a date in the intended first teaching week; it does not create an extra meeting.",
      temporary:
        "Checked: override an existing series for a bounded period and then return to its baseline. A Last included date is required. Overlapping temporary overrides in the same series are rejected.",
      paused:
        "Checked: this plan version generates no regular lessons during its period. Use a temporary override on an existing series for a holiday pause that automatically ends.",
    },
    notes: [
      "Use the effective date of the new pattern, even if that day is not one of the selected weekdays. Individually edited lessons are exceptions; inspect them separately. Set tuition and teacher rates from matching dates where appropriate.",
    ],
  },
  "plan.remove": {
    example: "Remove an accidentally scheduled future version before it begins.",
    fields: {
      id: "Choose the exact plan version by its dates, time and temporary marker. This removes a version, not the whole cohort or every version of the series.",
    },
    notes: [
      "Removing a version does not necessarily restore a baseline period that was previously shortened. Review gaps; use Add or change weekly timetable to explicitly restore the intended period.",
    ],
  },
  "session.add": {
    example: "Add a one-off exam review that is not part of the weekly pattern.",
    notes: [
      "This creates an independent teaching meeting and may create another purchase. Use Cancel and arrange a makeup when fulfilling an existing purchased lesson instead.",
    ],
  },
  "session.edit": {
    example:
      "Move one Friday meeting to Saturday without creating a second purchase, or assign a substitute for one lesson.",
    fields: {
      id: lessonId,
      offsetMinutes:
        "Only needed when daylight-saving rollback repeats a local time. Supply the intended UTC offset in minutes (for example 120 for UTC+02:00). Leave blank for an ordinary unambiguous time. Nonexistent local times must be changed.",
      teacherMinutes:
        "A separate minutes field appears for each selected teacher. It represents that teacher’s participation and affects hourly compensation. Each value is between 0 and the meeting duration. Two co-teachers may each teach the full duration; their totals need not add up to one meeting.",
    },
    notes: [
      "The lesson becomes an exception to the weekly plan. Previously committed prices and earnings are not silently repriced by moving the lesson or changing its duration; use explicit adjustments when required.",
    ],
  },
  "session.outcome": {
    example:
      "Cancel for a school closure with no student charge, while still compensating the teacher; or confirm a lesson actually took place.",
    fields: {
      id: lessonId,
      status:
        "delivered: confirm actual delivery. cancelled: retain the meeting as a cancellation. planned: restore a meeting or undo a delivery confirmation, subject to history protections.",
      studentCharge:
        "Checked: keep this meeting chargeable to eligible students. Unchecked: release its lesson-linked charge eligibility. This is independent of teacher pay. The form starts checked even when you choose cancelled; explicitly uncheck it for a free cancellation.",
      teacherPay:
        "Checked: retain teacher compensation eligibility. Unchecked: stop uncommitted compensation for this meeting. This also starts checked; changing the outcome does not toggle it. Already earned/agreed compensation needs an explicit earning adjustment.",
      actualMinutes:
        "Optional actual delivered whole minutes, from 0 to the planned duration. Used for hourly teacher compensation unless individual teaching participation is supplied. It does not automatically change a committed student price. Leave blank to use planned duration.",
    },
    notes: [
      "Cancelling one lesson does not prorate a calendar-month subscription. Restoring a lesson cancels its undelivered replacement descendants to avoid double delivery. If a replacement was delivered, correct that delivery first.",
    ],
  },
  "session.replace": {
    example:
      "Cancel a class because the teacher is ill and schedule the same purchased lesson next week.",
    fields: {
      id: lessonId,
      payOriginalTeacher:
        "Checked: also keep the original teacher payable for the cancelled meeting. The replacement teacher is paid under the replacement’s own rules. Unchecked: do not retain uncommitted original compensation.",
    },
    notes: [
      "The makeup fulfills the original purchase instead of automatically selling another lesson. Select replacement teachers explicitly. Review both teacher cost entries and any already agreed earnings.",
    ],
  },
  "session.split": {
    example: "Deliver one purchased 60-minute lesson as two 30-minute meetings.",
    fields: {
      id: lessonId,
      firstDate: "Local date for the first replacement meeting.",
      firstTime: "Local start time for the first replacement meeting in the cohort timezone.",
      firstMinutes:
        "Duration of the first meeting. Both positive durations must add up to the original planned duration.",
      secondDate: "Local date for the second replacement meeting.",
      secondTime: "Local start time for the second replacement meeting in the cohort timezone.",
      secondMinutes:
        "Duration of the second meeting. For a 60-minute original and a 30-minute first part, enter 30.",
    },
    notes: [
      "Only an undelivered lesson can be split. Both meetings share the original purchase. Per-meeting teacher minimums or fees can make compensation differ from the original single meeting; inspect the preview.",
    ],
  },
  "session.merge": {
    example: "Teach two purchased 30-minute lessons in one 60-minute meeting.",
    fields: {
      ids: "Select the original lessons to combine. They must be distinct, undelivered lessons in this cohort. Select at least two; combining different subjects does not preserve separate subject labels on the new meeting. The new meeting uses their combined duration and inherits the first selected lesson’s subject, teachers and resource, and uses the cohort timezone. Edit the resulting meeting if those assignments need to change.",
    },
    notes: [
      "This combines delivery, not the original purchased obligations. Review enrollment on the new date, teacher assignments, room conflicts and compensation.",
    ],
  },
  "enrollment.set": {
    example:
      "Enroll a new student from the first day, record a late join, or set a future withdrawal date.",
    fields: {
      id: "Blank creates an enrollment; selecting an existing enrollment edits its dates and retains its identity. Do not add a duplicate to change an existing student’s dates.",
    },
    notes: [
      "Enrollment determines participation on actual lesson dates. This does not create a student account or payment. Existing pauses are retained and must still fit within the new dates.",
    ],
  },
  "enrollment.pause": {
    example: "Pause one student for a two-week holiday while the rest of the cohort continues.",
    fields: {
      id: "Choose the student’s enrollment in this cohort.",
      from: "First non-participating date, included in the pause.",
      until:
        "Last non-participating date. Leave blank for an indefinite pause only when the enrollment allows it.",
    },
    notes: [
      "The pause must fit inside enrollment and cannot overlap another pause. Future lesson charges follow participation. A partial-month pause does not reduce a monthly fee; a full-month pause removes that month’s eligibility.",
    ],
  },
  "enrollment.resume": {
    example: "A student returns earlier than expected from a pause.",
    fields: {
      id: "Choose the student’s paused enrollment in the currently selected cohort.",
      from: "The first participating date after the pause. It must fall within an existing pause. Resuming on the pause’s first day removes that pause.",
    },
  },
  "session.attendance": {
    example:
      "Record a student’s absence, or excuse that student without cancelling the class for everyone.",
    fields: {
      id: lessonId,
      status:
        "present: attended and normally chargeable. late: attended late and normally chargeable. absent: did not attend but remains normally chargeable. excused: release this student’s lesson-linked charge eligibility. Teacher compensation is reduced proportionally unless the cohort keeps full pay.",
    },
    notes: [
      "Select a student enrolled and not paused on the lesson date. Recording attendance for every enrolled, unpaused student automatically confirms delivery for the lesson. An excusal does not automatically prorate a subscription or a purchase still covering other meetings. Teachers can record attendance only for their assigned lessons and cannot override financial policy.",
    ],
  },
  "course.subject": {
    example:
      "Rename Reading to Intensive Reading while keeping history, or stop future classes for a retired subject.",
    fields: {
      id: "Select a subject to rename or retire. Leave blank to add a new subject.",
      name: "Required when adding or renaming. Not needed when retiring the future timetable.",
      remove:
        "Checked: stop this subject’s regular timetable from Effective from. The subject and its history remain. Unchecked: add or rename the subject.",
      from: "Required when retiring: the first date on which this subject’s regular timetable should stop. Not used for a rename.",
    },
    notes: [
      "Individual lesson exceptions should be reviewed separately. A subject rename does not create a new billing agreement.",
    ],
  },
  "balance.opening": {
    example: "Import a €50 credit remaining in the old system, or an unpaid opening debt.",
    fields: {
      debt: "Unchecked: available opening credit. Checked: outstanding opening debt. Enter a positive amount for either; this checkbox determines the direction.",
      provenance:
        "Required source document or migration reference explaining where the opening amount came from.",
    },
    notes: [
      "Use once for an account’s carryover, not for a newly received payment. It remains distinct from a receipt in history, although the current Received summary includes net settled opening entries too.",
    ],
  },
  "enrollment.transfer": {
    example:
      "Move a student to a more advanced group on September 1 and move €30 of available credit with them.",
    fields: {
      from: "First date of participation in the destination. Source participation ends before this date.",
      until: "Last included date in the destination, or blank for ongoing participation.",
      amount:
        "Available source credit to transfer in the specified currency. Enter 0 to transfer participation only; money remains in the source account.",
    },
    notes: [
      "This changes participation and optionally moves available credit atomically. It does not copy the student’s special price into the destination; review destination tuition. Previously agreed charges remain subject to history rules.",
    ],
  },
  "tuition.set": {
    example:
      "Set the cohort default to €5 per lesson, then add a dated €4 student override for a scholarship.",
    fields: {
      studentId:
        "Blank: applies to the cohort’s students by default. Selected student: that student’s override.",
      subjectId:
        "Blank: whole-cohort scope. Selected subject: only that subject’s lesson purchases. Monthly subscriptions cannot be subject-specific or overlap subject-specific tuition.",
      basis: purchaseModel,
      amount:
        "Full cohort price for one selected purchase unit. Enter 5 for €5 per lesson, 20 for €20 per hour, or 100 for a €100 package/month/course purchase. Explicit 0 is free tuition; a missing price is not the same as free.",
      discountedAmount:
        "The exact discounted price per purchase unit, from zero to the full cohort price. With no student selected, applies to every student in this cohort and replaces individual prices within the selected dates and subject scope. With a student selected, applies only to that student. Blank: change the full cohort price while keeping individual agreements, or use the full price for a selected student. Enter 0 for free tuition. The discount percentage is calculated automatically and rounded to the nearest whole number.",
    },
    notes: [
      "Priority: student + subject override, then student override, then subject override, then cohort default. Effective dates select the applicable version. Funded, started, delivered or invoiced purchases retain agreed prices. A new monthly rate partway through a started month applies to later periods; adjust the current month explicitly. Changing purchase models requires conversion when obligations already exist.",
    ],
  },
  "tuition.scope": {
    example:
      "Offer €3 for the next three uncommitted purchased lessons only, even if their meetings later move.",
    fields: {
      count:
        "Number of active, uncommitted obligations to bind from Effective from, ordered by date. Must be a positive whole number and all requested obligations must already exist.",
      amount:
        "Replacement price for each selected obligation, not a total to split among them. An obligation can be a lesson, package, course purchase or monthly period.",
    },
    notes: [
      "This binds identities once; refreshing the calendar does not expand the offer. It cannot select already committed purchases. Use a tuition version for an ongoing future rate instead.",
    ],
  },
  "tuition.remove": {
    example:
      "Remove a mistakenly configured future discount so uncommitted purchases use the remaining applicable tuition.",
    fields: {
      id: "Select the tuition version to retire. This action has no effective-date field: it retires that version rather than scheduling a future end.",
    },
    notes: [
      "Agreed prices remain. If no applicable tuition remains, purchases can become unpriced or inactive. To schedule an end, set the intended dated tuition period and review its replacement terms.",
    ],
  },
  "receipt.record": {
    example:
      "Record a bank transfer that has arrived, or a deposit still awaiting bank confirmation.",
    fields: {
      date: "The date of the external payment, used in the receipt record.",
      status:
        "settled: money actually received and available for allocation. pending: awaiting confirmation, not available credit. failed: unsuccessful, not available credit.",
    },
    notes: [
      "This does not charge a card or initiate a bank transfer. Settled funds cover eligible obligations in the account automatically; any excess is available credit. Verify the payer, currency and reference before applying.",
    ],
  },
  "receipt.status": {
    example:
      "A pending transfer appears on the bank statement; mark it settled without adding a duplicate receipt.",
    fields: {
      id: "Choose the pending or failed original receipt.",
      status:
        "settled: external payment succeeded. failed: external payment did not succeed. Settled receipts cannot be edited back; use a linked reversal, refund or chargeback.",
    },
  },
  "receipt.refund": {
    example: "Record €20 returned to a student after releasing or reducing the relevant charge.",
    fields: correctionFields,
    notes: [
      "Requires enough available credit on each affected account and enough uncorrected original receipt. Release the charge or post a negative adjustment first if the money is still allocated. This records an external refund; it does not send funds.",
    ],
  },
  "receipt.reverse": {
    example: "Correct a duplicate or incorrectly entered settled receipt.",
    fields: correctionFields,
    notes: [
      "The original receipt remains in history and a linked correction reduces the account’s funds. This may reopen an outstanding balance. It is a bookkeeping correction, not an external refund.",
    ],
  },
  "receipt.chargeback": {
    example: "A provider reverses a card payment after a dispute.",
    fields: correctionFields,
    notes: [
      "Record the provider’s actual reversal. Existing obligations are not erased, so outstanding debt may reappear. Do not also record a refund for the same returned amount.",
    ],
  },
  "credit.transfer": {
    example:
      "Move unused EUR credit to another cohort for the same student while leaving participation dates unchanged.",
    notes: [
      "The student must already have an enrollment in the destination. Only available source credit can move, in the same currency. For enrollment and credit together, use Transfer student.",
    ],
  },
  "obligation.adjust": {
    example:
      "Give a €10 goodwill reduction on an agreed charge, or manually prorate a monthly fee.",
    fields: {
      id: "Choose the exact student purchase/charge to correct, checking its date, amount and agreement status.",
      amount:
        "Signed change in the charge’s currency: -10 reduces by 10; 10 adds 10. It is a delta, not the new final price. The adjusted amount cannot be negative.",
    },
    notes: [
      "Keeps the original price and records the adjustment. A reduction can release account credit; refunding that credit is a separate external transaction. The Reason should identify the agreement and calculation.",
    ],
  },
  "obligation.invoice": {
    example: "Fix the price and due date of purchases already included in an issued invoice.",
    fields: {
      ids: "Select every charge covered by this invoice or agreement.",
      reference: "The issued invoice/agreement identifier to attach to those charges.",
    },
    notes: [
      "This marks existing purchases as agreed; it does not generate or send an invoice document. Later financial corrections require adjustments rather than silent repricing.",
    ],
  },
  "rate.set": {
    example: "Pay a teacher €5 per lesson from the cohort start, then €8 from a future date.",
    fields: {
      amount:
        "For hour or lesson, enter the currency amount per unit. For share, enter a percentage (25 means 25%), not a money amount.",
      basis:
        "hour: prorate by teaching participation, otherwise actual delivered minutes, otherwise planned minutes. lesson: flat amount for each meeting. share: percentage of active tuition linked to the meeting in this currency, apportioned by delivery duration; it is not a percentage of cash received.",
      minimum:
        "Minimum currency amount per meeting before the extra fee. Applies to hourly, lesson and share calculations.",
      extra:
        "Fixed additional currency amount per payable meeting, added after the minimum, for example travel compensation.",
    },
    notes: [
      "Student prices and teacher pay are independent. Set a rate for every assigned teacher. Started monthly subscriptions have no lesson-linked tuition, so do not assume share compensation pays a percentage of subscriptions. Existing earned or advance-agreed amounts require explicit adjustments.",
    ],
  },
  "earning.approve": {
    example: "Approve the teacher’s confirmed lesson earnings before recording a payout.",
    fields: { id: earningId },
    notes: [
      "Ordinary approval requires confirmed lesson delivery. Approval does not itself send or record money. A cancelled-but-payable entry is not delivered and cannot use this ordinary approval action; retaining teacher pay alone does not approve a payout.",
    ],
  },
  "earning.pay": {
    example: "Record a €25 transfer against approved earnings, including a partial payment.",
    fields: {
      id: earningId,
      amount:
        "Positive amount paid externally against this earning. It cannot exceed approved unpaid earnings. This records payment; it does not send funds.",
    },
  },
  "earning.adjust": {
    example: "Add an agreed bonus or reduce compensation after correcting a delivery record.",
    fields: {
      id: earningId,
      amount:
        "Signed adjustment: positive adds, negative reduces. It changes the amount owed, not the original amount paid. The adjusted earning cannot be negative.",
    },
    notes: [
      "If net paid exceeds the corrected earning, Recovery due appears. Record money returned separately with the recovery action.",
    ],
  },
  "resource.set": {
    example: "Create Room 2 with capacity 12 and 15 minutes for preparation between meetings.",
    fields: {
      id: "Select a resource to edit, or leave blank to create one. Resources are shared across cohorts.",
      name: "A recognisable room or online resource name. This field does not create a video meeting or access link.",
      capacity: "Maximum student capacity used in timetable checks. Enter a positive whole number.",
      bufferMinutes:
        "Whole minutes from 0 to 1440 added after the preceding booking in conflict checks. Enter 0 when no preparation buffer is needed. This does not lengthen teaching duration.",
    },
    notes: [
      "Assign the resource in weekly plans or individual lessons; creating it alone does not reserve it.",
    ],
  },
  "period.close": {
    example: "After month-end reconciliation, protect financial records through August 31.",
    fields: {
      date: "The last protected financial date, inclusive. This is a system-wide closing boundary across cohorts, even though the action is opened from one cohort. It can move forward, not backward.",
    },
    notes: [
      "Reconcile all accounts first. Closed-period amounts, currency, activity and protected dates cannot be rewritten. Use current corrections/adjustments. There is no reopen-period option in this UI.",
    ],
  },
  renew: {
    example:
      "Extend the visible future horizon of an open-ended course without entering duplicate recurring lessons.",
    notes: [
      "No action-specific fields. Regenerates the future timetable and coverage from existing rules; it does not change those rules. Unlike the Refresh button, this is a reviewed change. An open-ended date-based timetable forecasts 180 days from the later of today or the start. Target-based generation searches up to 1,095 days when no end is set and rejects an unreachable target. Monthly subscription forecasts extend 180 days from today when no end is set. A regular timetable cannot span more than 20 years.",
    ],
  },
  "tuition.convert": {
    example:
      "Replace a per-lesson agreement with a monthly subscription starting on the first of next month.",
    fields: {
      studentId:
        "Select one student to convert their agreement; blank applies to the affected cohort-wide scope.",
      ids: "Explicitly select all active affected purchases from the effective date that the conversion replaces. Incomplete mappings are rejected; do not leave funded purchases unexplained.",
      releaseCommitments:
        "Checked: explicitly credit and replace selected committed purchases. Unchecked: conversion is limited to purchases that do not require releasing commitments. This never refunds cash or exchanges currencies.",
      basis: purchaseModel,
      amount:
        "Price per new purchase unit in the specified currency. It is not a cash conversion rate or a total credit to transfer.",
    },
    notes: [
      "Conversions involving calendar-month subscriptions require a month boundary. Use an adjustment for the current partial month. Review released purchases, replacement charges and each currency account before applying.",
    ],
  },
  "course.reorganize": {
    example: "Split a large cohort into two smaller teaching groups from next month.",
    fields: {
      firstName: "Name of the first new destination cohort.",
      firstStudents:
        "Select students assigned to the first destination. Every remaining participating student goes to the second destination; check the full allocation before applying.",
      secondName: "Name of the second new destination cohort.",
    },
    notes: [
      "Creates two destinations using the source configuration and ends source participation before the effective date. Existing credit stays in source accounts for explicit transfer/refund. Review special student prices and teacher rates in each destination. Resolve future exceptional or delivered lessons first. The effective date must follow the source beginning date.",
    ],
  },
  "course.merge": {
    example:
      "Combine two small cohorts into one group while retaining separate historical accounts.",
    fields: {
      sourceIds:
        "Select every source cohort being merged, including the selected cohort if it is being replaced. Students are deduplicated across these sources.",
      name: "Name of the new destination cohort.",
    },
    notes: [
      "The currently selected cohort supplies the destination timetable and default tuition; other source configurations are not automatically combined. Review differing agreements, teacher rates, resources and student prices. Credits remain in source accounts for explicit transfer. Resolve future exceptions first.",
    ],
  },
  "receipt.shared": {
    example: "Record one €100 parent payment as €60 for one child and €40 for another.",
    fields: {
      date: "Date of the externally received payment.",
      amount:
        "Total received across all allocations. The allocation row amounts must sum exactly to this total.",
    },
    notes: [
      "The shared-payment form records a settled payment; it has no pending/failed selector. Use only after the money arrives. Add one row for each student/cohort account. Later corrections must specify the original allocations being corrected.",
    ],
  },
  "earning.advance": {
    example: "Record an agreed partial payment to a teacher before a future lesson takes place.",
    fields: {
      id: "Select an uncommitted future earning. The future timetable and applicable rate must already exist.",
      amount:
        "Positive advance paid externally. Total paid cannot exceed the future earning’s adjusted amount.",
      reference: "Reference for the actual advance payment, retained with the change history.",
    },
    notes: [
      "Marks the earning agreed/approved and records payment without confirming delivery. Later schedule or rate changes do not silently erase this agreement. Review adjustments and possible recovery when cancelling.",
    ],
  },
  "earning.recover": {
    example: "Record €10 returned by a teacher after a previously paid earning was reduced.",
    fields: {
      id: "Select the overpaid earning showing Recovery due.",
      amount: "Positive amount actually returned. Cannot exceed the unrecovered overpayment.",
      reference: "Reference for the teacher’s return payment, retained with the change history.",
    },
    notes: [
      "Recovery reduces net paid and retains the original payout. It does not debit the teacher’s bank account.",
    ],
  },
  "course.timezone": {
    example:
      "Move an online cohort’s schedule to another region so future lessons follow that region’s daylight-saving calendar.",
    fields: {
      preserveInstant:
        "Checked: convert timetables from the current schedule into the new cohort timezone while keeping past lessons and manual reschedules at their booked timestamps. Unchecked: keep the same local clock hours in the new timezone from the effective date forward.",
      followNewTimezone:
        "Applies when Preserve booked meeting times is checked. Checked: future regular lessons from the effective date onward follow the new timezone’s daylight-saving rules instead of freezing as exceptions. Unchecked: every already-booked lesson keeps its exact UTC timestamp as an exception when seasonal offsets differ.",
    },
    notes: [
      "The one new timezone governs all timetable and lesson metadata, including historical records. Historical timestamps and manual reschedules remain unchanged. Review enrollment eligibility when local dates shift.",
    ],
  },
};

function describeField(type: string, f: Field) {
  const description = actionHelp[type]?.fields?.[f.key] ?? common[f.key];
  if (!description) throw new Error(`Missing guide field: ${type}.${f.key}`);
  return {
    key: f.key,
    label: f.label,
    description,
    optional: !!f.optional,
    checkbox: f.type === "check",
    choices: f.options,
    defaultValue:
      f.value === undefined
        ? f.type === "check"
          ? "Unchecked"
          : undefined
        : typeof f.value === "boolean"
          ? f.value
            ? "Checked"
            : "Unchecked"
          : String(f.value),
  };
}

export const referenceArticles: GuideArticle[] = operations.map((op) => {
  const help = actionHelp[op.type];
  if (!help) throw new Error(`Missing guide action: ${op.type}`);
  return {
    id: op.type,
    title: op.label,
    category: op.group,
    summary: op.help,
    example: help.example,
    notes: help.notes,
    fields: op.fields.map((f) => describeField(op.type, f)),
  };
});

export const handbookArticles: GuideArticle[] = [
  {
    id: "timezones",
    title: "Local times and timezones",
    category: "Handbook",
    summary: "Enter and view lesson times locally without changing the agreed recurring schedule.",
    sections: [
      {
        title: "Automatic local display",
        paragraphs: [
          "The portal reads the timezone reported by your device, not your physical location or a guessed UTC offset. Show lesson times in defaults to that zone for each visit. Choose another timezone to see lessons and review tables there; Use my device timezone resets the view. This changes display only and does not reschedule classes or alter billing. If your device is set to the wrong timezone, correct the device or select the right viewing zone.",
        ],
      },
      {
        title: "Enter every lesson in the cohort timezone",
        paragraphs: [
          "Add, move, replace, split and combine lesson forms use the cohort timezone printed above the inputs. There are no per-lesson or per-timetable timezone overrides. Enter the agreed date and time in that zone. The website stores the meeting as a UTC timestamp, and students see that same instant converted to their device timezone.",
          "For example, a cohort set to Asia/Shanghai with Tuesday at 20:00 has a Tuesday 12:00 UTC timestamp. An administrator edits 20:00 Shanghai; a student in Dubai sees 16:00. Changing the viewing timezone changes the timetable display and review only; form inputs stay in the cohort timezone.",
          "If daylight-saving changes make a local time nonexistent, choose another time. Repeated local times require an unambiguous choice; the lesson-edit form supports an explicit UTC offset in minutes for the cohort timezone.",
        ],
      },
      {
        title: "Recurring schedules need an anchor",
        paragraphs: [
          "New cohorts default to the device timezone, selected from a named-zone list. Weekly plan times and weekdays use the cohort timezone printed above the form. Enter recurring times in that named zone. This preserves Friday at 12:00 there even across daylight-saving changes; viewers elsewhere may see the class move by an hour seasonally.",
          "Changing your display timezone never changes the weekly anchor. Use Change cohort timezone for an intentional schedule change: preserving instants converts timetable rules to the new cohort zone and keeps existing bookings, using exceptions where daylight-saving offsets differ; keeping local wall time changes future meeting moments. Review the consequences before applying. Do not change a cohort’s timezone merely because an administrator is travelling.",
        ],
      },
      {
        title: "Date-only fields stay date-only",
        paragraphs: [
          "Enrollment dates, price effective dates, receipt dates and closing dates describe calendar agreements, not moments in time. They are not converted when changing the viewing timezone. The form shows the cohort timezone. This prevents a student’s charges changing just because the student or administrator travels.",
        ],
      },
    ],
  },
  {
    id: "start",
    title: "Start here",
    category: "Handbook",
    summary: "How teaching plans, student purchases and teacher earnings fit together.",
    sections: [
      {
        title: "Three connected records",
        paragraphs: [
          "A cohort is the teaching group. Weekly series generate lessons; individual moves, makeups, splits and cancellations are recorded as exceptions. Enrollment determines who participates on the actual teaching date.",
          "A tuition obligation is a student purchase, not necessarily one meeting. It can cover a lesson, a package, a course agreement or a calendar month. Moving, splitting or replacing delivery preserves the purchased obligation where appropriate.",
          "Teacher earnings are calculated separately from student charges. A cancellation can be free for the student while the teacher remains payable. Recording a student payment does not pay the teacher.",
        ],
      },
      {
        title: "Who can do what",
        paragraphs: [
          "Admins manage cohorts, schedules, enrollment, tuition, receipts and teacher compensation, and review combined changes. Teachers see their assigned teaching and their own earnings; the change menu lets them record attendance for assigned lessons. Students see their own timetable, attendance and financial coverage, not edit actions or other people’s accounts.",
          "This guide describes the guided cohort setup and all 44 actions in the Course workspace. Admins can create student accounts within cohort setup or use the Students directory. Homework, announcements and other portal tools remain available in their existing sections.",
        ],
      },
      {
        title: "Use this guide beside your work",
        paragraphs: [
          "Open System guide in the workspace header, or Help for this action beside a selected form. Guide links open in a separate tab so an unsaved form or draft stays in the workspace. Search action names, fields or situations; choose a category to narrow results. Each article has a shareable URL. Print article prints the selected article.",
          "Reference labels and selectable values come directly from the current action forms. Required/optional describes the form; checkboxes choose on or off rather than requiring a tick; some optional fields become necessary for a particular choice, such as an end date for a temporary override. Defaults are starting suggestions, not a statement of your existing agreement.",
        ],
      },
    ],
  },
  {
    id: "setup",
    title: "Set up a cohort from beginning to end",
    category: "Handbook",
    summary:
      "A complete procedure for a new cohort, including validation before it becomes active.",
    sections: [
      {
        title: "Before you begin",
        paragraphs: [
          "Have the teacher profiles available. Existing student accounts can be selected, and new student accounts can be created during setup. Agree the teaching dates, timezone, subjects, lesson lengths, weekly patterns, student prices, teacher rates and any payments already received. Enter 0 explicitly for free tuition; a missing price does not mean free teaching.",
        ],
      },
      {
        title: "Create and configure",
        steps: [
          "Open Cohorts and choose New cohort. In Details, enter the name, choose the course language, then set the beginning date, optional regular ending date, timezone, level and color. Language has no default and must be selected explicitly. It appears in course progress and prefills certificate issuance. Choose whether the course finishes by date, number of lessons or teaching minutes, and enter a positive target for either teaching target. An ending date limits the available timetable even with a target. Set the teacher-pay policy for excused students. Past beginning dates and lessons earlier today are included in historical review. Closed financial periods remain protected. Choose whether to activate the cohort after creation or keep it as a draft.",
          "In Timetables, add each distinct subject/time/teacher pattern. Choose weekdays, local time, duration, teachers and repeat interval. Add timetable creates another pattern. Every timetable inherits the cohort timezone. Open Different dates to override only the timetable’s dates.",
          "In Students, search and add existing students. To create an account here, choose Create new student, enter the name, email and a password of at least 8 characters, then Create account & add. Share login details separately. New accounts are saved immediately and remain in the directory even if setup is cancelled. Leave joining dates blank to use the cohort beginning date, or set a late join explicitly.",
          "In Payments, enter shared tuition, its currency and purchase model. Leave each student price blank to use shared tuition; enter 0 explicitly for a free student. Enter discounted student prices and payments already received, including payment dates and receipt references. This records receipts for external payments and does not collect money. Set teacher rates per hour or per lesson in the same step.",
          "In Review, inspect the teaching plan, student joining dates, generated lessons, outstanding amounts, credit and teacher rates. Resolve errors and review any conflict or missing-rate warnings. Edit links return to the relevant step while retaining entered values. Create & activate saves the plan, enrollment, tuition, receipts and rates together. Create draft keeps the saved teaching plan unpublished for further setup.",
        ],
      },
      {
        title: "Further adjustments",
        paragraphs: [
          "After creation, use the existing change menu for holidays, cancellations, makeups, rooms, advanced pricing, or session/minute finish targets. For a 36-lesson target, select Edit cohort dates and details, choose sessions and enter 36; a finite ending date must leave enough time to reach the target. Review those adjustments before applying them.",
        ],
      },
      {
        title: "Example: a mid-course second weekly lesson",
        paragraphs: [
          "For an illustrative Friday course beginning March 13, 2026 in Asia/Dubai, create a Friday 12:00 series, 60 minutes, every 1 week. To change it from August 18, select that existing Friday series and set Effective from August 18 and time 14:30. Add another plan with the series selection blank, Tuesday 16:00, Effective from August 18. Use separate series because Tuesday and Friday have different times.",
          "Apply the base timetable before selecting specific holiday lessons for cancellation. If the goal is 36 delivered teaching meetings, use a 36-session target and check the regenerated endpoint after cancellations. This example is guidance only; reading it creates no cohort or student account.",
        ],
      },
    ],
  },
  {
    id: "review",
    title: "Drafts, review and safe corrections",
    category: "Handbook",
    summary: "What each workspace control does, and exactly when changes take effect.",
    sections: [
      {
        title: "Select and prepare",
        paragraphs: [
          "Cohort selects the record you are working on; All cohorts is an overview and disables actions needing a specific cohort. Refresh reloads saved data; it does not extend a timetable. New cohort opens Create cohort. Edit details, Edit timetable and Record payment are shortcuts to the matching actions. In the lesson table, Edit opens Move or edit a lesson and Outcome opens Confirm delivery, cancel, or restore.",
          "Make a change groups all available actions by Course, Calendar, People, Pricing, Payments, Teachers and History. Most fields are dates, numbers or selectors. Multi-select lists allow more than one teacher, lesson, charge, student or cohort (use Ctrl/Command or Shift on desktop, or the device’s selection picker). None / inherit means empty and its exact meaning depends on the field; read the reference.",
        ],
      },
      {
        title: "Fields shared by every action",
        paragraphs: [
          "Reason is required, up to 1,000 characters. Write the real business reason and any document reference, such as ‘Family holiday agreed by email; student free, teacher still payable.’ The form pre-fills the action label; make it useful for later review.",
          "Historical correction confirmation is not shown during normal entry. If Review combined impact detects a past effective date or an already-started lesson, a warning dialog explains the possible effects and asks whether to continue. Cancelling leaves the draft unchanged.",
        ],
      },
      {
        title: "Draft controls",
        paragraphs: [
          "Add to draft stages the completed action. It does not apply the change. Cancel closes the current form without adding it; already staged changes remain. Your draft lists staged actions in order, possibly across cohorts. Review entered values expands a staged item; Remove draft change (×) removes only that staged item.",
          "Save draft stores the staged actions without updating published lessons or billing. Saved drafts can be opened to resume work only when the current staged list is empty. Delete opens a confirmation and permanently removes that saved draft; it does not undo or change applied cohort data. If the deleted draft is currently open, its working changes are cleared too. If you already have other staged changes, finish them or save them and reload before opening another draft. Unstaged form inputs are not saved. Switching pages or reloading can lose unsaved work. A saved draft is not a reservation of the current data.",
          "When the historical-correction warning appears, agreeing retries the combined preview with the staged cohort changes marked as intentional corrections. Review the resulting past lesson, attendance, student-charge and teacher-earning effects before applying. The confirmation cannot alter a closed financial period or bypass conflicts, financial checks or the final review.",
        ],
      },
      {
        title: "Review and apply",
        paragraphs: [
          "Review combined impact previews all staged changes together: lesson Before/After, each student/currency account’s outstanding and credit amounts, and Teacher cost changes. Review all affected accounts, especially when a draft spans cohorts. No changes are applied yet.",
          "Warnings appear with ‘I have reviewed these warnings and their resolution.’ Read and resolve the cause, then acknowledge only intentional remaining warnings. An acknowledgement cannot bypass a blocking validation error. Remove/recreate incorrect draft items and review again.",
          "Apply reviewed changes saves the reviewed calendar and financial changes together. A successful message confirms the apply. If another user changed the system after your review, refresh and review again. After a connection error, reload and inspect history before entering a new duplicate payment; retrying the same command is protected, creating a new command is a new action.",
        ],
      },
      {
        title: "History and delivery status",
        paragraphs: [
          "Change history and delivery status shows the latest 50 changes with time, actor, action and reason. The pending-delivery count refers to queued application updates; it is not a count of unpaid lessons or confirmation that an email was sent. This panel is a concise history, not a downloadable full audit archive.",
        ],
      },
    ],
  },
  {
    id: "daily",
    title: "Common changes during a course",
    category: "Handbook",
    summary: "Choose the smallest action that matches the actual agreement.",
    sections: [
      {
        title: "Reschedule without double charging",
        paragraphs: [
          "Move one meeting: Move or edit a lesson. Change every future Friday: Add or change weekly timetable with the existing series and an effective date. Add an extra paid workshop: Add one lesson. Replace a cancelled purchased class: Cancel and arrange a makeup. Split or combine teaching delivery using the dedicated split/merge lesson actions.",
        ],
      },
      {
        title: "Handle holidays and absences",
        paragraphs: [
          "Entire series on holiday: a temporary paused plan with a last included date. One cancelled class: Confirm delivery, cancel, or restore and explicitly choose student charge and teacher pay. One learner away for weeks: Pause student participation. One learner excused from a specific class: Record student attendance or excusal. Absent alone does not mean free.",
        ],
      },
      {
        title: "Change money agreements",
        paragraphs: [
          "Change the future price under the same model: dated cohort tuition or student override. Offer only the next N purchases: Price the next N obligations. Switch from per-lesson to monthly: Convert the purchase agreement. Correct an already agreed purchase: Adjust a tuition charge. Return actual received money: release or reduce the charge as agreed, then Record refund after the external refund.",
          "Teacher rates use separate dated compensation rules. Confirm delivery, approve the earning, then record the external payout. Use an approved advance for future work; use adjustments and recovery for overpayments.",
        ],
      },
      {
        title: "Move or finish a group",
        paragraphs: [
          "Transfer one student using Transfer student; available credit moves only if you enter a transfer amount. Split/merge cohorts for structural changes, then review each destination’s pricing and teacher rates. Reconcile receipts and earnings before closing a financial period. Mark teaching as finished while collecting final payments, then archive after wrap-up. Both retain history; neither forgives debt.",
        ],
      },
    ],
  },
  {
    id: "balances",
    title: "Understand balances and teacher earnings",
    category: "Handbook",
    summary: "Read the financial views without confusing forecast, agreement and payment.",
    sections: [
      {
        title: "Student account cards",
        paragraphs: [
          "Each card belongs to one student, cohort and currency. Outstanding forecast is the remaining uncovered amount of currently generated charges, including future purchases. Due now is the uncovered amount whose due date has arrived. Credit is money left after current coverage; it is not necessarily cash available after all future open-ended teaching.",
          "The current Received label shows net settled account entries, including receipts, opening balances, transfers and linked refund/reversal/chargeback corrections. It is not gross cash receipts or available credit. Charge coverage expands the purchases and shows how much is covered out of each charge’s adjusted amount. Monthly purchases display the subscription month.",
          "If tuition is still being configured, displayed balances cover only priced/agreed purchases. Missing prices are not €0 agreements. Open-ended courses generate a bounded forecast, so today’s zero outstanding balance is not proof that unlimited future lessons are paid.",
        ],
      },
      {
        title: "When prices become agreed",
        paragraphs: [
          "A purchase can become committed when funded (including partial coverage), invoiced, started or delivered. Monthly periods become committed when their period begins. Subsequent timetable or rate changes do not silently rewrite agreed prices. Use a signed adjustment or an explicit purchase conversion with released commitments when the agreement changes.",
          "Coverage may be reassigned as eligibility changes, but the settled receipt remains. Cancellations, excusals and withdrawals do not imply automatic bank refunds. Shared purchases still covering other meetings may retain their price.",
        ],
      },
      {
        title: "Teacher earnings",
        paragraphs: [
          "Projected is expected compensation for future delivery. Earned means the lesson has been confirmed delivered. Approval authorizes a payout in the records. Net paid is recorded payouts minus recoveries. Remaining is the adjusted earning less net paid; Recovery due appears when net paid is larger than the adjusted earning.",
          "Teacher compensation may be hourly, per meeting or a share of lesson-linked tuition in the same currency. It is independent of student cash receipts. Previously earned or advance-agreed compensation requires explicit adjustments, even if a lesson is later cancelled.",
        ],
      },
      {
        title: "Monthly subscriptions",
        paragraphs: [
          "Month means a calendar month, not four lessons or 30 days. Enrollment for any part of that month normally incurs the whole fee, including a month with no scheduled lessons. A pause covering the entire month removes eligibility; a partial pause or one cancelled class does not prorate it.",
          "To charge half a €100 month by agreement, apply a -€50 adjustment to that month’s obligation and explain the calculation in Reason. Switching between subscription and another model requires explicit conversion at a month boundary. Subject-specific overlapping subscriptions are not supported in the same cohort.",
        ],
      },
    ],
  },
  {
    id: "troubleshooting",
    title: "Troubleshooting and important limits",
    category: "Handbook",
    summary:
      "Resolve common review errors and understand what the system does not do automatically.",
    sections: [
      {
        title: "Missing people, subjects or records",
        paragraphs: [
          "People selectors use existing profiles. Creating an enrollment does not register a user. Confirm the profile’s role and refresh if the person is missing. A newly staged cohort, resource or lesson cannot be selected from saved-record lists until it is applied. Apply the prerequisite while the cohort stays draft, then select it and continue.",
          "If no lessons appear, check active weekdays, recurrence anchor, effective period, beginning/end dates, pauses and archive status. If the target is not reached, check the end cutoff and forecast horizon. If balances are empty, check enrollment and effective tuition; if earnings are empty, check teacher assignment and compensation dates.",
        ],
      },
      {
        title: "Conflicts and date errors",
        paragraphs: [
          "For teacher, student or resource conflicts, inspect the actual start/end times and timezone of both meetings, including preparation buffers. Select another time or resource and review again. Nonexistent daylight-saving times require another local time; repeated times may require an explicit UTC offset for a one-off lesson.",
          "Historical correction required: select Review combined impact, read the warning dialog and agree only when the past date is intentional. The system then shows a historically authorized preview for final review. Closed-period rejection: do not try to backdate around it; use a current adjustment/correction. Overlapping temporary plans or enrollment pauses must be resolved before adding another overlapping period.",
        ],
      },
      {
        title: "Money errors",
        paragraphs: [
          "Insufficient refund credit: money still covers purchases. Release or reduce the relevant charge by agreement before recording the refund. Correction exceeds original receipt: check earlier refunds/reversals/chargebacks and original allocation limits. Insufficient transfer credit: transfer only available funds, and enroll the student in the destination first.",
          "Too few eligible obligations: Price the next N obligations needs that many existing uncommitted purchases. Refresh the future timetable if appropriate, or select a smaller valid scope. Purchase-model change rejected: use Convert the purchase agreement and explicitly select affected purchases. Monthly conversions need a calendar-month boundary.",
          "Payout rejected: confirm delivery and approve ordinary earnings first; pay no more than the unpaid amount. For future work use an approved advance. A recovery requires an actual overpayment and cannot exceed it.",
        ],
      },
      {
        title: "Operational limits",
        paragraphs: [
          "Payment, refund, chargeback, payout and recovery actions record external transactions. They do not send funds, charge cards or contact banks. Reconcile against real statements and retain source references. No automatic currency exchange is performed.",
          "This workspace does not generate/send invoice PDFs or create video meeting links. It does not promise external email/calendar delivery. Use established external processes where needed. The closing boundary applies to the whole system and cannot be reopened in this UI.",
          "If a save fails or a review becomes stale, retain the reason and draft, refresh, inspect saved history and review again. For an unresolved issue, give your administrator the action, cohort, affected date, exact error and expected result; do not share passwords or payment credentials.",
        ],
      },
    ],
  },
  {
    id: "glossary",
    title: "Glossary and date conventions",
    category: "Handbook",
    summary: "A quick reference for recurring terms and defaults.",
    sections: [
      {
        title: "Teaching",
        paragraphs: [
          "Cohort: a teaching group. Weekly series: one repeating pattern; versions change it over dated periods. Plan version: one dated configuration of that series. Exception: an individually edited lesson that is preserved separately from the regular pattern. Makeup: replacement delivery tied to an original purchase. Participation: whether a student is enrolled and not paused on the actual lesson date.",
        ],
      },
      {
        title: "Money",
        paragraphs: [
          "Obligation / charge / purchase: what a student owes for an agreed unit of teaching or subscription. Committed / agreed: a purchase whose terms are protected. Receipt: a record of externally received money. Allocation: the part of a shared receipt assigned to a student/cohort account. Adjustment: a signed addition or reduction that preserves the original amount. Credit: available account funds after current coverage. Earning: compensation for one teacher and meeting.",
        ],
      },
      {
        title: "Dates and values",
        paragraphs: [
          "Effective from includes its date. Last included date includes its date too. Blank end dates mean ongoing where supported. Resume date is the first day back. Regular teaching ends is a cutoff for recurring teaching, not a guarantee that every exception or financial obligation vanishes.",
          "Use local times in the named timezone and ordinary money units (5 EUR, not 500 cents). Percentages use ordinary numbers (10 means 10%). Explicit zero tuition means free; leaving a price unconfigured means unknown. Inspect defaults every time, particularly today’s effective date, the detected or saved timezone, AED currency, and the cancellation charge/pay checkboxes.",
        ],
      },
    ],
  },
];
export const guideArticles = [...handbookArticles, ...referenceArticles];
export function searchGuide(query: string, category = "All") {
  const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return guideArticles.filter(
    (a) =>
      (category === "All" || a.category === category) &&
      words.every((word) => JSON.stringify(a).toLocaleLowerCase().includes(word)),
  );
}
