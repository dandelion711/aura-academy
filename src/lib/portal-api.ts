import { isSupabaseConfigured, supabase } from "./supabase";
import type { ClassRecord, StudentRecord, TeacherRecord, UserRole } from "./portal-data";

type ClassRow = {
  id: string;
  name: string;
  language: string;
  level: string;
  schedule_label: string | null;
  color: string | null;
  teacher: { full_name: string } | null;
  class_enrollments: { count: number }[];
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
}

export async function loadStaffData() {
  if (!isSupabaseConfigured || !supabase) return null;
  const [classResponse, studentResponse, teacherResponse] = await Promise.all([
    supabase
      .from("classes")
      .select(
        "id,name,language,level,schedule_label,color,teacher:profiles!classes_teacher_id_fkey(full_name),class_enrollments(count)",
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
  ]);
  const error = classResponse.error ?? studentResponse.error ?? teacherResponse.error;
  if (error) throw error;

  const classRows = (classResponse.data ?? []) as unknown as ClassRow[];
  const studentRows = (studentResponse.data ?? []) as unknown as StudentRow[];
  const teacherRows = (teacherResponse.data ?? []) as unknown as TeacherRow[];
  const classes: ClassRecord[] = classRows.map((row) => ({
    id: row.id,
    name: row.name,
    language: row.language,
    level: row.level,
    teacher: row.teacher?.full_name ?? "Unassigned",
    schedule: row.schedule_label ?? "Schedule not set",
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
  return { classes, students, teachers };
}
