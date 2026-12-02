import assert from "node:assert/strict";
import { test } from "node:test";
import type { StudentPortalData } from "./portal-api";
import { emptyState } from "./course-platform/domain.ts";
import { cohortPerformance } from "./performance.ts";
import { weightedAttendanceRate } from "./student-performance.ts";
import {
  studentAttendanceAttentionItems,
  studentAttendanceEnabled,
  studentBillingRunway,
  studentHomeworkOverview,
  studentHomeworkSummary,
  studentNextLesson,
  studentOverviewData,
  studentPendingEvaluations,
  studentUpcomingLessons,
  studentWeekStrip,
} from "./student-overview.ts";

const now = new Date("2026-10-01T12:00:00Z");

test("homework warnings include older exceptions and prioritize incomplete work", () => {
  const records = [
    { startsAt: "2026-10-01T10:00:00Z", status: "completed" },
    { startsAt: "2026-09-28T10:00:00Z", status: "poor" },
    { startsAt: "2026-09-25T10:00:00Z", status: "incomplete" },
    { startsAt: "2026-09-24T10:00:00Z", status: "poor" },
  ] as const;
  assert.deepEqual(studentHomeworkSummary([...records], now.getTime()), {
    total: 4,
    incomplete: 1,
    poor: 2,
    tone: "red",
  });
  assert.deepEqual(
    studentHomeworkSummary(
      records.filter((r) => r.status !== "incomplete"),
      now.getTime(),
    ),
    {
      total: 3,
      incomplete: 0,
      poor: 2,
      tone: "yellow",
    },
  );
  assert.deepEqual(
    studentHomeworkSummary(
      records.filter((r) => r.status === "completed"),
      now.getTime(),
    ),
    {
      total: 1,
      incomplete: 0,
      poor: 0,
      tone: "neutral",
    },
  );
});

test("upcoming, unassigned and invalid homework dates do not create warnings or completed totals", () => {
  assert.deepEqual(
    studentHomeworkSummary(
      [
        { startsAt: "2026-10-02T10:00:00Z", status: "incomplete" },
        { startsAt: "2026-10-02T10:00:00Z", status: "poor" },
        { startsAt: "2026-09-28T10:00:00Z", status: "not_assigned" },
        { startsAt: "invalid", status: "incomplete" },
      ],
      now.getTime(),
    ),
    { total: 0, incomplete: 0, poor: 0, tone: "neutral" },
  );
  assert.deepEqual(studentHomeworkSummary([], now.getTime()), {
    total: 0,
    incomplete: 0,
    poor: 0,
    tone: "neutral",
  });
});

function fixture(): StudentPortalData {
  const ids = ["current", "ended", "paused", "future", "archived", "draft", "other"];
  const classes = ids.map((id) => ({
    id: `class-${id}`,
    engineId: id,
    name: id,
    status: id === "archived" ? "archived" : id === "draft" ? "draft" : "active",
    startsOn: "2026-01-01",
    endsOn: "",
    subjects: [{ id: `subject-${id}` }],
  })) as StudentPortalData["classes"];
  return {
    classes,
    courses: {
      now: now.toISOString(),
      identities: {},
      balances: ids.map((courseId) => ({ courseId, studentId: "student" })),
      state: {
        ...emptyState(),
        courses: ids.map((id) => ({ id, timezone: "UTC" })),
        enrollments: ids.map((courseId) => ({
          courseId,
          studentId: courseId === "other" ? "someone-else" : "student",
          from: courseId === "future" ? "2026-11-01" : "2026-01-01",
          until: courseId === "ended" ? "2026-10-01" : null,
          pauses: courseId === "paused" ? [{ from: "2026-10-01", until: null }] : [],
        })),
      },
    },
    lessons: ids.map((id) => ({
      id: `lesson-${id}`,
      classId: `class-${id}`,
      status: "scheduled",
      startsAt: "2026-10-02T12:00:00Z",
    })),
    attendanceRecords: ids.map((id) => ({
      lessonId: `lesson-${id}`,
      classId: `class-${id}`,
      status: id === "current" ? "present" : "absent",
      startsAt: "2026-09-01T12:00:00Z",
    })),
    homeworkRecords: ids.map((id) => ({
      lessonId: `lesson-${id}`,
      classId: `class-${id}`,
      status: id === "current" ? "completed" : "incomplete",
      startsAt: "2026-09-01T12:00:00Z",
    })),
    performanceRecords: ids.map((id) => ({ classId: `class-${id}`, score: 90 })),
    announcements: [...ids.map((id) => ({ classId: `class-${id}` })), { id: "general" }],
    billing: null,
    billings: ids.map((id) => ({ classId: `class-${id}` })),
    payments: [],
    lessonCoverage: [],
    exams: [],
    certificates: [],
  } as unknown as StudentPortalData;
}

test("overview cards include only active cohorts with a current student enrollment", () => {
  const original = fixture();
  const data = studentOverviewData(original, "student", now);
  assert.deepEqual(
    data.classes.map((c) => c.id),
    ["class-current"],
  );
  for (const rows of [data.lessons, data.homeworkRecords, data.performanceRecords, data.billings]) {
    assert.deepEqual(
      rows.map((r) => r.classId),
      ["class-current"],
    );
  }
  assert.equal(weightedAttendanceRate(data.attendanceRecords, now.getTime()), 100);
  assert.equal(cohortPerformance(data, "class-current", now.getTime()).overall, 97);
  assert.deepEqual(
    data.announcements.map((a) => a.classId),
    ["class-current", undefined],
  );
  assert.deepEqual(
    data.courses?.balances.map((a) => a.courseId),
    ["current"],
  );
  assert.equal(data.billing?.classId, "class-current");
  assert.equal(original.classes.length, 7);
  assert.equal(original.courses?.balances.length, 7);
  assert.equal(original.homeworkRecords.length, 7);
});

test("next lesson includes a future enrollment while current summaries stay empty", () => {
  const data = fixture();
  data.classes = data.classes.filter((c) => c.engineId === "future");
  data.classes[0].startsOn = "2026-11-01";
  data.lessons = [
    {
      ...data.lessons[0],
      id: "first-future-lesson",
      classId: "class-future",
      startsAt: "2026-11-01T10:00:00Z",
    },
  ];
  assert.equal(studentOverviewData(data, "student", now).lessons.length, 0);
  assert.equal(studentNextLesson(data, "student", now)?.id, "first-future-lesson");
  assert.equal(studentNextLesson(data, "former-student", now), undefined);
  data.classes[0].status = "finished";
  assert.equal(studentNextLesson(data, "student", now), undefined);
});

test("next lesson sorts current and upcoming lessons and excludes cancelled and inactive cohorts", () => {
  const data = fixture();
  for (const lesson of data.lessons) lesson.startsAt = "2026-11-02T10:00:00Z";
  const upcoming = data.lessons.find((l) => l.classId === "class-future")!;
  upcoming.startsAt = "2026-11-01T10:00:00Z";
  const originalOrder = data.lessons.map((l) => l.id);
  assert.equal(studentNextLesson(data, "student", now)?.id, upcoming.id);
  upcoming.status = "cancelled";
  assert.equal(studentNextLesson(data, "student", now)?.classId, "class-current");
  data.lessons.find((l) => l.classId === "class-current")!.startsAt = "2026-09-01T10:00:00Z";
  assert.equal(studentNextLesson(data, "student", now), undefined);
  assert.deepEqual(
    data.lessons.map((l) => l.id),
    originalOrder,
  );
});

test("studentUpcomingLessons returns sorted upcoming lessons up to the requested limit", () => {
  const data = fixture();
  data.lessons = [
    {
      id: "l-3",
      classId: "class-current",
      className: "current",
      subjectName: "Speaking",
      title: "Speaking",
      startsAt: "2026-10-08T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "l-past",
      classId: "class-current",
      className: "current",
      subjectName: "Past",
      title: "Past",
      startsAt: "2026-09-20T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "l-1",
      classId: "class-current",
      className: "current",
      subjectName: "Reading",
      title: "Reading",
      startsAt: "2026-10-03T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "l-cancelled",
      classId: "class-current",
      className: "current",
      subjectName: "Cancelled",
      title: "Cancelled",
      startsAt: "2026-10-04T10:00:00Z",
      durationMinutes: 60,
      status: "cancelled",
    },
    {
      id: "l-2",
      classId: "class-current",
      className: "current",
      subjectName: "Listening",
      title: "Listening",
      startsAt: "2026-10-05T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "l-4",
      classId: "class-current",
      className: "current",
      subjectName: "Writing",
      title: "Writing",
      startsAt: "2026-10-10T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
  ];
  assert.deepEqual(
    studentUpcomingLessons(data, "student", now, 3).map((l) => l.id),
    ["l-1", "l-2", "l-3"],
  );
  assert.deepEqual(studentUpcomingLessons(data, "student", now, 0), []);
});

test("students without an active cohort see empty summaries instead of historical data", () => {
  const data = studentOverviewData(fixture(), "former-student", now);
  assert.equal(data.classes.length, 0);
  assert.equal(data.lessons.length, 0);
  assert.equal(data.attendanceRecords.length, 0);
  assert.equal(data.homeworkRecords.length, 0);
  assert.equal(data.performanceRecords.length, 0);
  assert.equal(data.courses?.balances.length, 0);
  assert.equal(data.billing, null);
  assert.deepEqual(
    data.announcements.map((a) => a.id),
    ["general"],
  );
});

test("legacy and demo cohorts exclude draft, archived, completed and upcoming classes", () => {
  const original = fixture();
  delete original.courses;
  original.classes.find((c) => c.id === "class-ended")!.endsOn = "2026-09-30";
  original.classes.find((c) => c.id === "class-future")!.startsOn = "2026-11-01";
  original.classes = original.classes.filter(
    (c) => !["class-paused", "class-other"].includes(c.id),
  );
  const data = studentOverviewData(original, "student", now);
  assert.deepEqual(
    data.classes.map((c) => c.id),
    ["class-current"],
  );
  assert.equal(data.billings.length, 1);
  assert.equal(data.billing?.classId, "class-current");
});

test("multiple current cohorts remain visible and account counts use engine identities", () => {
  const original = fixture();
  original.courses!.state.enrollments.find((e) => e.courseId === "paused")!.pauses = [];
  const data = studentOverviewData(original, "student", now);
  assert.deepEqual(
    data.classes.map((c) => c.id),
    ["class-current", "class-paused"],
  );
  assert.deepEqual(
    data.courses?.balances.map((a) => a.courseId),
    ["current", "paused"],
  );
  assert.equal(data.billings.length, 2);
  assert.equal(data.billing, null);
});

test("finished cohorts leave every current overview summary while keeping the original history", () => {
  const original = fixture();
  original.classes.find((c) => c.id === "class-current")!.status = "finished";
  const overview = studentOverviewData(original, "student", now);
  assert.equal(overview.classes.length, 0);
  assert.equal(overview.lessons.length, 0);
  assert.equal(overview.homeworkRecords.length, 0);
  assert.equal(overview.attendanceRecords.length, 0);
  assert.equal(overview.performanceRecords.length, 0);
  assert.equal(overview.billings.length, 0);
  assert.equal(overview.courses?.balances.length, 0);
  assert.equal(original.classes.find((c) => c.id === "class-current")!.status, "finished");
  assert.ok(original.homeworkRecords.some((h) => h.classId === "class-current"));
});

test("attendance setting includes upcoming enrollment without including future results", () => {
  const data = fixture();
  data.classes = data.classes.filter((c) => c.engineId === "future");
  assert.equal(studentAttendanceEnabled(data, "student", now), true);
  assert.equal(studentOverviewData(data, "student", now).attendanceRecords.length, 0);
  data.courses!.state.courses.find((c) => c.id === "future")!.learningFeatures = {
    attendance: false,
    classwork: true,
    homework: true,
    exams: true,
  };
  assert.equal(studentAttendanceEnabled(data, "student", now), false);
  assert.equal(studentAttendanceEnabled(data, "unrelated", now), null);
  data.classes[0].status = "finished";
  assert.equal(studentAttendanceEnabled(data, "student", now), null);
});

test("studentWeekStrip builds Mon–Sun in displayZone, counts scheduled dots, and marks next lesson", () => {
  // 2026-10-01 is Thursday. Week Mon–Sun is 2026-09-28 .. 2026-10-04.
  const empty = fixture();
  empty.lessons = [];
  const emptyStrip = studentWeekStrip(empty, "student", now, "UTC");
  assert.equal(emptyStrip.nextLesson, undefined);
  assert.equal(emptyStrip.days.length, 7);
  assert.deepEqual(
    emptyStrip.days.map((d) => ({
      dateKey: d.dateKey,
      dots: d.dots,
      isToday: d.isToday,
      isPast: d.isPast,
      isNext: d.isNext,
    })),
    [
      { dateKey: "2026-09-28", dots: 0, isToday: false, isPast: true, isNext: false },
      { dateKey: "2026-09-29", dots: 0, isToday: false, isPast: true, isNext: false },
      { dateKey: "2026-09-30", dots: 0, isToday: false, isPast: true, isNext: false },
      { dateKey: "2026-10-01", dots: 0, isToday: true, isPast: false, isNext: false },
      { dateKey: "2026-10-02", dots: 0, isToday: false, isPast: false, isNext: false },
      { dateKey: "2026-10-03", dots: 0, isToday: false, isPast: false, isNext: false },
      { dateKey: "2026-10-04", dots: 0, isToday: false, isPast: false, isNext: false },
    ],
  );
  assert.equal(emptyStrip.days[0].weekdayDate.getUTCDay(), 1);
  assert.equal(emptyStrip.days[6].weekdayDate.getUTCDay(), 0);

  const data = fixture();
  data.lessons = [
    {
      id: "mon-past",
      classId: "class-current",
      className: "current",
      subjectName: "Math",
      title: "Mon",
      startsAt: "2026-09-28T09:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "thu-cancelled",
      classId: "class-current",
      className: "current",
      subjectName: "Math",
      title: "Cancelled",
      startsAt: "2026-10-01T15:00:00Z",
      durationMinutes: 60,
      status: "cancelled",
    },
    {
      // 2026-10-01T22:00:00Z is 2026-10-02 02:00 in Asia/Dubai (+04:00)
      id: "dubai-friday-1",
      classId: "class-current",
      className: "current",
      subjectName: "Math",
      title: "Late UTC",
      startsAt: "2026-10-01T22:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "dubai-friday-2",
      classId: "class-future",
      className: "future",
      subjectName: "Physics",
      title: "Second Fri",
      startsAt: "2026-10-02T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "other-student",
      classId: "class-other",
      className: "other",
      subjectName: "Chem",
      title: "Unenrolled",
      startsAt: "2026-10-02T11:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
  ];
  const dubaiStrip = studentWeekStrip(data, "student", now, "Asia/Dubai");
  assert.equal(dubaiStrip.nextLesson?.id, "dubai-friday-1");
  assert.equal(dubaiStrip.days.find((d) => d.dateKey === "2026-09-28")?.dots, 1);
  assert.equal(dubaiStrip.days.find((d) => d.dateKey === "2026-10-01")?.dots, 0);
  const fri = dubaiStrip.days.find((d) => d.dateKey === "2026-10-02")!;
  assert.equal(fri.dots, 2);
  assert.equal(fri.isNext, true);

  // When next lesson is in a future week, none of this week's days have isNext: true
  data.lessons = [
    {
      id: "next-week",
      classId: "class-current",
      className: "current",
      subjectName: "Math",
      title: "Next week",
      startsAt: "2026-10-08T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
  ];
  const nextWeekStrip = studentWeekStrip(data, "student", now, "UTC");
  assert.equal(nextWeekStrip.nextLesson?.id, "next-week");
  assert.ok(nextWeekStrip.days.every((d) => !d.isNext));
});

test("studentHomeworkOverview handles empty, healthy, and mixed attention items sorted newest-first", () => {
  assert.deepEqual(studentHomeworkOverview([], now.getTime()), {
    total: 0,
    completed: 0,
    incomplete: 0,
    poor: 0,
    rate: null,
    tone: "neutral",
    attentionItems: [],
  });

  assert.deepEqual(
    studentHomeworkOverview(
      [{ lessonId: "l1", startsAt: "2026-09-28T10:00:00Z", status: "completed" }],
      now.getTime(),
    ),
    {
      total: 1,
      completed: 1,
      incomplete: 0,
      poor: 0,
      rate: 100,
      tone: "neutral",
      attentionItems: [],
    },
  );

  const mixed = [
    { lessonId: "l-old-poor", startsAt: "2026-09-20T10:00:00Z", status: "poor" },
    { lessonId: "l-future", startsAt: "2026-10-05T10:00:00Z", status: "incomplete" },
    { lessonId: "l-unassigned", startsAt: "2026-09-25T10:00:00Z", status: "not_assigned" },
    { lessonId: "l-mid-inc", startsAt: "2026-09-26T10:00:00Z", status: "incomplete" },
    { lessonId: "l-new-poor", startsAt: "2026-09-30T10:00:00Z", status: "poor" },
    { lessonId: "l-ok-1", startsAt: "2026-09-29T10:00:00Z", status: "completed" },
    { lessonId: "l-ok-2", startsAt: "2026-09-22T10:00:00Z", status: "completed" },
    { lessonId: "l-invalid", startsAt: "invalid", status: "incomplete" },
  ] as const;

  assert.deepEqual(studentHomeworkOverview([...mixed], now.getTime()), {
    total: 5,
    completed: 2,
    incomplete: 1,
    poor: 2,
    rate: 40,
    tone: "red",
    attentionItems: [
      { lessonId: "l-new-poor", startsAt: "2026-09-30T10:00:00Z", status: "poor" },
      { lessonId: "l-mid-inc", startsAt: "2026-09-26T10:00:00Z", status: "incomplete" },
      { lessonId: "l-old-poor", startsAt: "2026-09-20T10:00:00Z", status: "poor" },
    ],
  });

  const yellowOnly = studentHomeworkOverview(
    mixed.filter((r) => r.status !== "incomplete"),
    now.getTime(),
  );
  assert.equal(yellowOnly.tone, "yellow");
  assert.equal(yellowOnly.rate, 50);
});

test("studentAttendanceAttentionItems excludes healthy, cancelled, and future records and sorts newest-first", () => {
  assert.deepEqual(studentAttendanceAttentionItems([], now.getTime()), []);
  assert.deepEqual(
    studentAttendanceAttentionItems(
      [
        {
          lessonId: "present",
          startsAt: "2026-09-25T10:00:00Z",
          status: "present",
          lessonStatus: "completed",
        },
        {
          lessonId: "excused",
          startsAt: "2026-09-26T10:00:00Z",
          status: "excused",
          lessonStatus: "completed",
        },
        {
          lessonId: "unmarked",
          startsAt: "2026-09-27T10:00:00Z",
          status: null,
          lessonStatus: "scheduled",
        },
        {
          lessonId: "cancelled-absent",
          startsAt: "2026-09-28T10:00:00Z",
          status: "absent",
          lessonStatus: "cancelled",
        },
        {
          lessonId: "future-absent",
          startsAt: "2026-10-05T10:00:00Z",
          status: "absent",
          lessonStatus: "scheduled",
        },
        {
          lessonId: "old-late",
          startsAt: "2026-09-20T10:00:00Z",
          status: "late",
          lessonStatus: "completed",
        },
        {
          lessonId: "new-absent",
          startsAt: "2026-09-29T10:00:00Z",
          status: "absent",
          lessonStatus: "scheduled",
        },
      ],
      now.getTime(),
    ),
    [
      { lessonId: "new-absent", startsAt: "2026-09-29T10:00:00Z", status: "absent" },
      { lessonId: "old-late", startsAt: "2026-09-20T10:00:00Z", status: "late" },
    ],
  );
});

test("studentBillingRunway computes 8-capsule runway across multi-cohort course balances", () => {
  const data = fixture();
  const makeSessions = (courseId: string, dates: string[]) =>
    dates.map((date, idx) => ({
      id: `${courseId}-s${idx}`,
      courseId,
      subjectId: `subject-${courseId}`,
      series: null,
      date,
      startsAt: `${date}T10:00:00Z`,
      timezone: "UTC",
      minutes: 60,
      actualMinutes: null,
      teachers: [],
      resourceId: null,
      status: "planned" as const,
      exception: false,
      predecessors: [],
      studentCharge: true,
      teacherPay: true,
      reason: "",
    }));
  const makeObligations = (courseId: string, dates: string[]) =>
    dates.map((date, idx) => ({
      id: `${courseId}-o${idx}`,
      courseId,
      studentId: "student",
      basis: "lesson" as const,
      date,
      sessionIds: [`${courseId}-s${idx}`],
      amount: 100,
      currency: "USD",
    }));

  const coveredDates = [
    "2026-09-20", // past, excluded from upcoming runway
    "2026-10-01",
    "2026-10-02",
    "2026-10-03",
    "2026-10-04",
    "2026-10-05",
    "2026-10-06",
    "2026-10-07",
    "2026-10-08",
    "2026-10-09",
  ];
  const lowDates = ["2026-10-01", "2026-10-03", "2026-10-05", "2026-10-07"];

  data.courses = {
    now: now.toISOString(),
    identities: {},
    state: {
      ...emptyState(),
      courses: [
        { id: "c-covered", name: "Math A", timezone: "UTC", subjects: [] },
        { id: "c-low", name: "Physics B", timezone: "UTC", subjects: [] },
        { id: "c-uncovered", name: "History C", timezone: "UTC", subjects: [] },
        { id: "c-no-upcoming-paid", name: "Art D", timezone: "UTC", subjects: [] },
      ] as unknown as NonNullable<StudentPortalData["courses"]>["state"]["courses"],
      sessions: [
        ...makeSessions("c-covered", coveredDates),
        ...makeSessions("c-low", lowDates),
        ...makeSessions("c-uncovered", ["2026-10-02"]),
      ],
      obligations: [
        ...makeObligations("c-covered", coveredDates),
        ...makeObligations("c-low", lowDates),
        ...makeObligations("c-uncovered", ["2026-10-02"]),
      ] as unknown as NonNullable<StudentPortalData["courses"]>["state"]["obligations"],
    },
    balances: [
      {
        courseId: "c-covered",
        studentId: "student",
        currency: "USD",
        received: 1000,
        allocated: 1000,
        credit: 0,
        accountFunds: 0,
        outstanding: 0,
        dueNow: 0,
        paidThrough: "2026-10-09",
        nextUnpaid: null,
        status: "current",
        coverage: coveredDates.map((_, idx) => ({
          id: `c-covered-o${idx}`,
          amount: 100,
          paid: 100,
          remaining: 0,
        })),
      },
      {
        courseId: "c-low",
        studentId: "student",
        currency: "EUR",
        received: 250,
        allocated: 250,
        credit: 0,
        accountFunds: 0,
        outstanding: 150,
        dueNow: 0,
        paidThrough: "2026-10-03",
        nextUnpaid: "2026-10-05",
        status: "current",
        coverage: [
          { id: "c-low-o0", amount: 100, paid: 100, remaining: 0 },
          { id: "c-low-o1", amount: 100, paid: 100, remaining: 0 },
          { id: "c-low-o2", amount: 100, paid: 50, remaining: 50 },
          { id: "c-low-o3", amount: 100, paid: 0, remaining: 100 },
        ],
      },
      {
        courseId: "c-uncovered",
        studentId: "student",
        currency: "USD",
        received: 0,
        allocated: 0,
        credit: 0,
        accountFunds: 0,
        outstanding: 100,
        dueNow: 100,
        paidThrough: null,
        nextUnpaid: "2026-10-02",
        status: "overdue",
        coverage: [{ id: "c-uncovered-o0", amount: 100, paid: 0, remaining: 100 }],
      },
      {
        courseId: "c-no-upcoming-paid",
        studentId: "student",
        currency: "USD",
        received: 0,
        allocated: 0,
        credit: 0,
        accountFunds: 0,
        outstanding: 0,
        dueNow: 0,
        paidThrough: "2026-10-15",
        nextUnpaid: null,
        status: "current",
        coverage: [],
      },
    ],
  };

  const runway = studentBillingRunway(data, "UTC", now);
  assert.deepEqual(runway, [
    {
      id: "c-covered/USD",
      name: "Math A",
      currency: "USD",
      paidThrough: "2026-10-09",
      coveredLessons: 9,
      capsules: [
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
      ],
      status: "covered",
    },
    {
      id: "c-low/EUR",
      name: "Physics B",
      currency: "EUR",
      paidThrough: "2026-10-03",
      coveredLessons: 2,
      capsules: [
        "covered",
        "covered",
        "partial",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
      ],
      status: "low",
    },
    {
      id: "c-uncovered/USD",
      name: "History C",
      currency: "USD",
      paidThrough: null,
      coveredLessons: 0,
      capsules: [
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
      ],
      status: "uncovered",
    },
    {
      id: "c-no-upcoming-paid/USD",
      name: "Art D",
      currency: "USD",
      paidThrough: "2026-10-15",
      coveredLessons: 0,
      capsules: [
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
      ],
      status: "covered",
    },
  ]);
});

test("studentBillingRunway falls back to legacy billings and lessons when courses is absent", () => {
  const data = fixture();
  delete data.courses;
  data.classes = [
    {
      id: "c1",
      name: "Cohort 1",
      status: "active",
      startsOn: "2026-09-01",
      endsOn: "",
      subjects: [],
    },
    {
      id: "c2",
      name: "Cohort 2",
      status: "active",
      startsOn: "2026-09-01",
      endsOn: "",
      subjects: [],
    },
    {
      id: "c3",
      name: "Cohort 3",
      status: "active",
      startsOn: "2026-09-01",
      endsOn: "",
      subjects: [],
    },
  ] as unknown as StudentPortalData["classes"];
  data.billings = [
    {
      classId: "c1",
      studentId: "student",
      defaultLessonPrice: 100,
      discountedLessonPrice: 100,
      currency: "USD",
      discountPercent: 0,
      paidThrough: "2026-10-04",
      status: "current",
    },
    {
      classId: "c2",
      studentId: "student",
      defaultLessonPrice: 100,
      discountedLessonPrice: 100,
      currency: "USD",
      discountPercent: 0,
      paidThrough: "2026-10-10",
      status: "current",
    },
    {
      classId: "c3",
      studentId: "student",
      defaultLessonPrice: 100,
      discountedLessonPrice: 100,
      currency: "USD",
      discountPercent: 0,
      paidThrough: "",
      status: "overdue",
    },
  ];
  data.lessons = [
    {
      id: "c1-past",
      classId: "c1",
      className: "Cohort 1",
      subjectName: "Math",
      title: "Past",
      startsAt: "2026-09-29T10:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "c1-1",
      classId: "c1",
      className: "Cohort 1",
      subjectName: "Math",
      title: "L1",
      startsAt: "2026-10-01T14:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
    {
      id: "c1-cancelled",
      classId: "c1",
      className: "Cohort 1",
      subjectName: "Math",
      title: "Cancelled",
      startsAt: "2026-10-02T14:00:00Z",
      durationMinutes: 60,
      status: "cancelled",
    },
    {
      id: "c1-2",
      classId: "c1",
      className: "Cohort 1",
      subjectName: "Math",
      title: "L2",
      startsAt: "2026-10-06T14:00:00Z",
      durationMinutes: 60,
      status: "scheduled",
    },
  ];

  assert.deepEqual(studentBillingRunway(data, "UTC", now), [
    {
      id: "c1/USD",
      name: "Cohort 1",
      currency: "USD",
      paidThrough: "2026-10-04",
      coveredLessons: 1,
      capsules: [
        "covered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
      ],
      status: "low",
    },
    {
      id: "c2/USD",
      name: "Cohort 2",
      currency: "USD",
      paidThrough: "2026-10-10",
      coveredLessons: 0,
      capsules: [
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
        "covered",
      ],
      status: "covered",
    },
    {
      id: "c3/USD",
      name: "Cohort 3",
      currency: "USD",
      paidThrough: null,
      coveredLessons: 0,
      capsules: [
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
        "uncovered",
      ],
      status: "uncovered",
    },
  ]);
});

test("studentPendingEvaluations returns deduped locked exams for exam-enabled cohorts and supports override", () => {
  const data = fixture();
  data.courses!.state.courses.find((c) => c.id === "paused")!.learningFeatures = {
    attendance: true,
    classwork: true,
    homework: true,
    exams: false,
  };
  data.exams = [
    {
      id: "exam-mid",
      title: "Midterm Exam",
      score: null,
      evaluationRequired: true,
      component: "midterm",
      classId: "class-current",
      className: "current",
    },
    {
      id: "exam-mid",
      title: "Midterm Exam",
      score: null,
      evaluationRequired: true,
      component: "midterm",
      classId: "class-current",
      className: "current",
    },
    {
      id: "exam-unlocked",
      title: "Completed Exam",
      score: 95,
      evaluationRequired: false,
      component: "final",
      classId: "class-current",
      className: "current",
    },
    {
      id: "exam-disabled",
      title: "Disabled Exams",
      score: null,
      evaluationRequired: true,
      component: "final",
      classId: "class-paused",
      className: "paused",
    },
    {
      id: "exam-no-component",
      title: "Quiz",
      score: null,
      evaluationRequired: true,
      classId: "class-current",
      className: "current",
    },
  ];

  assert.deepEqual(studentPendingEvaluations(data), [
    {
      id: "exam-mid",
      classId: "class-current",
      className: "current",
      component: "midterm",
      title: "Midterm Exam",
    },
  ]);

  assert.deepEqual(
    studentPendingEvaluations(data, [
      {
        id: "exam-final-override",
        title: "Final Exam",
        score: null,
        evaluationRequired: true,
        component: "final",
        classId: "class-current",
        className: "current",
      },
    ]),
    [
      {
        id: "exam-final-override",
        classId: "class-current",
        className: "current",
        component: "final",
        title: "Final Exam",
      },
    ],
  );
});
