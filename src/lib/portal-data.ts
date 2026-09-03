export type UserRole = "student" | "teacher" | "admin";
export type AttendanceStatus = "present" | "late" | "absent" | "excused";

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
  students: number;
  color: string;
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
  subject: string;
  due: string;
  dueLabel: string;
  status: "todo" | "submitted" | "graded";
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
    subject: "Writing · Elena",
    due: "2026-09-05",
    dueLabel: "Tomorrow, 18:00",
    status: "todo",
  },
  {
    id: "a2",
    title: "Unit 8 listening journal",
    subject: "Listening · Daniel",
    due: "2026-09-08",
    dueLabel: "Monday, 12:00",
    status: "todo",
  },
  {
    id: "a3",
    title: "Reported speech practice",
    subject: "Grammar · Elena",
    due: "2026-09-01",
    dueLabel: "Sep 1",
    status: "graded",
    score: "18/20",
  },
  {
    id: "a4",
    title: "Paired speaking reflection",
    subject: "Speaking · Elena",
    due: "2026-08-28",
    dueLabel: "Aug 28",
    status: "submitted",
  },
];

export const attendanceHistory: { date: string; lesson: string; status: AttendanceStatus }[] = [
  { date: "Sep 2", lesson: "Conversation Lab", status: "present" },
  { date: "Aug 31", lesson: "Grammar Workshop", status: "present" },
  { date: "Aug 29", lesson: "Listening Studio", status: "late" },
  { date: "Aug 27", lesson: "Conversation Lab", status: "present" },
  { date: "Aug 24", lesson: "Grammar Workshop", status: "excused" },
  { date: "Aug 22", lesson: "Listening Studio", status: "present" },
  { date: "Aug 20", lesson: "Conversation Lab", status: "absent" },
  { date: "Aug 17", lesson: "Grammar Workshop", status: "present" },
];

export const demoCredentials = {
  student: { email: "student@aura.university", password: "student123" },
  teacher: { email: "teacher@aura.university", password: "teacher123" },
  admin: { email: "admin@aura.university", password: "admin123" },
};
