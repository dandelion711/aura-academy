export type UserRole = "student" | "teacher" | "admin";
export type AttendanceStatus = "present" | "late" | "absent" | "excused";

export type ScheduleSlot = {
  id: string;
  dayOfWeek: number;
  startTime: string;
  durationMinutes: number;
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
    .map((slot) => `${WEEKDAYS[slot.dayOfWeek].slice(0, 3)} · ${slot.startTime}`)
    .join("  •  ");
}

export type PortalUser = {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  initials: string;
};

export type ClassRecord = {
  id: string;
  name: string;
  language: string;
  level: string;
  teacher: string;
  schedule: string;
  scheduleSlots: ScheduleSlot[];
  students: number;
  color: string;
};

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
  status: AttendanceStatus | null;
};

export type MonthlyClassworkRecord = {
  classId: string;
  studentId: string;
  month: string;
  score: number;
};

export type StudentRecord = {
  id: string;
  name: string;
  email: string;
  classId: string;
  level: string;
  paidThrough: string;
  status: "active" | "paused";
};

export type TeacherRecord = {
  id: string;
  name: string;
  email: string;
  specialty: string;
  classCount: number;
  status: "active" | "invited";
};

export type Assignment = {
  id: string;
  title: string;
  body: string;
  subject: string;
  classId?: string;
  due: string;
  dueLabel: string;
  status: "todo" | "submitted" | "graded";
  attachments: { id: string; name: string; size?: string }[];
  score?: string;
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
    language: "English",
    level: "B2",
    teacher: "Elena Rossi",
    schedule: "Mon, Wed & Fri · 17:00",
    scheduleSlots: [
      { id: "b2-mon", dayOfWeek: 1, startTime: "17:00", durationMinutes: 60 },
      { id: "b2-wed", dayOfWeek: 3, startTime: "17:00", durationMinutes: 60 },
      { id: "b2-fri", dayOfWeek: 5, startTime: "17:00", durationMinutes: 60 },
    ],
    students: 12,
    color: "#74a9d8",
  },
  {
    id: "class-a2",
    name: "English A2 · Evening",
    language: "English",
    level: "A2",
    teacher: "Daniel Kim",
    schedule: "Tue & Thu · 19:00",
    scheduleSlots: [
      { id: "a2-tue", dayOfWeek: 2, startTime: "19:00", durationMinutes: 60 },
      { id: "a2-thu", dayOfWeek: 4, startTime: "19:00", durationMinutes: 60 },
    ],
    students: 9,
    color: "#8ec5a2",
  },
  {
    id: "class-c1",
    name: "English C1 · Intensive",
    language: "English",
    level: "C1",
    teacher: "Elena Rossi",
    schedule: "Weekdays · 09:00",
    scheduleSlots: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
      id: `c1-${dayOfWeek}`,
      dayOfWeek,
      startTime: "09:00",
      durationMinutes: 90,
    })),
    students: 8,
    color: "#c39ad9",
  },
];

export const demoStudents: StudentRecord[] = [
  {
    id: "s1",
    name: "Maya Chen",
    email: "student@aura.university",
    classId: "class-b2",
    level: "B2",
    paidThrough: "Oct 31, 2026",
    status: "active",
  },
  {
    id: "s2",
    name: "Lucas Martin",
    email: "lucas@example.com",
    classId: "class-b2",
    level: "B2",
    paidThrough: "Sep 30, 2026",
    status: "active",
  },
  {
    id: "s3",
    name: "Sofia Petrova",
    email: "sofia@example.com",
    classId: "class-b2",
    level: "B2",
    paidThrough: "Oct 15, 2026",
    status: "active",
  },
  {
    id: "s4",
    name: "Noah Williams",
    email: "noah@example.com",
    classId: "class-a2",
    level: "A2",
    paidThrough: "Sep 15, 2026",
    status: "paused",
  },
  {
    id: "s5",
    name: "Amara Okafor",
    email: "amara@example.com",
    classId: "class-c1",
    level: "C1",
    paidThrough: "Nov 30, 2026",
    status: "active",
  },
];

export const demoAttendanceRecords: LessonAttendanceRecord[] = [
  ...demoStudents
    .filter((student) => student.classId === "class-b2")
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
    .filter((student) => student.classId === "class-a2")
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
  { classId: "class-b2", studentId: "s1", month: "2026-09", score: 92 },
  { classId: "class-b2", studentId: "s2", month: "2026-09", score: 84 },
  { classId: "class-b2", studentId: "s3", month: "2026-09", score: 100 },
];

export const demoTeachers: TeacherRecord[] = [
  {
    id: "t1",
    name: "Elena Rossi",
    email: "teacher@aura.university",
    specialty: "Speaking & pronunciation",
    classCount: 2,
    status: "active",
  },
  {
    id: "t2",
    name: "Daniel Kim",
    email: "daniel@aura.university",
    specialty: "Grammar",
    classCount: 1,
    status: "active",
  },
  {
    id: "t3",
    name: "Nora Schmidt",
    email: "nora@aura.university",
    specialty: "Reading & writing",
    classCount: 0,
    status: "invited",
  },
];

export const demoAssignments: Assignment[] = [
  {
    id: "a1",
    title: "The city I would build",
    body: "Write 350–450 words describing a future city. Include at least three conditional sentences and explain how residents travel, learn, and spend their free time.",
    subject: "Writing · Elena",
    classId: "class-b2",
    due: "2026-09-05",
    dueLabel: "Tomorrow, 18:00",
    status: "todo",
    attachments: [{ id: "attachment-a1", name: "Writing brief.pdf", size: "620 KB" }],
  },
  {
    id: "a2",
    title: "Unit 8 listening journal",
    body: "Listen to the Unit 8 interview twice and respond to the six reflection prompts in complete sentences.",
    subject: "Listening · Daniel",
    classId: "class-b2",
    due: "2026-09-08",
    dueLabel: "Monday, 12:00",
    status: "todo",
    attachments: [{ id: "attachment-a2", name: "Reflection prompts.docx", size: "84 KB" }],
  },
  {
    id: "a3",
    title: "Reported speech practice",
    body: "Complete exercises 1–4, then rewrite the final dialogue using reported speech.",
    subject: "Grammar · Elena",
    classId: "class-b2",
    due: "2026-09-01",
    dueLabel: "Sep 1",
    status: "graded",
    attachments: [],
    score: "18/20",
  },
  {
    id: "a4",
    title: "Paired speaking reflection",
    body: "Summarize your paired discussion and note two expressions you want to reuse in class.",
    subject: "Speaking · Elena",
    classId: "class-b2",
    due: "2026-08-28",
    dueLabel: "Aug 28",
    status: "submitted",
    attachments: [],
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

export const demoCredentials = {
  student: { email: "student@aura.university", password: "student123" },
  teacher: { email: "teacher@aura.university", password: "teacher123" },
  admin: { email: "admin@aura.university", password: "admin123" },
};
