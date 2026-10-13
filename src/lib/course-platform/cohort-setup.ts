import {
  addDays,
  instantFor,
  localTime,
  type Command,
  type Course,
  type Tuition,
} from "./domain.ts";
import { validCourseLanguage } from "./languages.ts";
import {
  learningFeatures,
  validLearningFeatures,
  type LearningFeatures,
} from "./learning-features.ts";

export type SetupPerson = { id: string; name: string; email?: string; status?: string };
export type SetupTimetable = {
  id: string;
  subject: string;
  days: number[];
  time: string;
  minutes: string;
  every: string;
  from: string;
  end: string;
  timezone: string;
  teachers: string[];
};
export type SetupStudent = SetupPerson & {
  from: string;
  amount: string;
  paid: string;
  paymentDate: string;
  reference: string;
};
export type CohortSetupDraft = {
  learningFeatures: LearningFeatures;
  id: string;
  name: string;
  level: string;
  languageCode: string;
  color: string;
  start: string;
  end: string;
  endRule: Course["endRule"];
  target: string;
  payExcusedStudents: boolean;
  timezone: string;
  timetables: SetupTimetable[];
  students: SetupStudent[];
  currency: string;
  amount: string;
  basis: Tuition["basis"];
  units: string;
  dueDays: string;
  rates: Record<string, { amount: string; currency: string; basis: "hour" | "lesson" }>;
  status: "draft" | "active";
};

export function setupCurrencyDigits(currency: string) {
  const code = currency.trim().toUpperCase();
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  if (
    !/^[A-Z]{3}$/.test(code) ||
    (intl.supportedValuesOf && !intl.supportedValuesOf("currency").includes(code))
  )
    throw new Error("Choose a valid three-letter currency code");
  return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions()
    .maximumFractionDigits!;
}

/** Reject excess precision rather than quietly rounding a payment. */
export function setupMoney(value: string, currency: string) {
  const digits = setupCurrencyDigits(currency);
  const text = value.trim();
  if (!/^\d+(\.\d+)?$/.test(text) || (text.split(".")[1]?.length ?? 0) > digits)
    throw new Error(
      `Enter a non-negative amount with up to ${digits} decimal places for ${currency}`,
    );
  const [whole, fraction = ""] = text.split(".");
  const result = Number(whole) * 10 ** digits + Number(fraction.padEnd(digits, "0"));
  if (!Number.isSafeInteger(result)) throw new Error("Amount is too large");
  return result;
}

export function setupPrice(amount: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(
    amount / 10 ** setupCurrencyDigits(currency),
  );
}

export function newSetupTimetable(): SetupTimetable {
  return {
    id: crypto.randomUUID(),
    subject: "",
    days: [],
    time: "17:00",
    minutes: "60",
    every: "1",
    from: "",
    end: "",
    timezone: "",
    teachers: [],
  };
}

export function newCohortSetup(timezone: string, now = new Date().toISOString()): CohortSetupDraft {
  return {
    id: crypto.randomUUID(),
    name: "",
    learningFeatures: learningFeatures(),
    level: "",
    languageCode: "",
    color: "#74a9d8",
    start: localTime(now, timezone).slice(0, 10),
    end: "",
    endRule: "date",
    target: "0",
    payExcusedStudents: false,
    timezone,
    timetables: [newSetupTimetable()],
    students: [],
    currency: "AED",
    amount: "",
    basis: "lesson",
    units: "1",
    dueDays: "0",
    rates: {},
    status: "active",
  };
}

export function setupStudent(person: SetupPerson, now = new Date().toISOString()): SetupStudent {
  return {
    ...person,
    from: "",
    amount: "",
    paid: "0",
    paymentDate: now.slice(0, 10),
    reference: "",
  };
}

/** Blank dates inherit automatically; dates copied from the old beginning follow it too. */
export function updateCohortSetup(
  draft: CohortSetupDraft,
  changes: Partial<CohortSetupDraft>,
): CohortSetupDraft {
  const next = { ...draft, ...changes };
  if (changes.start && changes.start !== draft.start) {
    next.timetables = next.timetables.map((t) => ({
      ...t,
      from: t.from === draft.start ? changes.start! : t.from,
    }));
    next.students = next.students.map((s) => ({
      ...s,
      from: s.from === draft.start ? changes.start! : s.from,
    }));
  }
  return next;
}

function date(value: string, label: string) {
  const parsed = new Date(`${value}T12:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  )
    throw new Error(`Choose a valid ${label}`);
}
function integer(value: string, min: number, max: number, label: string) {
  const number = Number(value);
  if (!value.trim() || !Number.isInteger(number) || number < min || number > max)
    throw new Error(`${label} must be a whole number from ${min} to ${max}`);
  return number;
}

/** Each step validates its own fields; final review validates the complete draft again. */
export function validateSetupStep(
  draft: CohortSetupDraft,
  step: number,
  now = new Date().toISOString(),
  teacherId?: string,
) {
  if (step === 0) {
    if (!validLearningFeatures(draft.learningFeatures))
      throw new Error("Choose valid cohort scoring options");
    if (!draft.name.trim()) throw new Error("Enter a cohort name");
    if (!validCourseLanguage(draft.languageCode)) throw new Error("Choose a course language");
    new Intl.DateTimeFormat("en", { timeZone: draft.timezone });
    date(draft.start, "beginning date");
    if (!["date", "sessions", "minutes"].includes(draft.endRule))
      throw new Error("Choose how the course finishes");
    if (draft.endRule !== "date") integer(draft.target, 1, 10000000, "Teaching target");
    if (typeof draft.payExcusedStudents !== "boolean")
      throw new Error("Choose a valid excused attendance pay policy");
    if (draft.end) {
      date(draft.end, "ending date");
      if (draft.end < draft.start)
        throw new Error("The ending date must be on or after the beginning date");
    }
  }
  if (step === 1) {
    for (const [index, timetable] of draft.timetables.entries()) {
      const label = `Timetable ${index + 1}`;
      if (!timetable.subject.trim()) throw new Error(`${label}: enter a subject`);
      if (
        !timetable.days.length ||
        new Set(timetable.days).size !== timetable.days.length ||
        timetable.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)
      )
        throw new Error(`${label}: choose weekdays`);
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(timetable.time))
        throw new Error(`${label}: choose a lesson time`);
      integer(timetable.minutes, 15, 1440, `${label} duration`);
      integer(timetable.every, 1, 52, `${label} repeat interval`);
      if (timetable.timezone && timetable.timezone !== draft.timezone)
        throw new Error(`${label}: all timetables must use the cohort timezone`);
      const from = timetable.from || draft.start,
        end = timetable.end || draft.end;
      date(from, "timetable beginning date");
      if (from < draft.start || (draft.end && from > draft.end))
        throw new Error(`${label}: beginning date must be within the cohort dates`);
      if (end) {
        date(end, "timetable ending date");
        if (end < from || (draft.end && end > draft.end))
          throw new Error(`${label}: ending date must be within the cohort dates`);
      }
    }
  }
  if (step === 2) {
    if (new Set(draft.students.map((s) => s.id)).size !== draft.students.length)
      throw new Error("A student can only be added once");
    for (const student of draft.students) {
      const from = student.from || draft.start;
      date(from, "student joining date");
      if (from < draft.start || (draft.end && from > draft.end))
        throw new Error(`${student.name}: joining date must be within the cohort dates`);
    }
  }
  if (step === 3) {
    const fullPrice = setupMoney(draft.amount, draft.currency);
    integer(draft.dueDays, 0, 365, "Payment lead time");
    if (draft.basis === "package") integer(draft.units, 1, 10000, "Package size");
    for (const student of draft.students) {
      if (student.amount.trim() && setupMoney(student.amount, draft.currency) > fullPrice)
        throw new Error(
          `${student.name}: the discounted price cannot exceed the full cohort price`,
        );
      const paid = setupMoney(student.paid, draft.currency);
      if (paid > 0) {
        date(student.paymentDate, "payment date");
        if (student.paymentDate > now.slice(0, 10))
          throw new Error(`${student.name}: payment date must be today or earlier (UTC)`);
        if (!student.reference.trim())
          throw new Error(`${student.name}: enter a receipt reference for the payment`);
      }
    }
    if (!teacherId)
      for (const rateTeacherId of new Set(draft.timetables.flatMap((t) => t.teachers))) {
        const rate = draft.rates[rateTeacherId];
        if (rate?.amount.trim()) setupMoney(rate.amount, rate.currency);
      }
  }
}

/** Stable command identities keep retries safe, including a lost save response. */
export function buildCohortSetupCommands(
  draft: CohortSetupDraft,
  now = new Date().toISOString(),
  teacherId?: string,
): Command[] {
  for (let step = 0; step < 4; step++) validateSetupStep(draft, step, now, teacherId);
  if (draft.status === "active" && !draft.timetables.length)
    throw new Error("Add at least one timetable before activating, or save the cohort as a draft");
  const commands: Command[] = [];
  const today = localTime(now, draft.timezone).slice(0, 10);
  if (teacherId && draft.start < today) throw new Error("Choose a beginning date today or later");
  const command = (key: string, type: string, data: Command["data"], creation = false) => {
    const startedToday =
      type === "plan.set" &&
      data.days.includes(new Date(`${data.from}T12:00Z`).getUTCDay()) &&
      instantFor(`${data.from}T${data.time}`, data.timezone) <= now;
    commands.push({
      id: `${draft.id}/${key}`,
      type,
      ...(creation ? {} : { courseId: draft.id }),
      reason: `Set up ${draft.name.trim()}`.slice(0, 1000),
      data:
        typeof data.from === "string" && (data.from < today || startedToday)
          ? { ...data, historical: true }
          : data,
    });
  };
  const subjects = new Map<string, { id: string; name: string }>();
  for (const t of draft.timetables) {
    const key = t.subject.trim().toLowerCase();
    if (!subjects.has(key)) subjects.set(key, { id: t.id, name: t.subject.trim() });
  }
  command(
    "cohort",
    "course.create",
    {
      id: draft.id,
      name: draft.name.trim(),
      learningFeatures: { ...draft.learningFeatures },
      languageCode: draft.languageCode,
      start: draft.start,
      end: draft.end || null,
      endRule: draft.endRule,
      target: draft.endRule === "date" ? 0 : Number(draft.target),
      payExcusedStudents: draft.payExcusedStudents,
      timezone: draft.timezone,
      subjects: [...subjects.values()],
      dueDays: Number(draft.dueDays),
    },
    true,
  );
  command("details", "course.edit", { level: draft.level.trim(), color: draft.color });
  for (const t of draft.timetables) {
    command(`timetable/${t.id}`, "plan.set", {
      series: t.id,
      subjectId: subjects.get(t.subject.trim().toLowerCase())!.id,
      from: t.from || draft.start,
      until: t.end || draft.end ? addDays(t.end || draft.end, 1) : null,
      days: t.days,
      time: t.time,
      minutes: Number(t.minutes),
      every: Number(t.every),
      anchor: t.from || draft.start,
      timezone: draft.timezone,
      teachers: teacherId ? [teacherId] : t.teachers,
    });
  }
  const until = draft.end ? addDays(draft.end, 1) : null;
  const currency = draft.currency.trim().toUpperCase();
  const tuition = {
    from: draft.start,
    until,
    amount: setupMoney(draft.amount, currency),
    currency,
    basis: draft.basis,
    units: draft.basis === "package" ? Number(draft.units) : 1,
  };
  command("tuition", "tuition.set", tuition);
  for (const student of draft.students) {
    command(`enrollment/${student.id}`, "enrollment.set", {
      studentId: student.id,
      from: student.from || draft.start,
      until,
    });
    if (student.amount.trim())
      command(`tuition/${student.id}`, "tuition.set", {
        ...tuition,
        from: student.from || draft.start,
        studentId: student.id,
        discountedAmount: setupMoney(student.amount, currency),
      });
    const paid = setupMoney(student.paid, currency);
    if (paid > 0)
      command(`receipt/${student.id}`, "receipt.record", {
        studentId: student.id,
        amount: paid,
        currency,
        date: student.paymentDate,
        reference: student.reference.trim(),
        payer: student.name,
        status: "settled",
      });
  }
  if (teacherId && draft.timetables.length) {
    // Revenue share follows exact student prices for every tuition purchase model.
    // Ignore manual rates restored from setups saved before automatic compensation.
    command(`rate/${teacherId}`, "rate.set", {
      teacherId,
      from: draft.start,
      until,
      amount: 10000,
      currency,
      basis: "share",
    });
  } else if (!teacherId)
    for (const rateTeacherId of new Set(draft.timetables.flatMap((t) => t.teachers))) {
      const rate = draft.rates[rateTeacherId];
      if (rate?.amount.trim())
        command(`rate/${rateTeacherId}`, "rate.set", {
          teacherId: rateTeacherId,
          from: draft.start,
          until,
          amount: setupMoney(rate.amount, rate.currency),
          currency: rate.currency.trim().toUpperCase(),
          basis: rate.basis,
        });
    }
  if (draft.status === "active") command("activate", "course.status", { status: "active" });
  if (commands.length > 250)
    throw new Error(
      "This setup exceeds the save limit. Create the cohort with fewer students, then add the remaining students afterward.",
    );
  return commands;
}
