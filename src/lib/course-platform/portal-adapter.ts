import { currencyDigits, formatCurrencyAmount } from "./currencies.ts";
import type { CoursePortalSnapshot } from "./api";
import { courseLanguageName } from "./languages.ts";
import type { Session, State } from "./domain.ts";
import type { ClassRecord, LessonAttendanceRecord } from "../portal-data";
import type { StudentPortalData } from "../portal-api";

export function participates(state: State, studentId: string, lesson: Session) {
  return state.enrollments.some(
    (e) =>
      e.studentId === studentId &&
      e.courseId === lesson.courseId &&
      e.from <= lesson.date &&
      (!e.until || lesson.date < e.until) &&
      !e.pauses.some((p) => p.from <= lesson.date && (!p.until || lesson.date < p.until)),
  );
}
export function portalId(snapshot: CoursePortalSnapshot, id: string) {
  const mapped = snapshot.identities?.[id];
  if (!mapped)
    throw new Error(
      "The course service needs the portal integration update. Please contact your administrator.",
    );
  return mapped;
}
export function portalClasses(snapshot: CoursePortalSnapshot): ClassRecord[] {
  const { state } = snapshot;
  return state.courses.map((c) => {
    const sessions = state.sessions.filter((l) => l.courseId === c.id);
    const next = sessions
      .filter((l) => l.status === "planned" && Date.parse(l.startsAt) >= Date.now())
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    return {
      id: portalId(snapshot, c.id),
      engineId: c.id,
      learningFeatures: c.learningFeatures,
      hasSchedulePlan: sessions.length > 0,
      nextLessonAt: next?.startsAt,
      name: c.name,
      term: "",
      startsOn: c.start,
      endsOn: c.end ?? "",
      status: c.status,
      language: courseLanguageName(c.languageCode),
      level: c.level ?? "",
      color: c.color ?? "#74a9d8",
      studentIds: [
        ...new Set(state.enrollments.filter((e) => e.courseId === c.id).map((e) => e.studentId)),
      ],
      teacherIds: [
        ...new Set([
          ...(snapshot.cohortTeachers?.[c.id] ?? []),
          ...sessions.flatMap((l) => l.teachers),
          ...state.plans.filter((p) => p.courseId === c.id).flatMap((p) => p.teachers),
        ]),
      ],
      subjects: c.subjects.map((sub) => ({
        id: portalId(snapshot, `${c.id}/${sub.id}`),
        name: sub.name,
        color: c.color ?? "#74a9d8",
        assignments: [
          ...new Set(sessions.filter((l) => l.subjectId === sub.id).flatMap((l) => l.teachers)),
        ].map((id) => ({
          id: `${c.id}/${sub.id}/${id}`,
          teacherId: id,
          hourlyRate: 0,
          status: "active" as const,
        })),
        scheduleSlots: [],
      })),
    };
  });
}
export function portalLessons(snapshot: CoursePortalSnapshot, studentId?: string) {
  return snapshot.state.sessions
    .filter(
      (l) =>
        !studentId ||
        participates(snapshot.state, studentId, l) ||
        Boolean(l.attendance?.[studentId]),
    )
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .map((l) => {
      const c = snapshot.state.courses.find((c) => c.id === l.courseId)!;
      const id = portalId(snapshot, l.id);
      return {
        id,
        classId: portalId(snapshot, c.id),
        className: c.name,
        subjectName: c.subjects.find((sub) => sub.id === l.subjectId)?.name ?? "Lesson",
        title: c.subjects.find((sub) => sub.id === l.subjectId)?.name ?? "Lesson",
        startsAt: l.startsAt,
        durationMinutes: l.minutes,
        meetingUrl: snapshot.meetingUrls?.[id],
        status: (l.status === "planned"
          ? "scheduled"
          : l.status === "delivered"
            ? "completed"
            : "cancelled") as "scheduled" | "completed" | "cancelled",
      };
    });
}
export function portalAttendance(
  snapshot: CoursePortalSnapshot,
  studentId?: string,
): LessonAttendanceRecord[] {
  const coursesById = new Map(snapshot.state.courses.map((course) => [course.id, course]));
  const peopleById = new Map((snapshot.people ?? []).map((person) => [person.id, person]));
  const enrollmentsByCourse = new Map<string, typeof snapshot.state.enrollments>();
  for (const enrollment of snapshot.state.enrollments) {
    if (studentId && enrollment.studentId !== studentId) continue;
    let list = enrollmentsByCourse.get(enrollment.courseId);
    if (!list) {
      list = [];
      enrollmentsByCourse.set(enrollment.courseId, list);
    }
    list.push(enrollment);
  }
  const sessions = snapshot.state.sessions.filter((lesson) => lesson.status !== "cancelled");
  return sessions.flatMap((lesson) => {
    const course = coursesById.get(lesson.courseId)!;
    const courseEnrollments = enrollmentsByCourse.get(course.id) ?? [];
    const students = [
      ...new Set(
        courseEnrollments
          .filter(
            (e) =>
              e.from <= lesson.date &&
              (!e.until || lesson.date < e.until) &&
              !e.pauses.some((p) => p.from <= lesson.date && (!p.until || lesson.date < p.until)),
          )
          .map((enrollment) => enrollment.studentId),
      ),
    ];
    const subjectName =
      course.subjects.find((subject) => subject.id === lesson.subjectId)?.name ?? "Lesson";
    const mappedLessonId = portalId(snapshot, lesson.id);
    const mappedClassId = portalId(snapshot, course.id);
    const lessonStatus =
      lesson.status === "planned"
        ? ("scheduled" as const)
        : lesson.status === "delivered"
          ? ("completed" as const)
          : ("cancelled" as const);
    return students.map((id) => ({
      lessonId: mappedLessonId,
      classId: mappedClassId,
      className: course.name,
      level: course.level ?? "",
      lessonTitle: subjectName,
      startsAt: lesson.startsAt,
      durationMinutes: lesson.minutes,
      studentId: id,
      studentName: peopleById.get(id)?.name ?? "Student",
      lessonStatus,
      status: lesson.status === "cancelled" ? null : (lesson.attendance?.[id]?.status ?? null),
    }));
  });
}
export function integrateStudent(
  data: StudentPortalData,
  snapshot: CoursePortalSnapshot,
  studentId: string,
): StudentPortalData {
  const lessons = portalLessons(snapshot, studentId);
  const eligible = new Set(lessons.filter((l) => l.status !== "cancelled").map((l) => l.id));
  return {
    ...data,
    courses: snapshot,
    classes: portalClasses(snapshot),
    lessons,
    attendanceRecords: portalAttendance(snapshot, studentId),
    homeworkRecords: data.homeworkRecords.filter((r) => eligible.has(r.lessonId)),
    billing: null,
    billings: [],
    payments: [],
    lessonCoverage: [],
  };
}
export function majorAmount(amount: number, currency: string) {
  return amount / 10 ** currencyDigits(currency);
}
export function formatCourseMoney(amount: number, currency: string, locale = "en-GB") {
  return formatCurrencyAmount(majorAmount(amount, currency), currency, locale);
}
export function localDateKey(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
