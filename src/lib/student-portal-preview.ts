import {
  demoStudents,
  demoClasses,
  demoAttendanceRecords,
  demoMonthlyClasswork,
  type StudentRecord,
} from "./portal-data";
import { nextSlotInstant } from "./schedule";
import { createHomeworkRecords, createStudentBilling, loadAnnouncements } from "./portal-workflows";
import type { StudentPortalData } from "./portal-api";

export function previewData(studentId: string, selectedStudent?: StudentRecord): StudentPortalData {
  const student =
    selectedStudent ?? demoStudents.find((record) => record.id === studentId) ?? demoStudents[0];
  const classes = demoClasses.filter((cohort) => student.cohortIds.includes(cohort.id));
  const classIds = new Set(classes.map((cohort) => cohort.id));
  const now = new Date();
  const lessons = classes.flatMap((cohort) =>
    cohort.subjects.flatMap((subject) =>
      subject.scheduleSlots.map((slot) => {
        return {
          id: `preview-${slot.id}`,
          classId: cohort.id,
          className: cohort.name,
          subjectName: subject.name,
          title: subject.name,
          startsAt: nextSlotInstant(slot, now),
          durationMinutes: slot.durationMinutes,
          status: "scheduled" as const,
        };
      }),
    ),
  );
  return {
    classes,
    lessons: lessons.sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    ),
    attendanceRecords: demoAttendanceRecords.filter(
      (record) => record.studentId === student.id && classIds.has(record.classId),
    ),
    homeworkRecords: createHomeworkRecords(classes, [student]).filter(
      (record) => record.studentId === student.id,
    ),
    performanceRecords: demoMonthlyClasswork.filter(
      (record) => record.studentId === student.id && classIds.has(record.classId),
    ),
    announcements: loadAnnouncements().filter(
      (post) =>
        post.audience === "students" && (!post.classId || student.cohortIds.includes(post.classId)),
    ),
    billing: student.cohortIds.length === 1 ? createStudentBilling([student])[0] : null,
    billings: createStudentBilling([student]),
    lessonCoverage: [],
    payments: [
      {
        id: "preview-payment-1",
        classId: student.cohortIds[0],
        amount: 336,
        currency: "USD",
        description: "September tuition · 12 lessons",
        paidAt: "2026-08-28T10:00:00Z",
      },
    ],
    exams: [
      {
        id: "preview-exam-1",
        classId: classes[0]?.id,
        title: "Midterm exam",
        score: 88,
        className: classes[0]?.name ?? "English",
      },
    ],
    certificates: [
      {
        id: "preview-certificate-1",
        classId: classes[0]?.id,
        title: "English B1 Certificate",
        issuedAt: "2026-04-12T10:00:00Z",
        className: "English B1",
      },
    ],
  };
}
