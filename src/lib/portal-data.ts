export type UserRole = "student" | "teacher" | "admin";
export type AttendanceStatus = "present" | "late" | "absent" | "excused";

export type ScheduleSlot = {
  id: string;
  subjectId: string;
  teachingAssignmentId?: string;
  dayOfWeek: number;
  startTime: string;
  durationMinutes: number;
  timezone?: string;
  repeatWeeks?: number;
};

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function formatScheduleSlots(slots: ScheduleSlot[]) {
  if (!slots.length) return "Schedule not set";
  return [...slots]
    .sort(
      (a, b) =>
        WEEKDAY_ORDER.indexOf(a.dayOfWeek as (typeof WEEKDAY_ORDER)[number]) -
          WEEKDAY_ORDER.indexOf(b.dayOfWeek as (typeof WEEKDAY_ORDER)[number]) ||
        a.startTime.localeCompare(b.startTime),
    )
    .map(
      (slot) =>
        `${WEEKDAYS[slot.dayOfWeek].slice(0, 3)} · ${slot.startTime}${slot.timezone ? ` ${slot.timezone}` : ""}${slot.repeatWeeks && slot.repeatWeeks > 1 ? ` (every ${slot.repeatWeeks} weeks)` : ""}`,
    )
    .join("  •  ");
}

export type PortalUser = {
  id: string;
  role: UserRole;
  name: string;
  birthDate?: string | null;
  email: string;
  initials: string;
};

export type TeachingAssignment = {
  id: string;
  teacherId: string;
  hourlyRate: number;
  status: "active" | "inactive";
};

export type CohortSubject = {
  id: string;
  name: string;
  color: string;
  assignments: TeachingAssignment[];
  scheduleSlots: ScheduleSlot[];
};

export type CohortStatus = "draft" | "active" | "archived";

/**
 * A class is a cohort. Subjects, teacher assignments, and schedules live below it
 * instead of being stored as one set of class-level fields.
 */
export type ClassRecord = {
  learningFeatures?: import("./course-platform/learning-features").LearningFeatures;
  engineId?: string;
  nextLessonAt?: string;
  id: string;
  hasSchedulePlan?: boolean;
  name: string;
  term: string;
  startsOn?: string;
  endsOn?: string;
  regularEndsOn?: string;
  status: CohortStatus;
  language: string;
  level: string;
  studentIds: string[];
  teacherIds: string[];
  subjects: CohortSubject[];
  color: string;
};

export const classScheduleSlots = (classRecord: ClassRecord) =>
  classRecord.subjects.flatMap((subject) => subject.scheduleSlots);

export const classTeachingAssignments = (classRecord: ClassRecord) =>
  classRecord.subjects.flatMap((subject) =>
    subject.assignments.map((assignment) => ({
      ...assignment,
      subjectId: subject.id,
      subjectName: subject.name,
    })),
  );

export const classScheduleLabel = (classRecord: ClassRecord) =>
  classRecord.engineId
    ? classRecord.nextLessonAt
      ? `Next: ${new Date(classRecord.nextLessonAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}`
      : "No upcoming lessons"
    : formatScheduleSlots(classScheduleSlots(classRecord));

export type LessonAttendanceRecord = {
  lessonId: string;
  classId: string;
  className: string;
  level: string;
  lessonTitle: string;
  startsAt: string;
  durationMinutes: number;
  studentId: string;
  studentName: string;
  lessonStatus?: "scheduled" | "completed" | "cancelled";
  status: AttendanceStatus | null;
};

export type MonthlyClassworkRecord = {
  note?: string;
  submittedAt?: string | null;
  classId: string;
  subjectId: string;
  studentId: string;
  month: string;
  score: number;
};

export type StudentRecord = {
  id: string;
  name: string;
  email: string;
  cohortIds: string[];
  level: string;
  paidThrough: string;
  status: "active" | "paused";
};

export type TeacherRecord = {
  id: string;
  name: string;
  email: string;
  cohortIds: string[];
  classCount: number;
  status: "active" | "paused" | "invited";
};

export const demoUsers: Record<UserRole, PortalUser> = {
  student: {
    id: "10000000-0000-0000-0000-000000000001",
    role: "student",
    name: "Maya Chen",
    email: "student@aura.university",
    initials: "MC",
  },
  teacher: {
    id: "20000000-0000-0000-0000-000000000001",
    role: "teacher",
    name: "Elena Rossi",
    email: "teacher@aura.university",
    initials: "ER",
  },
  admin: {
    id: "30000000-0000-0000-0000-000000000001",
    role: "admin",
    name: "Alex Morgan",
    email: "admin@aura.university",
    initials: "AM",
  },
};

export const demoClasses: ClassRecord[] = [
  {
    id: "class-b2",
    name: "English B2 · Spring",
    term: "Spring 2026",
    status: "active",
    language: "English",
    level: "B2",
    studentIds: ["s1", "s2", "s3"],
    teacherIds: ["t1", "t2"],
    subjects: [
      {
        id: "subject-b2-speaking",
        name: "Speaking & pronunciation",
        color: "#74a9d8",
        assignments: [
          {
            id: "assignment-b2-speaking-elena",
            teacherId: "t1",
            hourlyRate: 52,
            status: "active",
          },
        ],
        scheduleSlots: [
          {
            id: "b2-speaking-mon",
            subjectId: "subject-b2-speaking",
            teachingAssignmentId: "assignment-b2-speaking-elena",
            dayOfWeek: 1,
            startTime: "17:00",
            durationMinutes: 60,
          },
          {
            id: "b2-speaking-wed",
            subjectId: "subject-b2-speaking",
            teachingAssignmentId: "assignment-b2-speaking-elena",
            dayOfWeek: 3,
            startTime: "17:00",
            durationMinutes: 60,
          },
        ],
      },
      {
        id: "subject-b2-grammar",
        name: "Grammar",
        color: "#f1a76f",
        assignments: [
          {
            id: "assignment-b2-grammar-daniel",
            teacherId: "t2",
            hourlyRate: 49,
            status: "active",
          },
        ],
        scheduleSlots: [
          {
            id: "b2-grammar-fri",
            subjectId: "subject-b2-grammar",
            teachingAssignmentId: "assignment-b2-grammar-daniel",
            dayOfWeek: 5,
            startTime: "17:00",
            durationMinutes: 60,
          },
        ],
      },
    ],
    color: "#74a9d8",
  },
  {
    id: "class-a2",
    name: "English A2 · Evening",
    term: "Autumn 2026",
    status: "active",
    language: "English",
    level: "A2",
    studentIds: ["s4"],
    teacherIds: ["t2"],
    subjects: [
      {
        id: "subject-a2-foundations",
        name: "Language foundations",
        color: "#8ec5a2",
        assignments: [
          {
            id: "assignment-a2-foundations-daniel",
            teacherId: "t2",
            hourlyRate: 48,
            status: "active",
          },
        ],
        scheduleSlots: [
          {
            id: "a2-foundations-tue",
            subjectId: "subject-a2-foundations",
            teachingAssignmentId: "assignment-a2-foundations-daniel",
            dayOfWeek: 2,
            startTime: "19:00",
            durationMinutes: 60,
          },
          {
            id: "a2-foundations-thu",
            subjectId: "subject-a2-foundations",
            teachingAssignmentId: "assignment-a2-foundations-daniel",
            dayOfWeek: 4,
            startTime: "19:00",
            durationMinutes: 60,
          },
        ],
      },
    ],
    color: "#8ec5a2",
  },
  {
    id: "class-c1",
    name: "English C1 · Intensive",
    term: "Autumn 2026",
    status: "active",
    language: "English",
    level: "C1",
    studentIds: ["s1", "s5"],
    teacherIds: ["t1", "t3"],
    subjects: [
      {
        id: "subject-c1-writing",
        name: "Academic writing",
        color: "#c39ad9",
        assignments: [
          {
            id: "assignment-c1-writing-elena",
            teacherId: "t1",
            hourlyRate: 58,
            status: "active",
          },
          {
            id: "assignment-c1-writing-nora",
            teacherId: "t3",
            hourlyRate: 46,
            status: "active",
          },
        ],
        scheduleSlots: [1, 3, 5].map((dayOfWeek) => ({
          id: `c1-writing-${dayOfWeek}`,
          subjectId: "subject-c1-writing",
          teachingAssignmentId: "assignment-c1-writing-elena",
          dayOfWeek,
          startTime: "09:00",
          durationMinutes: 90,
        })),
      },
      {
        id: "subject-c1-seminar",
        name: "Seminar & debate",
        color: "#e4a964",
        assignments: [
          {
            id: "assignment-c1-seminar-nora",
            teacherId: "t3",
            hourlyRate: 50,
            status: "active",
          },
        ],
        scheduleSlots: [2, 4].map((dayOfWeek) => ({
          id: `c1-seminar-${dayOfWeek}`,
          subjectId: "subject-c1-seminar",
          teachingAssignmentId: "assignment-c1-seminar-nora",
          dayOfWeek,
          startTime: "09:00",
          durationMinutes: 90,
        })),
      },
    ],
    color: "#c39ad9",
  },
];

export const demoStudents: StudentRecord[] = [
  {
    id: "s1",
    name: "Maya Chen",
    email: "student@aura.university",
    cohortIds: ["class-b2", "class-c1"],
    level: "B2 · C1",
    paidThrough: "Oct 31, 2026",
    status: "active",
  },
  {
    id: "s2",
    name: "Lucas Martin",
    email: "lucas@example.com",
    cohortIds: ["class-b2"],
    level: "B2",
    paidThrough: "Sep 30, 2026",
    status: "active",
  },
  {
    id: "s3",
    name: "Sofia Petrova",
    email: "sofia@example.com",
    cohortIds: ["class-b2"],
    level: "B2",
    paidThrough: "Oct 15, 2026",
    status: "active",
  },
  {
    id: "s4",
    name: "Noah Williams",
    email: "noah@example.com",
    cohortIds: ["class-a2"],
    level: "A2",
    paidThrough: "Sep 15, 2026",
    status: "paused",
  },
  {
    id: "s5",
    name: "Amara Okafor",
    email: "amara@example.com",
    cohortIds: ["class-c1"],
    level: "C1",
    paidThrough: "Nov 30, 2026",
    status: "active",
  },
];

export const demoAttendanceRecords: LessonAttendanceRecord[] = [
  ...demoStudents
    .filter((student) => student.cohortIds.includes("class-b2"))
    .map((student, index) => ({
      lessonId: "lesson-b2-sep-2",
      classId: "class-b2",
      className: "English B2 · Spring",
      level: "B2",
      lessonTitle: "Conversation Lab",
      startsAt: "2026-09-02T17:00:00+04:00",
      durationMinutes: 60,
      studentId: student.id,
      studentName: student.name,
      status: (["present", "present", "late"] as AttendanceStatus[])[index] ?? null,
    })),
  ...demoStudents
    .filter((student) => student.cohortIds.includes("class-a2"))
    .map((student) => ({
      lessonId: "lesson-a2-sep-1",
      classId: "class-a2",
      className: "English A2 · Evening",
      level: "A2",
      lessonTitle: "Grammar Workshop",
      startsAt: "2026-09-01T19:00:00+04:00",
      durationMinutes: 60,
      studentId: student.id,
      studentName: student.name,
      status: null,
    })),
];

export const demoMonthlyClasswork: MonthlyClassworkRecord[] = [
  {
    classId: "class-b2",
    subjectId: "subject-b2-speaking",
    studentId: "s1",
    month: "2026-09",
    score: 92,
  },
  {
    classId: "class-b2",
    subjectId: "subject-b2-speaking",
    studentId: "s2",
    month: "2026-09",
    score: 84,
  },
  {
    classId: "class-b2",
    subjectId: "subject-b2-speaking",
    studentId: "s3",
    month: "2026-09",
    score: 100,
  },
];

export const demoTeachers: TeacherRecord[] = [
  {
    id: "t1",
    name: "Elena Rossi",
    email: "teacher@aura.university",
    cohortIds: ["class-b2", "class-c1"],
    classCount: 2,
    status: "active",
  },
  {
    id: "t2",
    name: "Daniel Kim",
    email: "daniel@aura.university",
    cohortIds: ["class-b2", "class-a2"],
    classCount: 2,
    status: "active",
  },
  {
    id: "t3",
    name: "Nora Schmidt",
    email: "nora@aura.university",
    cohortIds: ["class-c1"],
    classCount: 1,
    status: "active",
  },
];

export const attendanceHistory: {
  date: string;
  dateKey: string;
  lesson: string;
  status: AttendanceStatus;
}[] = [
  { date: "Sep 2", dateKey: "2026-09-02", lesson: "Conversation Lab", status: "present" },
  { date: "Aug 31", dateKey: "2026-08-31", lesson: "Grammar Workshop", status: "present" },
  { date: "Aug 29", dateKey: "2026-08-29", lesson: "Listening Studio", status: "late" },
  { date: "Aug 27", dateKey: "2026-08-27", lesson: "Conversation Lab", status: "present" },
  { date: "Aug 24", dateKey: "2026-08-24", lesson: "Grammar Workshop", status: "excused" },
  { date: "Aug 22", dateKey: "2026-08-22", lesson: "Listening Studio", status: "present" },
  { date: "Aug 20", dateKey: "2026-08-20", lesson: "Conversation Lab", status: "absent" },
  { date: "Aug 17", dateKey: "2026-08-17", lesson: "Grammar Workshop", status: "present" },
];
