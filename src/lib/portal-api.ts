import { isSupabaseConfigured, supabase } from "./supabase";
import {
  formatScheduleSlots,
  type AttendanceStatus,
  type ClassRecord,
  type LessonAttendanceRecord,
  type MonthlyClassworkRecord,
  type ScheduleSlot,
  type StudentRecord,
  type TeacherRecord,
  type UserRole,
} from "./portal-data";

type ClassRow = {
  id: string;
  name: string;
  language: string;
  level: string;
  schedule_label: string | null;
  color: string | null;
  teacher: { full_name: string } | null;
  class_enrollments: { count: number }[];
  class_schedule_slots: {
    id: string;
    day_of_week: number;
    starts_at: string;
    duration_minutes: number;
  }[];
};

type AttendanceRegisterRow = {
  lesson_id: string;
  class_id: string;
  class_name: string;
  level: string;
  lesson_title: string;
  starts_at: string;
  duration_minutes: number;
  student_id: string;
  student_name: string;
  status: AttendanceStatus | null;
};

type MonthlyClassworkRow = {
  class_id: string;
  student_id: string;
  month: string;
  score: number;
};

type StudentRow = {
  id: string;
  full_name: string;
  email: string;
  status: string;
  class_enrollments: { class_id: string; classes: { level: string } | null }[];
  billing_accounts: { paid_through: string | null }[];
};

type TeacherRow = {
  id: string;
  full_name: string;
  email: string;
  specialty: string | null;
  status: string;
  classes: { count: number }[];
};

export type ManagedAccountInput = {
  role: Extract<UserRole, "student" | "teacher">;
  fullName: string;
  email: string;
  password: string;
  classId?: string;
  specialty?: string;
};

export async function createManagedAccount(input: ManagedAccountInput) {
  if (!isSupabaseConfigured || !supabase) return { id: crypto.randomUUID() };
  const { data, error } = await supabase.functions.invoke("manage-user", {
    body: { action: "create", ...input },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data.user as { id: string };
}

export async function updateManagedAccount(
  id: string,
  input: { fullName: string; email: string; specialty?: string; status?: string },
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { data, error } = await supabase.functions.invoke("manage-user", {
    body: { action: "update", userId: id, ...input },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
}

export async function createClassRecord(
  input: Omit<ClassRecord, "id" | "students" | "teacher">,
  teacherId: string,
) {
  if (!isSupabaseConfigured || !supabase) return { id: crypto.randomUUID() };
  const { data, error } = await supabase
    .from("classes")
    .insert({
      name: input.name,
      language: input.language,
      level: input.level,
      teacher_id: teacherId,
      schedule_label: input.schedule,
      color: input.color,
    })
    .select("id")
    .single();
  if (error) throw error;
  if (input.scheduleSlots.length) {
    const { error: scheduleError } = await supabase.from("class_schedule_slots").insert(
      input.scheduleSlots.map((slot) => ({
        class_id: data.id,
        day_of_week: slot.dayOfWeek,
        starts_at: slot.startTime,
        duration_minutes: slot.durationMinutes,
      })),
    );
    if (scheduleError) {
      await supabase.from("classes").delete().eq("id", data.id);
      throw scheduleError;
    }
  }
  return data;
}

export async function updateClassRecord(input: ClassRecord, teacherId: string) {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase
    .from("classes")
    .update({
      name: input.name,
      language: input.language,
      level: input.level,
      teacher_id: teacherId,
      schedule_label: input.schedule,
      color: input.color,
    })
    .eq("id", input.id);
  if (error) throw error;
  const { error: clearError } = await supabase
    .from("class_schedule_slots")
    .delete()
    .eq("class_id", input.id);
  if (clearError) throw clearError;
  if (input.scheduleSlots.length) {
    const { error: scheduleError } = await supabase.from("class_schedule_slots").insert(
      input.scheduleSlots.map((slot) => ({
        class_id: input.id,
        day_of_week: slot.dayOfWeek,
        starts_at: slot.startTime,
        duration_minutes: slot.durationMinutes,
      })),
    );
    if (scheduleError) throw scheduleError;
  }
}

export async function saveAttendance(
  lessonId: string,
  statuses: Record<string, AttendanceStatus>,
  markedBy: string,
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from("attendance").upsert(
    Object.entries(statuses).map(([studentId, status]) => ({
      lesson_id: lessonId,
      student_id: studentId,
      status,
      marked_by: markedBy,
      marked_at: new Date().toISOString(),
    })),
    { onConflict: "lesson_id,student_id" },
  );
  if (error) throw error;
}

export async function saveMonthlyClasswork(
  classId: string,
  studentId: string,
  month: string,
  score: number,
  updatedBy: string,
) {
  if (!isSupabaseConfigured || !supabase) return;
  const { error } = await supabase.from("monthly_classwork").upsert(
    {
      class_id: classId,
      student_id: studentId,
      month: `${month}-01`,
      score,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "class_id,student_id,month" },
  );
  if (error) throw error;
}

export async function loadStaffData() {
  if (!isSupabaseConfigured || !supabase) return null;
  const [classResponse, studentResponse, teacherResponse, attendanceResponse, classworkResponse] =
    await Promise.all([
      supabase
        .from("classes")
        .select(
          "id,name,language,level,schedule_label,color,teacher:profiles!classes_teacher_id_fkey(full_name),class_enrollments(count),class_schedule_slots(id,day_of_week,starts_at,duration_minutes)",
        ),
      supabase
        .from("profiles")
        .select(
          "id,full_name,email,status,class_enrollments(class_id,classes(level)),billing_accounts(paid_through)",
        )
        .eq("role", "student"),
      supabase
        .from("profiles")
        .select("id,full_name,email,specialty,status,classes!classes_teacher_id_fkey(count)")
        .eq("role", "teacher"),
      supabase
        .from("lesson_attendance_register")
        .select(
          "lesson_id,class_id,class_name,level,lesson_title,starts_at,duration_minutes,student_id,student_name,status",
        )
        .order("starts_at", { ascending: false }),
      supabase.from("monthly_classwork").select("class_id,student_id,month,score"),
    ]);
  const error =
    classResponse.error ??
    studentResponse.error ??
    teacherResponse.error ??
    attendanceResponse.error ??
    classworkResponse.error;
  if (error) throw error;

  const classRows = (classResponse.data ?? []) as unknown as ClassRow[];
  const studentRows = (studentResponse.data ?? []) as unknown as StudentRow[];
  const teacherRows = (teacherResponse.data ?? []) as unknown as TeacherRow[];
  const attendanceRows = (attendanceResponse.data ?? []) as unknown as AttendanceRegisterRow[];
  const classworkRows = (classworkResponse.data ?? []) as unknown as MonthlyClassworkRow[];
  const classes: ClassRecord[] = classRows.map((row) => ({
    ...(() => {
      const scheduleSlots: ScheduleSlot[] = (row.class_schedule_slots ?? []).map((slot) => ({
        id: slot.id,
        dayOfWeek: slot.day_of_week,
        startTime: slot.starts_at.slice(0, 5),
        durationMinutes: slot.duration_minutes,
      }));
      return {
        scheduleSlots,
        schedule: scheduleSlots.length
          ? formatScheduleSlots(scheduleSlots)
          : (row.schedule_label ?? "Schedule not set"),
      };
    })(),
    id: row.id,
    name: row.name,
    language: row.language,
    level: row.level,
    teacher: row.teacher?.full_name ?? "Unassigned",
    students: row.class_enrollments?.[0]?.count ?? 0,
    color: row.color ?? "#74a9d8",
  }));
  const students: StudentRecord[] = studentRows.map((row) => ({
    id: row.id,
    name: row.full_name,
    email: row.email,
    classId: row.class_enrollments?.[0]?.class_id ?? "",
    level: row.class_enrollments?.[0]?.classes?.level ?? "—",
    paidThrough: row.billing_accounts?.[0]?.paid_through ?? "Not set",
    status: row.status === "paused" ? "paused" : "active",
  }));
  const teachers: TeacherRecord[] = teacherRows.map((row) => ({
    id: row.id,
    name: row.full_name,
    email: row.email,
    specialty: row.specialty ?? "General English",
    classCount: row.classes?.[0]?.count ?? 0,
    status: row.status === "invited" ? "invited" : "active",
  }));
  const attendanceRecords: LessonAttendanceRecord[] = attendanceRows.map((row) => ({
    lessonId: row.lesson_id,
    classId: row.class_id,
    className: row.class_name,
    level: row.level,
    lessonTitle: row.lesson_title,
    startsAt: row.starts_at,
    durationMinutes: row.duration_minutes,
    studentId: row.student_id,
    studentName: row.student_name,
    status: row.status,
  }));
  const monthlyClasswork: MonthlyClassworkRecord[] = classworkRows.map((row) => ({
    classId: row.class_id,
    studentId: row.student_id,
    month: row.month.slice(0, 7),
    score: Number(row.score),
  }));
  return { classes, students, teachers, attendanceRecords, monthlyClasswork };
}
