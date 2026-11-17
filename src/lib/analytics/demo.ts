import { emptyState, balances, type State } from "../course-platform/domain.ts";
import { buildReport, monthRange, type AnalyticsQuery } from "./report.ts";
export function analyticsFixture(now = new Date().toISOString()) {
  const state = emptyState(),
    month = now.slice(0, 7),
    { from } = monthRange(month);
  const people = [
    "Maya Chen",
    "Noah Williams",
    "Sofia Petrova",
    "Adam Lewis",
    "Yuna Kim",
    "Leo Martin",
    "Elena Rossi",
    "Daniel Brooks",
  ].map((name, i) => ({ id: `analytics-person-${i}`, name }));
  for (const [index, name] of [
    "Mandarin · Morning",
    "English · Advanced",
    "Mandarin · Evening",
  ].entries()) {
    const id = `analytics-course-${index}`,
      currency = index === 1 ? "USD" : "AED";
    state.courses.push({
      id,
      name,
      start: from,
      end: null,
      timezone: "UTC",
      status: "active",
      endRule: "date",
      target: 0,
      subjects: [{ id: "language", name: "Language" }],
      dueDays: 7,
    });
    for (const student of people.slice(index * 2, index * 2 + 2)) {
      state.enrollments.push({
        id: `${id}/${student.id}`,
        courseId: id,
        studentId: student.id,
        from,
        until: null,
        pauses: [],
      });
      state.events.push({
        id: `receipt/${id}/${student.id}`,
        kind: "receipt",
        date: `${month}-01`,
        amount: index === 1 ? 72000 : 240000,
        currency,
        payer: student.name,
        reference: "Preview",
        source: null,
        status: "settled",
        legs: [
          { courseId: id, studentId: student.id, currency, amount: index === 1 ? 72000 : 240000 },
        ],
        reason: "Synthetic preview",
      });
    }
    for (let n = 0; n < 8; n++) {
      const date = `${month}-${String(n * 3 + 1).padStart(2, "0")}`,
        sessionId = `${id}/lesson-${n}`;
      const delivered = Date.parse(date) < Date.parse(now);
      const teacherId = people[6 + (index % 2)].id;
      const attendance: NonNullable<State["sessions"][number]["attendance"]> = {};
      if (delivered)
        for (const student of people.slice(index * 2, index * 2 + 2))
          attendance[student.id] = {
            status: n === 1 && index === 0 ? "absent" : "present",
            charge: true,
          };
      state.sessions.push({
        id: sessionId,
        courseId: id,
        subjectId: "language",
        series: null,
        date,
        startsAt: `${date}T08:00:00Z`,
        timezone: "UTC",
        minutes: 90,
        actualMinutes: delivered ? 90 : null,
        teachers: [teacherId],
        resourceId: null,
        status: delivered ? "delivered" : "planned",
        exception: false,
        predecessors: [],
        studentCharge: true,
        teacherPay: true,
        reason: "",
        attendance,
      });
      const earningId = `earning/${sessionId}`,
        amount = index === 1 ? 9000 : 30000;
      state.earnings.push({
        id: earningId,
        courseId: id,
        sessionId,
        teacherId,
        committed: delivered,
        paid: delivered && n < 2 ? amount : 0,
        amount,
        currency,
        adjustment: 0,
        approved: delivered && n < 4,
      });
      if (delivered && n < 2)
        state.audit.push({
          id: `pay/${earningId}`,
          actor: "preview-admin",
          at: `${date}T10:00:00Z`,
          command: {
            id: `pay/${earningId}`,
            type: "earning.pay",
            courseId: id,
            reason: "Preview",
            data: { id: earningId, amount },
          },
        });
      for (const student of people.slice(index * 2, index * 2 + 2))
        state.obligations.push({
          id: `charge/${sessionId}/${student.id}`,
          courseId: id,
          studentId: student.id,
          sessionIds: [sessionId],
          date,
          due: date,
          committed: delivered,
          termId: "preview",
          override: null,
          active: true,
          invoice: null,
          adjustment: 0,
          amount: index === 1 ? 18000 : 60000,
          currency,
        });
    }
  }
  return { state, people };
}
export function demoAnalytics(query: AnalyticsQuery) {
  const now = new Date().toISOString(),
    { state, people } = analyticsFixture(now);
  return buildReport(state, balances(state, now), people, query, now);
}
