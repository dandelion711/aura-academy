import type {
  ClassRecord,
  LessonAttendanceRecord,
  StudentRecord,
  TeacherRecord,
} from "./portal-data";
import type { HomeworkRecord } from "./portal-workflows";
import type { CoursePortalSnapshot } from "./course-platform/api";
import { studentBalanceTotals } from "./course-platform/student-balances.ts";

export function studentDirectory(
  students: StudentRecord[],
  classes: ClassRecord[],
  balances?: CoursePortalSnapshot["balances"],
) {
  const byId = new Map(classes.map((c) => [c.id, c]));
  const accounts = new Map<string, NonNullable<typeof balances>>();
  for (const account of balances ?? []) {
    const group = accounts.get(account.studentId) ?? [];
    group.push(account);
    accounts.set(account.studentId, group);
  }
  return students.map((student) => {
    const cohorts = student.cohortIds.flatMap((id) => byId.get(id) ?? []);
    const billing = accounts.get(student.id) ?? [];
    return {
      kind: "student" as const,
      person: student,
      cohorts,
      billing,
      totals: studentBalanceTotals(billing, student.id),
      search: [student.name, student.email, ...cohorts.map((c) => c.name)].join(" ").toLowerCase(),
    };
  });
}

export type StudentEntry = ReturnType<typeof studentDirectory>[number];

export function teacherDirectory(
  teachers: TeacherRecord[],
  classes: ClassRecord[],
  snapshot: CoursePortalSnapshot | null,
) {
  // A manager or a teacher on a new plan may not have a generated lesson yet.
  const assignments = new Map<string, Map<ClassRecord, Set<string>>>();
  const assign = (id: string, cohort: ClassRecord, subject?: string) => {
    const byClass = assignments.get(id) ?? new Map<ClassRecord, Set<string>>();
    const subjects = byClass.get(cohort) ?? new Set<string>();
    if (subject) subjects.add(subject);
    byClass.set(cohort, subjects);
    assignments.set(id, byClass);
  };
  const byEngineId = new Map(classes.map((c) => [c.engineId, c]));
  for (const cohort of classes) {
    for (const id of cohort.teacherIds) assign(id, cohort);
    for (const subject of cohort.subjects) {
      for (const a of subject.assignments) {
        if (a.status === "active") assign(a.teacherId, cohort, subject.name);
      }
    }
  }
  for (const plan of snapshot?.state.plans ?? []) {
    const cohort = byEngineId.get(plan.courseId);
    if (!cohort || plan.paused) continue;
    const subject = cohort.subjects.find(
      (s) => s.id === snapshot?.identities[`${plan.courseId}/${plan.subjectId}`],
    );
    for (const id of plan.teachers) assign(id, cohort, subject?.name);
  }
  for (const course of snapshot?.state.courses ?? []) {
    const cohort = byEngineId.get(course.id);
    if (cohort) for (const id of course.managerIds ?? []) assign(id, cohort);
  }
  return teachers.map((teacher) => {
    const subjects = assignments.get(teacher.id) ?? new Map<ClassRecord, Set<string>>();
    const cohorts = [...subjects.keys()];
    return {
      kind: "teacher" as const,
      person: teacher,
      cohorts,
      subjects,
      search: [
        teacher.name,
        teacher.email,
        teacher.status,
        ...cohorts.flatMap((c) => [c.name, ...subjects.get(c)!]),
      ]
        .join(" ")
        .toLowerCase(),
    };
  });
}

export type TeacherEntry = ReturnType<typeof teacherDirectory>[number];

export function studentLessons(
  studentId: string,
  cohorts: ClassRecord[],
  attendance: LessonAttendanceRecord[],
  homework: HomeworkRecord[],
  now: number,
  includeStandaloneHomework = false,
) {
  const byId = new Map(cohorts.map((c) => [c.id, c]));
  const marks = new Map(
    homework
      .filter((h) => h.studentId === studentId && byId.has(h.classId))
      .map((h) => [h.lessonId, h]),
  );
  const lessons = attendance.flatMap((row) => {
    const cohort = byId.get(row.classId);
    if (!cohort || row.studentId !== studentId) return [];
    const mark = marks.get(row.lessonId);
    marks.delete(row.lessonId);
    if (row.lessonStatus === "cancelled") return [];
    return [
      {
        className: row.className,
        lessonTitle: row.lessonTitle,
        startsAt: row.startsAt,
        lessonId: row.lessonId,
        status: row.status,
        lessonStatus: row.lessonStatus,
        time: Date.parse(row.startsAt),
        homework:
          cohort.learningFeatures?.homework !== false && mark?.classId === row.classId
            ? mark.status
            : undefined,
        homeworkEnabled: cohort.learningFeatures?.homework !== false,
      },
    ];
  });
  // Demo homework is generated from timetable slots independently of attendance.
  if (includeStandaloneHomework) {
    for (const mark of marks.values()) {
      if (
        byId.get(mark.classId)?.learningFeatures?.homework === false ||
        Date.parse(mark.startsAt) > now
      )
        continue;
      lessons.push({
        ...mark,
        lessonTitle: mark.subjectName,
        time: Date.parse(mark.startsAt),
        homework: mark.status,
        homeworkEnabled: true,
        status: null,
        lessonStatus: undefined,
      });
    }
  }
  const past = lessons.filter((l) => l.time <= now).sort((a, b) => b.time - a.time);
  const upcoming = lessons
    .filter((l) => l.time > now && l.lessonStatus !== "completed")
    .sort((a, b) => a.time - b.time);
  return { past, upcoming };
}

// Build the matching set only for the selected filter. Search then stays independent of history size.
export function followUpStudents(
  filter: string,
  cohorts: ClassRecord[],
  attendance: LessonAttendanceRecord[],
  homework: HomeworkRecord[],
  now: number,
) {
  if (filter !== "absent" && filter !== "homework") return null;
  const allowed = new Set(
    cohorts
      .filter((c) => filter !== "homework" || c.learningFeatures?.homework !== false)
      .map((c) => c.id),
  );
  const matches = new Set<string>();
  const since = now - 30 * 86400000;
  const records = filter === "absent" ? attendance : homework;
  for (const record of records) {
    if (
      !allowed.has(record.classId) ||
      ("lessonStatus" in record && record.lessonStatus === "cancelled")
    )
      continue;
    if (
      filter === "absent"
        ? record.status !== "absent"
        : record.status !== "incomplete" && record.status !== "poor"
    )
      continue;
    const time = Date.parse(record.startsAt);
    if (time >= since && time <= now) matches.add(record.studentId);
  }
  return matches;
}
