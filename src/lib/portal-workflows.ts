import type { ClassRecord, StudentRecord, TeacherRecord } from "./portal-data";

export type HomeworkStatus = "completed" | "incomplete" | "poor" | "not_assigned";

export type HomeworkRecord = {
  id: string;
  lessonId: string;
  classId: string;
  className: string;
  startsAt: string;
  studentId: string;
  studentName: string;
  status: HomeworkStatus;
};

export type AnnouncementAudience = "students" | "staff";

export type Announcement = {
  id: string;
  audience: AnnouncementAudience;
  title: string;
  body: string;
  author: string;
  createdAt: string;
  classId?: string;
  className?: string;
};

export type StudentBilling = {
  studentId: string;
  lessonPrice: number;
  discountPercent: number;
  paidThrough: string;
  status: "current" | "due_soon" | "overdue";
};

export type TeacherPaymentTerms = {
  teacherId: string;
  ratePerLesson: number;
  nextPayDate: string;
  status: "active" | "on_hold";
};

export type LessonEarning = {
  id: string;
  teacherId: string;
  classId: string;
  className: string;
  startsAt: string;
  durationMinutes: number;
  amount: number;
  status: "earned" | "paid" | "scheduled" | "cancelled";
};

const pad = (value: number) => String(value).padStart(2, "0");

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function recentDatesForDay(dayOfWeek: number, count: number, referenceDate: Date) {
  const dates: Date[] = [];
  const cursor = new Date(referenceDate);
  cursor.setHours(0, 0, 0, 0);
  while (dates.length < count) {
    if (cursor.getDay() === dayOfWeek) dates.push(new Date(cursor));
    cursor.setDate(cursor.getDate() - 1);
  }
  return dates;
}

export function createHomeworkRecords(
  classes: ClassRecord[],
  students: StudentRecord[],
  referenceDate = new Date(),
): HomeworkRecord[] {
  const records: HomeworkRecord[] = [];
  classes.forEach((classRecord) => {
    const classStudents = students.filter((student) => student.classId === classRecord.id);
    classRecord.scheduleSlots.forEach((slot) => {
      recentDatesForDay(slot.dayOfWeek, 3, referenceDate).forEach((date) => {
        const dateKey = localDateKey(date);
        const lessonId = `homework-${classRecord.id}-${slot.id}-${dateKey}`;
        classStudents.forEach((student) => {
          let status: HomeworkStatus = "completed";
          if (
            student.id === "s2" &&
            records.filter((record) => record.studentId === "s2").length === 0
          )
            status = "incomplete";
          if (
            student.id === "s3" &&
            records.filter((record) => record.studentId === "s3").length === 1
          )
            status = "poor";
          records.push({
            id: `${lessonId}-${student.id}`,
            lessonId,
            classId: classRecord.id,
            className: classRecord.name,
            startsAt: `${dateKey}T${slot.startTime}:00`,
            studentId: student.id,
            studentName: student.name,
            status,
          });
        });
      });
    });
  });
  return records.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
}

export const demoAnnouncements: Announcement[] = [
  {
    id: "announcement-students-1",
    audience: "students",
    title: "Friday conversation club",
    body: "This week’s optional club is about travel stories. Bring one photo from a memorable trip and be ready to tell us what happened.",
    author: "Elena Rossi",
    createdAt: "2026-09-04T12:00:00+04:00",
    classId: "class-b2",
    className: "English B2 · Spring",
  },
  {
    id: "announcement-staff-1",
    audience: "staff",
    title: "September payroll cut-off",
    body: "Please check your completed lesson ledger by September 28. Adjustments submitted after the cut-off will move to the next pay cycle.",
    author: "Alex Morgan",
    createdAt: "2026-09-03T09:00:00+04:00",
  },
  {
    id: "announcement-students-2",
    audience: "students",
    title: "October lesson calendar is ready",
    body: "The October schedule is now available. There are no classes during the mid-term break from October 12–16.",
    author: "Aura Student Team",
    createdAt: "2026-09-02T15:30:00+04:00",
  },
];

const ANNOUNCEMENT_STORAGE_KEY = "aura-portal-announcements";

export function loadAnnouncements() {
  if (typeof window === "undefined") return demoAnnouncements;
  try {
    const stored = window.localStorage.getItem(ANNOUNCEMENT_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as Announcement[]) : demoAnnouncements;
  } catch {
    return demoAnnouncements;
  }
}

export function storeAnnouncements(announcements: Announcement[]) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(ANNOUNCEMENT_STORAGE_KEY, JSON.stringify(announcements));
  }
}

export function createStudentBilling(students: StudentRecord[]): StudentBilling[] {
  return students.map((student, index) => {
    const parsedPaidThrough = new Date(student.paidThrough);
    return {
      studentId: student.id,
      lessonPrice: index === 0 ? 28 : 33,
      discountPercent: index === 0 ? 15 : 0,
      paidThrough: Number.isNaN(parsedPaidThrough.getTime())
        ? new Date().toISOString().slice(0, 10)
        : localDateKey(parsedPaidThrough),
      status: index === 3 ? "overdue" : index === 1 ? "due_soon" : "current",
    };
  });
}

export function createTeacherPaymentTerms(teachers: TeacherRecord[]): TeacherPaymentTerms[] {
  return teachers.map((teacher, index) => ({
    teacherId: teacher.id,
    ratePerLesson: index === 0 ? 52 : index === 1 ? 48 : 45,
    nextPayDate: "2026-09-30",
    status: teacher.status === "active" ? "active" : "on_hold",
  }));
}

export function createLessonEarnings(
  classes: ClassRecord[],
  teachers: TeacherRecord[],
  terms: TeacherPaymentTerms[],
  referenceDate = new Date(),
): LessonEarning[] {
  const result: LessonEarning[] = [];
  classes.forEach((classRecord) => {
    const teacher = teachers.find((item) => item.name === classRecord.teacher);
    if (!teacher) return;
    const rate = terms.find((item) => item.teacherId === teacher.id)?.ratePerLesson ?? 0;
    classRecord.scheduleSlots.forEach((slot) => {
      recentDatesForDay(slot.dayOfWeek, 4, referenceDate).forEach((date, index) => {
        const dateKey = localDateKey(date);
        const startsAt = `${dateKey}T${slot.startTime}:00`;
        const isUpcoming = new Date(startsAt).getTime() > referenceDate.getTime();
        const isMixedCancellation =
          teacher.id === "t1" &&
          classRecord.id === "class-c1" &&
          date.getDay() === 3 &&
          index === 0;
        const isFullCancellation =
          teacher.id === "t1" &&
          classRecord.id === "class-c1" &&
          date.getDay() === 2 &&
          index === 0;
        const status: LessonEarning["status"] =
          isMixedCancellation || isFullCancellation
            ? "cancelled"
            : isUpcoming
              ? "scheduled"
              : index >= 2
                ? "paid"
                : "earned";
        result.push({
          id: `earning-${classRecord.id}-${slot.id}-${dateKey}`,
          teacherId: teacher.id,
          classId: classRecord.id,
          className: classRecord.name,
          startsAt,
          durationMinutes: slot.durationMinutes,
          amount:
            status === "cancelled" ? 0 : Math.round(rate * (slot.durationMinutes / 60) * 100) / 100,
          status,
        });
      });
    });
  });
  return result.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
}
