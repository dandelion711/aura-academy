export type Field = {
  key: string;
  label: string;
  type?:
    | "participation"
    | "language"
    | "currency"
    | "students"
    | "courses"
    | "allocations"
    | "date"
    | "number"
    | "text"
    | "time"
    | "check"
    | "student"
    | "teacher"
    | "teachers"
    | "subject"
    | "course"
    | "session"
    | "sessions"
    | "plan"
    | "enrollment"
    | "obligation"
    | "obligations"
    | "receipt"
    | "earning"
    | "resource"
    | "weekdays"
    | "tuition";
  options?: string[];
  optional?: boolean;
  value?: unknown;
};
export type Operation = {
  type: string;
  label: string;
  group: string;
  help: string;
  fields: Field[];
};

export function validateChangeFields(
  operation: Operation,
  values: Record<string, unknown>,
  reason: string,
) {
  const missing = (value: unknown): boolean =>
    value == null ||
    (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && (value.length === 0 || value.some(missing)));

  if (!reason.trim()) throw new Error("Enter a reason for this change");
  for (const field of operation.fields) {
    const value = values[field.key];
    if (field.type !== "check" && !field.optional && missing(value))
      throw new Error(`Complete ${field.label.toLowerCase()}`);
    if (field.type === "allocations" && Array.isArray(value)) {
      for (const allocation of value) {
        if (!allocation || typeof allocation !== "object")
          throw new Error("Complete allocation student, cohort, and amount");
        const leg = allocation as Record<string, unknown>;
        if ([leg.studentId, leg.courseId, leg.amount].some(missing))
          throw new Error("Complete allocation student, cohort, and amount");
      }
    }
  }
}
const date: Field = { key: "from", label: "Effective from", type: "date" };
const until: Field = { key: "until", label: "Last included date", type: "date", optional: true };
const amount: Field = { key: "amount", label: "Amount", type: "number" };
const currency: Field = { key: "currency", label: "Currency", type: "currency", value: "AED" };
const student: Field = { key: "studentId", label: "Student", type: "student" };
const subject: Field = { key: "subjectId", label: "Subject", type: "subject" };
const session: Field = { key: "id", label: "Lesson", type: "session" };
const minutes: Field = { key: "minutes", label: "Minutes", type: "number", value: 60 };
const teachers: Field = { key: "teachers", label: "Teachers", type: "teachers", optional: true };
const location: Field = {
  key: "resourceId",
  label: "Room or online resource",
  type: "resource",
  optional: true,
};
const timing: Field[] = [
  { key: "date", label: "Lesson date", type: "date" },
  { key: "time", label: "Local time", type: "time", value: "17:00" },
];
export const operations: Operation[] = [
  {
    type: "course.create",
    label: "Create cohort",
    group: "Course",
    help: "Set up cohort details, multiple timetables, student accounts, and payments together, then review and save.",
    fields: [
      { key: "name", label: "Cohort name" },
      { key: "languageCode", label: "Course language", type: "language" },
      { key: "start", label: "Beginning date", type: "date" },
      { key: "end", label: "Regular teaching ends", type: "date", optional: true },
      { key: "timezone", label: "Timezone" },
      { key: "subjectNames", label: "Subject names (one per line)" },
    ],
  },
  {
    type: "course.edit",
    label: "Edit cohort dates and details",
    group: "Course",
    help: "Changing the beginning date updates opening timetable, recurrence, enrollment, tuition and teacher-rate rules together. Later dated changes keep their dates. Review affected lessons and finances before applying.",
    fields: [
      { key: "name", label: "Cohort name" },
      { key: "start", label: "Beginning date", type: "date" },
      { key: "end", label: "Regular teaching ends", type: "date", optional: true },
      { key: "endRule", label: "Course finishes by", options: ["date", "sessions", "minutes"] },
      { key: "target", label: "Target sessions or minutes", type: "number", value: 0 },
      { key: "dueDays", label: "Payment due days before lesson", type: "number", value: 0 },
      {
        key: "payExcusedStudents",
        label: "Keep full teacher pay for excused students",
        type: "check",
        value: false,
      },
    ],
  },
  {
    type: "course.managers",
    label: "Assign cohort managers",
    group: "Course",
    help: "Give teachers permission to manage this cohort. Teaching assignments do not grant management access. Leave the list empty to remove assigned managers; the creator keeps access.",
    fields: [{ key: "teacherIds", label: "Cohort managers", type: "teachers", optional: true }],
  },
  {
    type: "course.status",
    label: "Publish, finish, archive, or reopen",
    group: "Course",
    help: "Resolve upcoming or ongoing lessons before finishing. Unused past scheduled and cancelled lessons and their forecasts become deprecated: preserved privately, excluded from website loading and recoverable through the backend. Recorded history and final payments remain available.",
    fields: [{ key: "status", label: "Status", options: ["active", "finished", "archived"] }],
  },
  {
    type: "course.clone",
    label: "Duplicate cohort template",
    group: "Course",
    help: "Copies teaching configuration and cohort tuition into a new draft. Receipts and attendance are not copied.",
    fields: [
      { key: "name", label: "New cohort name" },
      { key: "start", label: "New beginning date", type: "date" },
    ],
  },
  {
    type: "plan.set",
    label: "Add or change weekly timetable",
    group: "Calendar",
    help: "Changes apply from Effective from, which defaults to today for an existing cohort. To correct the original timetable, use its beginning date and review the historical changes. A temporary plan automatically gives way to the baseline afterward.",
    fields: [
      {
        key: "series",
        label: "Existing weekly series (blank adds a new one)",
        type: "plan",
        optional: true,
      },
      subject,
      date,
      until,
      { key: "days", label: "Weekdays", type: "weekdays" },
      { key: "time", label: "Local time", type: "time", value: "17:00" },
      minutes,
      teachers,
      location,
      { key: "every", label: "Repeat every N weeks", type: "number", value: 1 },
      { key: "anchor", label: "Anchor week date", type: "date" },
      { key: "temporary", label: "Temporary override", type: "check" },
      { key: "paused", label: "Pause these lessons", type: "check" },
    ],
  },
  {
    type: "plan.remove",
    label: "Remove a future plan version",
    group: "Calendar",
    help: "Review the resulting timetable before removing a plan version.",
    fields: [{ key: "id", label: "Plan version", type: "plan" }],
  },
  {
    type: "session.add",
    label: "Add one lesson",
    group: "Calendar",
    help: "Creates a single lesson with its own financial preview.",
    fields: [subject, ...timing, minutes, teachers, location],
  },
  {
    type: "session.edit",
    label: "Move or edit a lesson",
    group: "Calendar",
    help: "The same lesson and purchased obligations retain their identity.",
    fields: [
      session,
      subject,
      ...timing,
      minutes,
      teachers,
      location,
      {
        key: "offsetMinutes",
        label: "Explicit UTC offset in minutes (only for repeated local times)",
        type: "number",
        optional: true,
      },
    ],
  },
  {
    type: "session.outcome",
    label: "Confirm delivery, cancel, or restore",
    group: "Calendar",
    help: "Student charges and teacher compensation are independent decisions.",
    fields: [
      session,
      { key: "status", label: "Outcome", options: ["delivered", "cancelled", "planned"] },
      { key: "studentCharge", label: "Student remains chargeable", type: "check", value: true },
      { key: "teacherPay", label: "Teacher remains payable", type: "check", value: true },
      { key: "actualMinutes", label: "Actual delivered minutes", type: "number", optional: true },
    ],
  },
  {
    type: "session.replace",
    label: "Cancel and arrange a makeup",
    group: "Calendar",
    help: "The new delivery fulfills the original purchased obligation.",
    fields: [
      session,
      ...timing,
      minutes,
      teachers,
      { key: "payOriginalTeacher", label: "Pay the original teacher as well", type: "check" },
    ],
  },
  {
    type: "session.split",
    label: "Split into two meetings",
    group: "Calendar",
    help: "The two meetings share the purchased obligation. Total duration must stay the same.",
    fields: [
      session,
      { key: "firstDate", label: "First meeting date", type: "date" },
      { key: "firstTime", label: "First meeting time", type: "time" },
      { key: "firstMinutes", label: "First meeting minutes", type: "number" },
      { key: "secondDate", label: "Second meeting date", type: "date" },
      { key: "secondTime", label: "Second meeting time", type: "time" },
      { key: "secondMinutes", label: "Second meeting minutes", type: "number" },
    ],
  },
  {
    type: "session.merge",
    label: "Combine lessons into one meeting",
    group: "Calendar",
    help: "The new meeting fulfills the original obligations and retains their history.",
    fields: [{ key: "ids", label: "Lessons to combine", type: "sessions" }, ...timing],
  },
  {
    type: "enrollment.set",
    label: "Enroll or edit participation dates",
    group: "People",
    help: "Choose whole-course dates, a late join, or a future withdrawal explicitly.",
    fields: [
      {
        key: "id",
        label: "Existing enrollment (blank adds one)",
        type: "enrollment",
        optional: true,
      },
      student,
      date,
      until,
    ],
  },
  {
    type: "enrollment.pause",
    label: "Pause student participation",
    group: "People",
    help: "A dated pause suspends participation and future tuition without deleting enrollment history.",
    fields: [{ key: "id", label: "Enrollment", type: "enrollment" }, date, until],
  },
  {
    type: "enrollment.resume",
    label: "Resume student participation",
    group: "People",
    help: "Ends the selected pause on the chosen date.",
    fields: [{ key: "id", label: "Enrollment", type: "enrollment" }, date],
  },
  {
    type: "session.attendance",
    label: "Record student attendance or excusal",
    group: "People",
    help: "Complete attendance delivers the lesson. Excused students have no lesson charge; teacher pay is reduced proportionally unless the cohort keeps full pay.",
    fields: [
      session,
      student,
      { key: "status", label: "Attendance", options: ["present", "late", "absent", "excused"] },
    ],
  },
  {
    type: "course.subject",
    label: "Add, rename, or retire a subject",
    group: "Course",
    help: "Keep subject history when renaming or stop its future timetable from an explicit date.",
    fields: [
      { key: "id", label: "Existing subject", type: "subject", optional: true },
      { key: "name", label: "Subject name", optional: true },
      { key: "remove", label: "Retire future timetable", type: "check" },
      { ...date, optional: true },
    ],
  },
  {
    type: "balance.opening",
    label: "Import an opening balance",
    group: "Payments",
    help: "Records an opening credit or debt with its source, separately from receipts.",
    fields: [
      student,
      amount,
      currency,
      { key: "debt", label: "This is an outstanding debt", type: "check" },
      { key: "provenance", label: "Source document or import reference" },
    ],
  },
  {
    type: "enrollment.transfer",
    label: "Transfer student",
    group: "People",
    help: "Move participation and optionally transfer available credit in one transaction.",
    fields: [
      student,
      { key: "toCourseId", label: "Destination cohort", type: "course" },
      date,
      until,
      { ...amount, value: 0 },
      currency,
    ],
  },
  {
    type: "tuition.set",
    label: "Set cohort tuition or an override",
    group: "Pricing",
    help: "With no student selected, an entered discounted price applies to all students in this cohort and replaces individual prices for the selected dates and subjects. Select a student to change only their price. Leave the discount blank to change only the full price and keep individual prices. Enter 0 for free tuition. Agreed charges keep their prices.",
    fields: [
      { ...student, optional: true },
      { ...subject, optional: true },
      date,
      until,
      { ...amount, label: "Full cohort price" },
      {
        key: "discountedAmount",
        label: "Discounted student price",
        type: "number",
        optional: true,
      },
      currency,
      {
        key: "basis",
        label: "Price applies per",
        options: ["lesson", "hour", "course", "package", "month"],
      },
      { key: "units", label: "Lessons in a package", type: "number", value: 1 },
    ],
  },
  {
    type: "tuition.scope",
    label: "Price the next N obligations",
    group: "Pricing",
    help: "Binds the selected obligations. Moves and refreshes cannot expand this selection.",
    fields: [
      student,
      date,
      { key: "count", label: "Number of obligations", type: "number", value: 1 },
      amount,
      currency,
    ],
  },
  {
    type: "tuition.remove",
    label: "End/remove an override",
    group: "Pricing",
    help: "Committed prices remain; uncommitted lessons use the applicable remaining terms.",
    fields: [{ key: "id", label: "Tuition version", type: "tuition" }],
  },
  {
    type: "receipt.record",
    label: "Record payment or deposit",
    group: "Payments",
    help: "Record money received externally. Pending payments do not count as available credit.",
    fields: [
      student,
      amount,
      currency,
      { key: "date", label: "Payment date", type: "date" },
      { key: "payer", label: "Payer name/reference", optional: true },
      { key: "reference", label: "Receipt reference" },
      { key: "status", label: "Payment status", options: ["settled", "pending", "failed"] },
    ],
  },
  {
    type: "receipt.status",
    label: "Reconcile pending payment",
    group: "Payments",
    help: "Update a pending or failed receipt from the payment provider/bank result.",
    fields: [
      { key: "id", label: "Original receipt", type: "receipt" },
      { key: "status", label: "Result", options: ["settled", "failed"] },
    ],
  },
  ...(["refund", "reverse", "chargeback"] as const).map((action) => ({
    type: `receipt.${action}`,
    label:
      action === "refund"
        ? "Record refund"
        : action === "reverse"
          ? "Reverse incorrect receipt"
          : "Record chargeback",
    group: "Payments",
    help: "Retains the original receipt and records a linked correction. This records an external transaction; it does not move bank funds.",
    fields: [
      { key: "id", label: "Original receipt", type: "receipt" as const },
      amount,
      {
        key: "allocations",
        label: "Shared receipt allocations to correct",
        type: "allocations" as const,
        optional: true,
      },
    ],
  })),
  {
    type: "credit.transfer",
    label: "Transfer available credit",
    group: "Payments",
    help: "Debit the source and credit the destination once in the same currency.",
    fields: [
      student,
      { key: "toCourseId", label: "Destination cohort", type: "course" },
      amount,
      currency,
    ],
  },
  {
    type: "obligation.adjust",
    label: "Adjust a tuition charge",
    group: "Payments",
    help: "Enter a positive addition or negative reduction. The original charge remains in history.",
    fields: [{ key: "id", label: "Charge", type: "obligation" }, amount],
  },
  {
    type: "obligation.invoice",
    label: "Mark charges as invoiced/agreed",
    group: "Payments",
    help: "Locks the agreed terms. Later corrections require an adjustment.",
    fields: [
      { key: "ids", label: "Charges", type: "obligations" },
      { key: "reference", label: "Invoice/agreement reference" },
    ],
  },
  {
    type: "rate.set",
    label: "Set teacher compensation",
    group: "Teachers",
    help: "Rates have explicit dates. Delivery and approved payouts retain their agreed amounts.",
    fields: [
      { key: "teacherId", label: "Teacher", type: "teacher" },
      date,
      until,
      amount,
      currency,
      { key: "basis", label: "Compensation basis", options: ["hour", "lesson", "share"] },
      { key: "minimum", label: "Minimum per meeting", type: "number", value: 0 },
      { key: "extra", label: "Additional meeting/travel fee", type: "number", value: 0 },
    ],
  },
  ...(["approve", "pay", "adjust"] as const).map((action) => ({
    type: `earning.${action}`,
    label:
      action === "approve"
        ? "Approve teacher earnings"
        : action === "pay"
          ? "Record teacher payout"
          : "Adjust teacher earnings",
    group: "Teachers",
    help: "Actual payments and adjustments remain visible alongside the original earning.",
    fields: [
      { key: "id", label: "Teacher earning", type: "earning" as const },
      ...(action === "approve" ? [] : [amount]),
    ],
  })),
  {
    type: "resource.set",
    label: "Set room or online resource",
    group: "Course",
    help: "Capacity and preparation buffers are checked against the timetable.",
    fields: [
      { key: "id", label: "Existing resource", type: "resource", optional: true },
      { key: "name", label: "Resource name" },
      { key: "capacity", label: "Student capacity", type: "number", value: 30 },
      { key: "bufferMinutes", label: "Preparation buffer minutes", type: "number", value: 0 },
    ],
  },
  {
    type: "period.close",
    label: "Close financial period",
    group: "History",
    help: "Corrections to a closed period must be posted as adjustments.",
    fields: [{ key: "date", label: "Close through", type: "date" }],
  },
  {
    type: "renew",
    label: "Refresh future timetable",
    group: "Calendar",
    help: "Extends open-ended forecasts and refreshes financial coverage without duplicating lessons.",
    fields: [],
  },
];

// Advanced commercial and structural edits remain explicit reviewed operations.
operations.push(
  {
    type: "tuition.convert",
    label: "Convert the purchase agreement",
    group: "Pricing",
    help: "Select every affected obligation. Releasing funded or invoiced purchases posts explicit credit adjustments; it never converts currency or moves cash.",
    fields: [
      { ...student, optional: true },
      date,
      { key: "ids", label: "Affected obligations", type: "obligations" },
      amount,
      currency,
      {
        key: "releaseCommitments",
        label: "Credit and replace the selected committed purchases",
        type: "check",
      },
      {
        key: "basis",
        label: "New purchase model",
        options: ["lesson", "hour", "course", "package", "month"],
      },
      { key: "units", label: "Lessons per package", type: "number", value: 1 },
    ],
  },
  {
    type: "course.reorganize",
    label: "Split cohort",
    group: "Course",
    help: "Move every participating student into one of two new cohorts. Existing credit remains in the source account for an explicit transfer or refund. Future exceptions must be resolved first.",
    fields: [
      date,
      { key: "firstName", label: "First destination cohort name" },
      { key: "firstStudents", label: "Students in first destination", type: "students" },
      { key: "secondName", label: "Second destination cohort name" },
    ],
  },
  {
    type: "course.merge",
    label: "Merge cohorts",
    group: "Course",
    help: "The selected cohort supplies the destination timetable and default tuition. Students are deduplicated; source account credit remains available for explicit transfers. Review differing agreements before applying.",
    fields: [
      date,
      { key: "sourceIds", label: "Source cohorts", type: "courses" },
      { key: "name", label: "Destination cohort name" },
    ],
  },
  {
    type: "receipt.shared",
    label: "Record a shared payment",
    group: "Payments",
    help: "Allocate one external receipt across student/cohort accounts. Every allocation uses the receipt currency and must sum to its total.",
    fields: [
      amount,
      currency,
      { key: "date", label: "Payment date", type: "date" },
      { key: "payer", label: "Payer name or reference" },
      { key: "reference", label: "Receipt reference" },
      { key: "allocations", label: "Student and cohort allocations", type: "allocations" },
    ],
  },
);

operations.push(
  {
    type: "earning.advance",
    label: "Record an approved teacher advance",
    group: "Teachers",
    help: "Records a payout for future delivery and locks its agreed amount. Delivery confirmation remains separate.",
    fields: [
      { key: "id", label: "Future earning", type: "earning" },
      amount,
      { key: "reference", label: "Payment reference" },
    ],
  },
  {
    type: "earning.recover",
    label: "Record a teacher overpayment recovery",
    group: "Teachers",
    help: "Record money returned by the teacher after a compensation adjustment. The original payout remains in history.",
    fields: [
      { key: "id", label: "Overpaid earning", type: "earning" },
      amount,
      { key: "reference", label: "Recovery reference" },
    ],
  },
);

operations.push({
  type: "course.timezone",
  label: "Change cohort timezone",
  group: "Calendar",
  help: "Changes the one timezone used by every timetable and lesson in this cohort. Preserve booked instants or keep the same clock times explicitly. Converted weekly rules use the new cohort timezone; already booked occurrences are preserved when daylight-saving calendars differ.",
  fields: [
    date,
    { key: "timezone", label: "New timezone" },
    {
      key: "preserveInstant",
      label: "Preserve booked meeting times",
      type: "check",
      value: true,
    },
  ],
});
for (const operation of operations) {
  if (operation.type === "course.edit")
    operation.fields.push(
      { key: "languageCode", label: "Course language", type: "language", optional: true },
      { key: "level", label: "Level", optional: true },
      { key: "color", label: "Color (hex)", optional: true },
    );
  if (operation.type === "session.edit")
    operation.fields.push({
      key: "teacherMinutes",
      label: "Teaching participation",
      type: "participation",
      optional: true,
    });
}

for (const operation of operations) {
  if (["tuition.set", "tuition.convert"].includes(operation.type))
    operation.help +=
      " Month means a calendar-month subscription, including months without lessons. Any participating part of a month has the full fee; use an explicit adjustment for proration. Change purchase models at month boundaries.";
}
