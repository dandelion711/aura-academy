import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import {
  demoClasses,
  demoStudents,
  demoTeachers,
  type ClassRecord,
  type StudentRecord,
  type TeacherRecord,
} from "@/lib/portal-data";
import {
  createClassRecord,
  createManagedAccount,
  loadStaffData,
  updateManagedAccount,
} from "@/lib/portal-api";
import { PortalShell, type PortalNavItem } from "./PortalShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const baseNav: PortalNavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "classes", label: "Classes", icon: GraduationCap },
  { id: "students", label: "Students", icon: Users },
  { id: "attendance", label: "Attendance", icon: CheckCircle2 },
  { id: "assignments", label: "Assignments", icon: BookOpenCheck },
  { id: "announcements", label: "Announcements", icon: Megaphone },
];

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

function PageHeader({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
          {title}
        </h1>
        {body && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{body}</p>}
      </div>
      {action}
    </div>
  );
}

function Panel({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return <div className={`portal-card rounded-[26px] p-5 sm:p-6 ${className}`}>{children}</div>;
}

function Metric({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Users;
  tone: string;
}) {
  return (
    <Panel>
      <div className="flex items-start justify-between">
        <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${tone}`}>
          <Icon className="h-5 w-5" />
        </span>
        <BarChart3 className="h-4 w-4 text-slate-300" />
      </div>
      <p className="mt-6 text-3xl font-light text-slate-900">{value}</p>
      <p className="mt-1 text-sm text-slate-500">{label}</p>
      <p className="mt-3 text-[11px] text-emerald-600">{note}</p>
    </Panel>
  );
}

function Overview({
  role,
  students,
  classes,
  teachers,
  navigate,
}: {
  role: "teacher" | "admin";
  students: StudentRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  navigate: (id: string) => void;
}) {
  const { user } = useAuth();
  return (
    <>
      <PageHeader
        eyebrow={`${role === "admin" ? "School" : "Teaching"} workspace`}
        title={`Good afternoon, ${user?.name.split(" ")[0]}.`}
        body={
          role === "admin"
            ? "A clear view of Aura’s people, classes, and daily operations."
            : "Your classes are in good shape. Here’s what needs your attention today."
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Active students"
          value={String(students.filter((item) => item.status === "active").length)}
          note="All records up to date"
          icon={Users}
          tone="bg-sky-100 text-sky-700"
        />
        <Metric
          label="Active classes"
          value={String(classes.length)}
          note="3 lessons today"
          icon={GraduationCap}
          tone="bg-violet-100 text-violet-700"
        />
        <Metric
          label="Attendance this week"
          value="91%"
          note="↑ 3.2% from last week"
          icon={CheckCircle2}
          tone="bg-emerald-100 text-emerald-700"
        />
        <Metric
          label={role === "admin" ? "Teaching team" : "Work to review"}
          value={role === "admin" ? String(teachers.length) : "7"}
          note={role === "admin" ? "1 invitation pending" : "4 submitted today"}
          icon={role === "admin" ? ShieldCheck : BookOpenCheck}
          tone="bg-amber-100 text-amber-700"
        />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
        <Panel className="!bg-[#173c5a] text-white">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-sky-200">Next class</p>
              <h2 className="mt-4 font-serif text-3xl font-light">English B2 · Conversation Lab</h2>
              <p className="mt-2 text-sm text-slate-300">12 students · Unit 9: Future cities</p>
            </div>
            <CalendarDays className="h-6 w-6 text-sky-200" />
          </div>
          <div className="mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-center gap-2 text-sm text-slate-200">
              <Clock3 className="h-4 w-4" /> Today at 17:00
            </div>
            <Button className="rounded-full bg-white text-[#173c5a] hover:bg-sky-50">
              Open classroom <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
        </Panel>
        <Panel>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Needs attention</p>
              <p className="mt-1 text-xs text-slate-400">Quick tasks for today</p>
            </div>
            <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-semibold text-red-700">
              3
            </span>
          </div>
          <div className="mt-5 space-y-3">
            {[
              ["Mark Monday’s attendance", "English A2"],
              ["Review 4 submissions", "English B2"],
              ["Payment note for Lucas", "Student record"],
            ].map((item) => (
              <button
                key={item[0]}
                className="flex w-full items-center gap-3 rounded-2xl bg-white/60 p-3 text-left hover:bg-white"
              >
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                <span className="flex-1">
                  <span className="block text-xs font-medium text-slate-700">{item[0]}</span>
                  <span className="mt-0.5 block text-[11px] text-slate-400">{item[1]}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </button>
            ))}
          </div>
        </Panel>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel>
          <div className="mb-5 flex items-center justify-between">
            <p className="text-sm font-semibold">Your classes</p>
            <button
              onClick={() => navigate("classes")}
              className="text-xs font-medium text-sky-700"
            >
              View all
            </button>
          </div>
          {classes.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-4 border-b border-slate-100 py-3 last:border-0"
            >
              <span className="h-10 w-2 rounded-full" style={{ backgroundColor: item.color }} />
              <div className="flex-1">
                <p className="text-sm font-medium">{item.name}</p>
                <p className="mt-0.5 text-xs text-slate-400">{item.schedule}</p>
              </div>
              <span className="text-xs text-slate-500">{item.students} students</span>
            </div>
          ))}
        </Panel>
        <Panel>
          <div className="mb-5 flex items-center justify-between">
            <p className="text-sm font-semibold">Recent students</p>
            <button
              onClick={() => navigate("students")}
              className="text-xs font-medium text-sky-700"
            >
              Manage
            </button>
          </div>
          {students.slice(0, 4).map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-3 border-b border-slate-100 py-3 last:border-0"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                {item.name
                  .split(" ")
                  .map((word) => word[0])
                  .join("")}
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium">{item.name}</p>
                <p className="text-xs text-slate-400">{item.level}</p>
              </div>
              <span
                className={`h-2 w-2 rounded-full ${item.status === "active" ? "bg-emerald-500" : "bg-amber-500"}`}
              />
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}

function ClassDialog({
  onSave,
}: {
  onSave: (value: Omit<ClassRecord, "id" | "students" | "teacher">) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await onSave({
        name: String(form.get("name")),
        language: String(form.get("language")),
        level: String(form.get("level")),
        schedule: String(form.get("schedule")),
        color: String(form.get("color")),
      });
      setOpen(false);
      toast.success("Class created");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create class");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="rounded-full bg-[#173c5a]">
          <Plus className="mr-1 h-4 w-4" /> New class
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">Create a class</DialogTitle>
          <DialogDescription>
            Set the course identity and its regular meeting rhythm.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>Class name</Label>
            <Input name="name" required placeholder="English B1 · Autumn" className={fieldClass} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Language</Label>
              <Input name="language" required defaultValue="English" className={fieldClass} />
            </div>
            <div className="space-y-2">
              <Label>Level</Label>
              <Input name="level" required placeholder="B1" className={fieldClass} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Schedule</Label>
            <Input
              name="schedule"
              required
              placeholder="Mon & Wed · 17:00"
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>Class color</Label>
            <Input
              name="color"
              type="color"
              defaultValue="#74a9d8"
              className={`${fieldClass} p-2`}
            />
          </div>
          <Button disabled={saving} className="mt-2 h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Creating…" : "Create class"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ClassesView({
  classes,
  onCreate,
}: {
  classes: ClassRecord[];
  onCreate: (value: Omit<ClassRecord, "id" | "students" | "teacher">) => Promise<void>;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Teaching structure"
        title="Classes"
        body="Create cohorts, adjust schedules, and keep every class organized."
        action={<ClassDialog onSave={onCreate} />}
      />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {classes.map((item) => (
          <Panel key={item.id}>
            <div className="flex items-start justify-between">
              <span className="h-12 w-3 rounded-full" style={{ backgroundColor: item.color }} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="rounded-xl">
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem>
                    <Pencil className="mr-2 h-4 w-4" /> Edit details
                  </DropdownMenuItem>
                  <DropdownMenuItem>
                    <Users className="mr-2 h-4 w-4" /> Manage students
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <p className="mt-7 text-xs font-medium uppercase tracking-wider text-slate-400">
              {item.language} · {item.level}
            </p>
            <h2 className="mt-2 font-serif text-2xl text-slate-900">{item.name}</h2>
            <p className="mt-3 text-sm text-slate-500">{item.schedule}</p>
            <div className="mt-7 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">{item.students} students</span>
              <button className="text-xs font-semibold text-sky-700">Open class →</button>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}

function AccountDialog({
  role,
  classes,
  initial,
  onSave,
}: {
  role: "student" | "teacher";
  classes: ClassRecord[];
  initial?: StudentRecord | TeacherRecord;
  onSave: (value: {
    name: string;
    email: string;
    password: string;
    classId?: string;
    specialty?: string;
  }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await onSave({
        name: String(form.get("name")),
        email: String(form.get("email")),
        password: String(form.get("password")),
        classId: String(form.get("classId") ?? ""),
        specialty: String(form.get("specialty") ?? ""),
      });
      setOpen(false);
      toast.success(
        initial ? `${role === "student" ? "Student" : "Teacher"} updated` : "Account created",
        { description: initial ? "Changes are now live." : "Login details are ready to share." },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save account");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {initial ? (
          <Button variant="ghost" size="icon" className="rounded-xl">
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button className="rounded-full bg-[#173c5a]">
            <UserPlus className="mr-1 h-4 w-4" /> Add {role}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {initial ? `Edit ${role}` : `Create ${role} account`}
          </DialogTitle>
          <DialogDescription>
            {initial
              ? "Update account and profile information."
              : `Create a secure login to share directly with the new ${role}.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>Full name</Label>
            <Input name="name" required defaultValue={initial?.name} className={fieldClass} />
          </div>
          <div className="space-y-2">
            <Label>Email address</Label>
            <Input
              name="email"
              type="email"
              required
              defaultValue={initial?.email}
              className={fieldClass}
            />
          </div>
          {!initial && (
            <div className="space-y-2">
              <Label>Temporary password</Label>
              <Input
                name="password"
                required
                minLength={8}
                placeholder="At least 8 characters"
                className={fieldClass}
              />
              <p className="text-[11px] text-slate-400">
                The {role} should change this after signing in.
              </p>
            </div>
          )}
          {role === "student" ? (
            <div className="space-y-2">
              <Label>Class</Label>
              <Select
                name="classId"
                defaultValue={
                  "classId" in (initial ?? {}) ? (initial as StudentRecord).classId : classes[0]?.id
                }
              >
                <SelectTrigger className={fieldClass}>
                  <SelectValue placeholder="Choose a class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Specialty</Label>
              <Input
                name="specialty"
                defaultValue={(initial as TeacherRecord | undefined)?.specialty}
                placeholder="Speaking & pronunciation"
                className={fieldClass}
              />
            </div>
          )}
          <Button disabled={saving} className="mt-2 h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Saving…" : initial ? "Save changes" : "Create account"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StudentsView({
  students,
  classes,
  onCreate,
  onEdit,
}: {
  students: StudentRecord[];
  classes: ClassRecord[];
  onCreate: (value: {
    name: string;
    email: string;
    password: string;
    classId?: string;
  }) => Promise<void>;
  onEdit: (item: StudentRecord, value: { name: string; email: string }) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const filtered = students.filter((item) =>
    `${item.name} ${item.email}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Students"
        body="Create login accounts, place students in classes, and edit their information."
        action={<AccountDialog role="student" classes={classes} onSave={onCreate} />}
      />
      <Panel>
        <div className="mb-5 flex items-center gap-3 rounded-xl bg-slate-50 px-4">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search students"
            className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="pb-3">Student</th>
                <th className="pb-3">Class</th>
                <th className="pb-3">Paid through</th>
                <th className="pb-3">Status</th>
                <th className="pb-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((student) => (
                <tr key={student.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 text-[11px] font-semibold text-sky-700">
                        {student.name
                          .split(" ")
                          .map((word) => word[0])
                          .join("")}
                      </span>
                      <span>
                        <span className="block text-sm font-medium">{student.name}</span>
                        <span className="block text-xs text-slate-400">{student.email}</span>
                      </span>
                    </div>
                  </td>
                  <td className="py-4 text-sm text-slate-600">
                    {classes.find((item) => item.id === student.classId)?.name ?? "Unassigned"}
                  </td>
                  <td className="py-4 text-sm text-slate-600">{student.paidThrough}</td>
                  <td className="py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${student.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                    >
                      {student.status}
                    </span>
                  </td>
                  <td className="py-4 text-right">
                    <AccountDialog
                      role="student"
                      classes={classes}
                      initial={student}
                      onSave={(value) => onEdit(student, value)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

function TeachersView({
  teachers,
  classes,
  onCreate,
  onEdit,
}: {
  teachers: TeacherRecord[];
  classes: ClassRecord[];
  onCreate: (value: {
    name: string;
    email: string;
    password: string;
    specialty?: string;
  }) => Promise<void>;
  onEdit: (
    item: TeacherRecord,
    value: { name: string; email: string; specialty?: string },
  ) => Promise<void>;
}) {
  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Teachers"
        body="Create teacher logins, assign expertise, and manage the teaching team."
        action={<AccountDialog role="teacher" classes={classes} onSave={onCreate} />}
      />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {teachers.map((teacher) => (
          <Panel key={teacher.id}>
            <div className="flex items-start justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 font-serif text-lg text-violet-700">
                {teacher.name
                  .split(" ")
                  .map((word) => word[0])
                  .join("")}
              </span>
              <AccountDialog
                role="teacher"
                classes={classes}
                initial={teacher}
                onSave={(value) => onEdit(teacher, value)}
              />
            </div>
            <h2 className="mt-5 font-serif text-xl text-slate-900">{teacher.name}</h2>
            <p className="mt-1 text-xs text-slate-400">{teacher.email}</p>
            <p className="mt-4 text-sm text-slate-600">{teacher.specialty}</p>
            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">{teacher.classCount} classes</span>
              <span
                className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${teacher.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
              >
                {teacher.status}
              </span>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}

function AttendanceManager({ students }: { students: StudentRecord[] }) {
  const [statuses, setStatuses] = useState<Record<string, string>>({
    s1: "present",
    s2: "present",
    s3: "late",
    s4: "excused",
    s5: "present",
  });
  return (
    <>
      <PageHeader
        eyebrow="Today · Conversation Lab"
        title="Mark attendance"
        body="Choose a status for every student, then save the lesson register."
        action={
          <Button
            onClick={() => toast.success("Attendance saved")}
            className="rounded-full bg-[#173c5a]"
          >
            Save attendance
          </Button>
        }
      />
      <Panel>
        {students.map((student) => (
          <div
            key={student.id}
            className="flex flex-col gap-3 border-b border-slate-100 py-4 first:pt-0 last:border-0 last:pb-0 sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold">
                {student.name
                  .split(" ")
                  .map((word) => word[0])
                  .join("")}
              </span>
              <div>
                <p className="text-sm font-medium">{student.name}</p>
                <p className="text-xs text-slate-400">{student.level}</p>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
              {["present", "late", "absent", "excused"].map((status) => (
                <button
                  key={status}
                  onClick={() => setStatuses((value) => ({ ...value, [student.id]: status }))}
                  className={`rounded-lg px-2 py-2 text-[10px] font-semibold capitalize transition-colors ${statuses[student.id] === status ? (status === "present" ? "bg-emerald-500 text-white" : status === "late" ? "bg-amber-400 text-white" : status === "absent" ? "bg-red-500 text-white" : "bg-sky-500 text-white") : "text-slate-500"}`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        ))}
      </Panel>
    </>
  );
}

function AssignmentManager() {
  return (
    <>
      <PageHeader
        eyebrow="Coursework"
        title="Assignments"
        body="Create work, set due dates, and review student submissions."
        action={
          <Button
            onClick={() => toast.success("New assignment draft opened")}
            className="rounded-full bg-[#173c5a]"
          >
            <Plus className="mr-1 h-4 w-4" /> New assignment
          </Button>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        {[
          ["The city I would build", "Due Sep 5", "8/12 submitted"],
          ["Unit 8 listening journal", "Due Sep 8", "3/12 submitted"],
          ["Reported speech practice", "Closed Sep 1", "12/12 graded"],
        ].map((item, index) => (
          <Panel key={item[0]}>
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${index === 2 ? "bg-emerald-100 text-emerald-700" : "bg-violet-100 text-violet-700"}`}
            >
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <h2 className="mt-5 font-serif text-xl">{item[0]}</h2>
            <p className="mt-2 text-xs text-slate-400">{item[1]}</p>
            <div className="mt-6 h-1.5 rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-violet-500"
                style={{ width: index === 0 ? "67%" : index === 1 ? "25%" : "100%" }}
              />
            </div>
            <p className="mt-3 text-xs text-slate-500">{item[2]}</p>
          </Panel>
        ))}
      </div>
    </>
  );
}

function AnnouncementManager() {
  const [message, setMessage] = useState("");
  return (
    <>
      <PageHeader
        eyebrow="Communication"
        title="Announcements"
        body="Send updates to a class or to the whole university."
      />
      <div className="grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <Panel>
          <p className="text-sm font-semibold">New announcement</p>
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label>Audience</Label>
              <Select defaultValue="b2">
                <SelectTrigger className={fieldClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="b2">English B2 · Spring</SelectItem>
                  <SelectItem value="all">All my students</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input placeholder="What’s new?" className={fieldClass} />
            </div>
            <div className="space-y-2">
              <Label>Message</Label>
              <Textarea
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Write a clear, friendly update…"
                className="min-h-32 rounded-xl border-slate-200 bg-white shadow-none"
              />
            </div>
            <Button
              onClick={() => {
                if (!message.trim()) return toast.error("Add a message first");
                setMessage("");
                toast.success("Announcement published");
              }}
              className="w-full rounded-xl bg-[#173c5a]"
            >
              <Send className="mr-2 h-4 w-4" /> Publish
            </Button>
          </div>
        </Panel>
        <Panel>
          <p className="text-sm font-semibold">Recent announcements</p>
          {[
            ["Friday conversation club", "English B2 · Spring", "2 hours ago"],
            ["October lesson calendar", "All students", "Yesterday"],
            ["Mid-course exam results", "English B2 · Spring", "Aug 29"],
          ].map((item) => (
            <div
              key={item[0]}
              className="flex items-center gap-4 border-b border-slate-100 py-5 last:border-0"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
                <Megaphone className="h-5 w-5" />
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium">{item[0]}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {item[1]} · {item[2]}
                </p>
              </div>
              <MoreHorizontal className="h-4 w-4 text-slate-300" />
            </div>
          ))}
        </Panel>
      </div>
    </>
  );
}

export function StaffPortal() {
  const { user } = useAuth();
  const role = user?.role === "admin" ? "admin" : "teacher";
  const [active, setActive] = useState("overview");
  const [classes, setClasses] = useState(demoClasses);
  const [students, setStudents] = useState(demoStudents);
  const [teachers, setTeachers] = useState(demoTeachers);
  useEffect(() => {
    loadStaffData()
      .then((data) => {
        if (!data) return;
        setClasses(data.classes);
        setStudents(data.students);
        setTeachers(data.teachers);
      })
      .catch((error) => toast.error("Could not load portal data", { description: error.message }));
  }, []);
  const nav = useMemo(
    () =>
      role === "admin"
        ? [
            ...baseNav.slice(0, 3),
            { id: "teachers", label: "Teachers", icon: ShieldCheck },
            ...baseNav.slice(3),
          ]
        : baseNav,
    [role],
  );
  const createClass = async (value: Omit<ClassRecord, "id" | "students" | "teacher">) => {
    const result = await createClassRecord(value, user!.id);
    setClasses((items) => [
      ...items,
      { ...value, id: result.id, students: 0, teacher: user!.name },
    ]);
  };
  const createStudent = async (value: {
    name: string;
    email: string;
    password: string;
    classId?: string;
  }) => {
    const result = await createManagedAccount({
      role: "student",
      fullName: value.name,
      email: value.email,
      password: value.password,
      classId: value.classId,
    });
    setStudents((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        classId: value.classId ?? "",
        level: classes.find((item) => item.id === value.classId)?.level ?? "—",
        paidThrough: "Not set",
        status: "active",
      },
    ]);
  };
  const createTeacher = async (value: {
    name: string;
    email: string;
    password: string;
    specialty?: string;
  }) => {
    const result = await createManagedAccount({
      role: "teacher",
      fullName: value.name,
      email: value.email,
      password: value.password,
      specialty: value.specialty,
    });
    setTeachers((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        specialty: value.specialty ?? "General English",
        classCount: 0,
        status: "active",
      },
    ]);
  };
  const editStudent = async (item: StudentRecord, value: { name: string; email: string }) => {
    await updateManagedAccount(item.id, { fullName: value.name, email: value.email });
    setStudents((items) =>
      items.map((current) =>
        current.id === item.id ? { ...current, name: value.name, email: value.email } : current,
      ),
    );
  };
  const editTeacher = async (
    item: TeacherRecord,
    value: { name: string; email: string; specialty?: string },
  ) => {
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email: value.email,
      specialty: value.specialty,
    });
    setTeachers((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email: value.email,
              specialty: value.specialty ?? current.specialty,
            }
          : current,
      ),
    );
  };
  const content =
    active === "overview" ? (
      <Overview
        role={role}
        students={students}
        classes={classes}
        teachers={teachers}
        navigate={setActive}
      />
    ) : active === "classes" ? (
      <ClassesView classes={classes} onCreate={createClass} />
    ) : active === "students" ? (
      <StudentsView
        students={students}
        classes={classes}
        onCreate={createStudent}
        onEdit={editStudent}
      />
    ) : active === "teachers" ? (
      <TeachersView
        teachers={teachers}
        classes={classes}
        onCreate={createTeacher}
        onEdit={editTeacher}
      />
    ) : active === "attendance" ? (
      <AttendanceManager students={students} />
    ) : active === "assignments" ? (
      <AssignmentManager />
    ) : (
      <AnnouncementManager />
    );
  return (
    <PortalShell active={active} onNavigate={setActive} nav={nav}>
      {content}
    </PortalShell>
  );
}
