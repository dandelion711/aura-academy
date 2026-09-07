import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDashed,
  Clock3,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  WEEKDAY_ORDER,
  WEEKDAYS,
  classScheduleLabel,
  classScheduleSlots,
  type ClassRecord,
  type CohortSubject,
  type ScheduleSlot,
  type StudentRecord,
  type TeacherRecord,
  type TeachingAssignment,
} from "@/lib/portal-data";
import type { CohortDetailsInput } from "@/lib/portal-api";

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

function CohortPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`portal-card rounded-[26px] p-5 sm:p-6 ${className}`}>{children}</section>
  );
}

function statusClass(status: ClassRecord["status"]) {
  if (status === "active") return "bg-emerald-100 text-emerald-700";
  if (status === "archived") return "bg-slate-200 text-slate-600";
  return "bg-amber-100 text-amber-700";
}

function cohortReadiness(cohort: ClassRecord) {
  const hasAssignment = cohort.subjects.some((subject) =>
    subject.assignments.some((assignment) => assignment.status === "active"),
  );
  return [
    { id: "students", label: "Add students", done: cohort.studentIds.length > 0, tab: "people" },
    { id: "teachers", label: "Add teachers", done: cohort.teacherIds.length > 0, tab: "people" },
    { id: "subjects", label: "Add subjects", done: cohort.subjects.length > 0, tab: "subjects" },
    { id: "assignments", label: "Assign teachers", done: hasAssignment, tab: "subjects" },
    {
      id: "schedule",
      label: "Schedule lessons",
      done: classScheduleSlots(cohort).length > 0,
      tab: "schedule",
    },
  ];
}

function CohortDetailsDialog({
  initial,
  trigger,
  onSave,
}: {
  initial?: ClassRecord;
  trigger?: ReactNode;
  onSave: (value: CohortDetailsInput) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await onSave({
        name: String(form.get("name") ?? "").trim(),
        term: String(form.get("term") ?? "").trim(),
        language: String(form.get("language") ?? "English").trim(),
        level: String(form.get("level") ?? "").trim(),
        color: String(form.get("color") ?? "#74a9d8"),
        status: initial?.status ?? "draft",
      });
      setOpen(false);
      toast.success(initial ? "Cohort details updated" : "Blank cohort created");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save cohort");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="rounded-full bg-[#173c5a]">
            <Plus className="mr-1 h-4 w-4" /> New cohort
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {initial ? "Edit cohort" : "Create a blank cohort"}
          </DialogTitle>
          <DialogDescription>
            {initial
              ? "Update the cohort identity without changing its people or teaching plan."
              : "Start with the basics. Add people, subjects, teachers, and lessons after creation."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>Cohort name</Label>
            <Input
              name="name"
              required
              defaultValue={initial?.name}
              placeholder="English B1 · Autumn"
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>
              Term <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Input
              name="term"
              defaultValue={initial?.term}
              placeholder="Autumn 2026"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Language</Label>
              <Input
                name="language"
                defaultValue={initial?.language ?? "English"}
                className={fieldClass}
              />
            </div>
            <div className="space-y-2">
              <Label>Level</Label>
              <Input
                name="level"
                defaultValue={initial?.level}
                placeholder="B1"
                className={fieldClass}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Cohort color</Label>
            <Input
              name="color"
              type="color"
              defaultValue={initial?.color ?? "#74a9d8"}
              className={`${fieldClass} p-2`}
            />
          </div>
          <Button disabled={saving} className="mt-2 h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Saving…" : initial ? "Save details" : "Create cohort"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CohortsView({
  role,
  classes,
  teachers,
  onCreate,
  onOpen,
}: {
  role: "teacher" | "admin";
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  onCreate: (value: CohortDetailsInput) => Promise<void>;
  onOpen: (item: ClassRecord) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(4);
  const ordered = [...classes].sort((a, b) => {
    const rank = { active: 0, draft: 1, archived: 2 };
    return rank[a.status] - rank[b.status] || a.name.localeCompare(b.name);
  });
  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            Teaching structure
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {role === "admin" ? "Cohorts" : "Your classes"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {role === "admin"
              ? "Create a blank cohort, then build its people, subjects, teaching team, and schedule in any order."
              : "Each class can include several subjects and teachers. Open one for the complete teaching plan."}
          </p>
        </div>
        {role === "admin" && <CohortDetailsDialog onSave={onCreate} />}
      </div>
      <CohortPanel>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {ordered.slice(0, visibleCount).map((cohort) => {
            const teacherNames = cohort.teacherIds
              .map((id) => teachers.find((teacher) => teacher.id === id)?.name)
              .filter(Boolean);
            const readiness = cohortReadiness(cohort);
            const completed = readiness.filter((item) => item.done).length;
            return (
              <button
                type="button"
                key={cohort.id}
                onClick={() => onOpen(cohort)}
                className="group rounded-2xl border border-white bg-white/55 p-5 text-left transition hover:-translate-y-0.5 hover:bg-white hover:shadow-lg"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="h-12 w-3 rounded-full"
                    style={{ backgroundColor: cohort.color }}
                  />
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${statusClass(cohort.status)}`}
                  >
                    {cohort.status}
                  </span>
                </div>
                <p className="mt-6 text-xs font-medium uppercase tracking-wider text-slate-400">
                  {[cohort.language, cohort.level, cohort.term].filter(Boolean).join(" · ") ||
                    "Blank cohort"}
                </p>
                <h2 className="mt-2 font-serif text-2xl text-slate-900">{cohort.name}</h2>
                <p className="mt-3 line-clamp-2 min-h-10 text-sm text-slate-500">
                  {cohort.subjects.length
                    ? cohort.subjects.map((subject) => subject.name).join(" · ")
                    : "No subjects yet"}
                </p>
                <p className="mt-3 truncate text-xs text-sky-700">
                  {teacherNames.length ? teacherNames.join(", ") : "No teachers yet"}
                </p>
                <div className="mt-6 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
                  <span>
                    <strong className="block text-base text-slate-800">
                      {cohort.studentIds.length}
                    </strong>
                    <small className="text-[10px] text-slate-400">Students</small>
                  </span>
                  <span>
                    <strong className="block text-base text-slate-800">
                      {cohort.teacherIds.length}
                    </strong>
                    <small className="text-[10px] text-slate-400">Teachers</small>
                  </span>
                  <span>
                    <strong className="block text-base text-slate-800">
                      {cohort.subjects.length}
                    </strong>
                    <small className="text-[10px] text-slate-400">Subjects</small>
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    {completed}/{readiness.length} setup steps
                  </span>
                  <span className="font-semibold text-sky-700">
                    Open <ChevronRight className="inline h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        {!ordered.length && (
          <div className="py-14 text-center">
            <GraduationCap className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700">No cohorts yet</p>
            <p className="mt-1 text-xs text-slate-400">
              Create one to start building the teaching structure.
            </p>
          </div>
        )}
        {visibleCount < ordered.length && (
          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            <Button
              variant="outline"
              onClick={() => setVisibleCount((count) => count + 4)}
              className="rounded-full bg-white/70"
            >
              Load more · {ordered.length - visibleCount} remaining
            </Button>
          </div>
        )}
      </CohortPanel>
    </>
  );
}

function SubjectDialog({
  trigger,
  onSave,
}: {
  trigger?: ReactNode;
  onSave: (subject: CohortSubject) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await onSave({
        id: crypto.randomUUID(),
        name: String(form.get("name") ?? "").trim(),
        color: String(form.get("color") ?? "#74a9d8"),
        assignments: [],
        scheduleSlots: [],
      });
      setOpen(false);
      toast.success("Subject added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add subject");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="rounded-full bg-[#173c5a]">
            <Plus className="mr-1 h-4 w-4" /> Add subject
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">Add a subject</DialogTitle>
          <DialogDescription>
            Teachers and schedules are assigned after the subject is created.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>Subject name</Label>
            <Input name="name" required placeholder="Academic writing" className={fieldClass} />
          </div>
          <div className="space-y-2">
            <Label>Color</Label>
            <Input
              name="color"
              type="color"
              defaultValue="#74a9d8"
              className={`${fieldClass} p-2`}
            />
          </div>
          <Button disabled={saving} className="h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Adding…" : "Add subject"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TeachingAssignmentDialog({
  subject,
  teachers,
  allowedTeacherIds,
  onSave,
}: {
  subject: CohortSubject;
  teachers: TeacherRecord[];
  allowedTeacherIds: string[];
  onSave: (assignment: TeachingAssignment) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const available = teachers.filter(
    (teacher) =>
      allowedTeacherIds.includes(teacher.id) &&
      teacher.status === "active" &&
      !subject.assignments.some(
        (assignment) => assignment.teacherId === teacher.id && assignment.status === "active",
      ),
  );
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const teacherId = String(form.get("teacherId") ?? "");
    if (!teacherId) return toast.error("Choose a teacher");
    setSaving(true);
    try {
      await onSave({
        id: crypto.randomUUID(),
        teacherId,
        role: String(form.get("role") ?? "lead") as TeachingAssignment["role"],
        focus: String(form.get("focus") ?? "").trim(),
        hourlyRate: 0,
        status: "active",
      });
      setOpen(false);
      toast.success("Teacher assigned to subject");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not assign teacher");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={!available.length}
          className="rounded-full bg-white/60"
        >
          <UserPlus className="mr-1 h-3.5 w-3.5" /> Assign teacher
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">Assign teacher</DialogTitle>
          <DialogDescription>
            Set the teaching role and focus for {subject.name}. Cohort payment rates are managed in
            Payments & billing.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>Teacher</Label>
            <Select name="teacherId" required>
              <SelectTrigger className={fieldClass}>
                <SelectValue placeholder="Choose a cohort teacher" />
              </SelectTrigger>
              <SelectContent>
                {available.map((teacher) => (
                  <SelectItem key={teacher.id} value={teacher.id}>
                    {teacher.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Role</Label>
            <Select name="role" defaultValue="lead">
              <SelectTrigger className={fieldClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="lead">Lead</SelectItem>
                <SelectItem value="support">Support</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Teaching focus</Label>
            <Input name="focus" placeholder="Discussion and pronunciation" className={fieldClass} />
          </div>
          <Button disabled={saving} className="h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Assigning…" : "Assign teacher"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ScheduleDialog({
  subject,
  onSave,
}: {
  subject: CohortSubject;
  onSave: (slot: ScheduleSlot) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const activeAssignments = subject.assignments.filter(
    (assignment) => assignment.status === "active",
  );
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await onSave({
        id: crypto.randomUUID(),
        subjectId: subject.id,
        teachingAssignmentId: String(form.get("teachingAssignmentId") ?? "") || undefined,
        dayOfWeek: Number(form.get("dayOfWeek") ?? 1),
        startTime: String(form.get("startTime") ?? "17:00"),
        durationMinutes: Number(form.get("durationMinutes") ?? 60),
      });
      setOpen(false);
      toast.success("Weekly lesson added");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add lesson");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={!activeAssignments.length}
          className="rounded-full bg-white/60"
        >
          <Plus className="mr-1 h-3.5 w-3.5" /> Add lesson
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            Schedule {subject.name}
          </DialogTitle>
          <DialogDescription>
            Each weekly slot points to the teacher assignment responsible for that lesson.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>Teacher assignment</Label>
            <Select name="teachingAssignmentId" required>
              <SelectTrigger className={fieldClass}>
                <SelectValue placeholder="Choose teacher" />
              </SelectTrigger>
              <SelectContent>
                {activeAssignments.map((assignment) => (
                  <SelectItem key={assignment.id} value={assignment.id}>
                    {assignment.role === "lead" ? "Lead" : "Support"} ·{" "}
                    {assignment.focus || "General instruction"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Day</Label>
              <Select name="dayOfWeek" defaultValue="1">
                <SelectTrigger className={fieldClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEEKDAY_ORDER.map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {WEEKDAYS[day]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Start</Label>
              <Input
                name="startTime"
                type="time"
                defaultValue="17:00"
                required
                className={fieldClass}
              />
            </div>
            <div className="space-y-2">
              <Label>Duration</Label>
              <Select name="durationMinutes" defaultValue="60">
                <SelectTrigger className={fieldClass}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[45, 60, 90, 120].map((minutes) => (
                    <SelectItem key={minutes} value={String(minutes)}>
                      {minutes} min
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button disabled={saving} className="h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Adding…" : "Add weekly lesson"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PeopleList({
  kind,
  people,
  memberIds,
  canManage,
  onToggle,
}: {
  kind: "students" | "teachers";
  people: (StudentRecord | TeacherRecord)[];
  memberIds: string[];
  canManage: boolean;
  onToggle: (id: string, active: boolean) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(5);
  const [busyId, setBusyId] = useState("");
  const filtered = useMemo(
    () =>
      people.filter((person) =>
        `${person.name} ${person.email}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [people, query],
  );
  return (
    <CohortPanel>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold capitalize">{kind}</p>
          <p className="mt-1 text-xs text-slate-400">{memberIds.length} in this cohort</p>
        </div>
        <Users className="h-5 w-5 text-slate-300" />
      </div>
      {canManage && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setVisibleCount(5);
            }}
            placeholder={`Search all ${kind}`}
            className="h-10 w-full bg-transparent text-sm outline-none"
          />
        </div>
      )}
      <div className="mt-3 space-y-2">
        {filtered.slice(0, canManage ? visibleCount : filtered.length).map((person) => {
          const member = memberIds.includes(person.id);
          if (!canManage && !member) return null;
          return (
            <div
              key={person.id}
              className={`flex items-center gap-3 rounded-2xl p-3 ${member ? "bg-white/75" : "bg-slate-50/70"}`}
            >
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-semibold ${member ? "bg-sky-100 text-sky-700" : "bg-slate-200 text-slate-500"}`}
              >
                {person.name
                  .split(" ")
                  .map((word) => word[0])
                  .join("")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-slate-700">
                  {person.name}
                </span>
                <span className="block truncate text-xs text-slate-400">{person.email}</span>
              </span>
              {canManage && (
                <Button
                  type="button"
                  variant={member ? "ghost" : "outline"}
                  size="sm"
                  disabled={busyId === person.id || person.status !== "active"}
                  onClick={async () => {
                    setBusyId(person.id);
                    try {
                      await onToggle(person.id, !member);
                      toast.success(
                        member
                          ? `${person.name} removed from cohort`
                          : `${person.name} added to cohort`,
                      );
                    } catch (error) {
                      toast.error(
                        error instanceof Error ? error.message : "Could not update membership",
                      );
                    } finally {
                      setBusyId("");
                    }
                  }}
                  className={`rounded-full ${member ? "text-red-600" : "bg-white text-sky-700"}`}
                >
                  {busyId === person.id ? "Saving…" : member ? "Remove" : "Add"}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {canManage && visibleCount < filtered.length && (
        <div className="mt-4 border-t border-slate-100 pt-4 text-center">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setVisibleCount((count) => count + 5)}
            className="rounded-full text-sky-700"
          >
            Load more · {filtered.length - visibleCount} remaining
          </Button>
        </div>
      )}
    </CohortPanel>
  );
}

function CohortDates({
  cohort,
  canManage,
  onSave,
}: {
  cohort: ClassRecord;
  canManage: boolean;
  onSave: (startsOn: string, endsOn: string) => Promise<void>;
}) {
  const [startsOn, setStartsOn] = useState(cohort.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(cohort.endsOn ?? "");
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!startsOn || !endsOn || endsOn < startsOn) {
      toast.error("Choose an ending date on or after the beginning date");
      return;
    }
    setSaving(true);
    try {
      await onSave(startsOn, endsOn);
      toast.success("Cohort dates and scheduled lessons updated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update cohort dates");
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="mb-6 border-b border-slate-200 pb-6">
      <h2 className="font-semibold">Cohort dates</h2>
      {canManage ? (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div className="space-y-2">
              <Label htmlFor="cohort-start">Beginning date</Label>
              <Input
                id="cohort-start"
                type="date"
                required
                value={startsOn}
                disabled={saving}
                onChange={(event) => setStartsOn(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cohort-end">Ending date</Label>
              <Input
                id="cohort-end"
                type="date"
                required
                min={startsOn}
                value={endsOn}
                disabled={saving}
                onChange={(event) => setEndsOn(event.target.value)}
              />
            </div>
            <Button type="submit" disabled={saving} className="h-10 rounded-xl bg-[#173c5a]">
              {saving ? "Updating lessons…" : "Save dates"}
            </Button>
          </div>
          <p className="text-sm text-slate-500">
            Both dates are included. Weekly lessons fill this date range across attendance,
            homework, and timetables. Date changes adjust upcoming lessons and preserve lesson
            history.
          </p>
        </form>
      ) : (
        <p className="mt-2 text-sm text-slate-600">
          {cohort.startsOn || "Beginning date not set"} → {cohort.endsOn || "Ending date not set"}
        </p>
      )}
    </section>
  );
}

export function CohortWorkspace({
  role,
  cohort,
  teachers,
  students,
  tab,
  onTab,
  onBack,
  onUpdateDetails,
  onUpdateDates,
  onSetStudent,
  onSetTeacher,
  onAddSubject,
  onRemoveSubject,
  onAddAssignment,
  onRemoveAssignment,
  onAddSchedule,
  onRemoveSchedule,
  attendance,
  homework,
  performance,
}: {
  role: "teacher" | "admin";
  cohort: ClassRecord;
  teachers: TeacherRecord[];
  students: StudentRecord[];
  tab: string;
  onTab: (tab: string) => void;
  onBack: () => void;
  onUpdateDetails: (value: CohortDetailsInput) => Promise<void>;
  onUpdateDates: (startsOn: string, endsOn: string) => Promise<void>;
  onSetStudent: (studentId: string, active: boolean) => Promise<void>;
  onSetTeacher: (teacherId: string, active: boolean) => Promise<void>;
  onAddSubject: (subject: CohortSubject) => Promise<void>;
  onRemoveSubject: (subjectId: string) => Promise<void>;
  onAddAssignment: (subjectId: string, assignment: TeachingAssignment) => Promise<void>;
  onRemoveAssignment: (subjectId: string, assignment: TeachingAssignment) => Promise<void>;
  onAddSchedule: (subjectId: string, slot: ScheduleSlot) => Promise<void>;
  onRemoveSchedule: (subjectId: string, slotId: string) => Promise<void>;
  attendance: ReactNode;
  homework: ReactNode;
  performance: ReactNode;
}) {
  const readiness = cohortReadiness(cohort);
  const readyToActivate = readiness.every((item) => item.done);
  const canManage = role === "admin";
  const teacherName = (id: string) =>
    teachers.find((teacher) => teacher.id === id)?.name ?? "Unknown teacher";
  const tabs = [
    "overview",
    "people",
    "subjects",
    "schedule",
    "attendance",
    "homework",
    "performance",
  ];
  return (
    <>
      <button
        type="button"
        onClick={onBack}
        className="mb-4 flex items-center gap-1 text-xs font-semibold text-sky-700"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to {role === "admin" ? "cohorts" : "classes"}
      </button>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
              {cohort.language || "Cohort"}
              {cohort.level ? ` · ${cohort.level}` : ""}
            </p>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${statusClass(cohort.status)}`}
            >
              {cohort.status}
            </span>
          </div>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {cohort.name}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {cohort.term || "Term not set"} · {classScheduleLabel(cohort)}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <CohortDetailsDialog
              initial={cohort}
              onSave={onUpdateDetails}
              trigger={
                <Button variant="outline" className="rounded-full bg-white/60">
                  <Pencil className="mr-1 h-4 w-4" /> Edit details
                </Button>
              }
            />
            {cohort.status !== "archived" && (
              <Button
                disabled={cohort.status === "draft" && !readyToActivate}
                onClick={() =>
                  onUpdateDetails({
                    name: cohort.name,
                    term: cohort.term,
                    language: cohort.language,
                    level: cohort.level,
                    color: cohort.color,
                    status: cohort.status === "active" ? "draft" : "active",
                  })
                }
                className="rounded-full bg-[#173c5a]"
              >
                {cohort.status === "active" ? "Return to draft" : "Activate cohort"}
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {tabs.map((item) => (
          <Button
            type="button"
            key={item}
            variant={tab === item ? "default" : "outline"}
            onClick={() => onTab(item)}
            className={
              tab === item ? "rounded-full bg-[#173c5a] capitalize" : "rounded-full capitalize"
            }
          >
            {item}
          </Button>
        ))}
      </div>
      {tab === "overview" && (
        <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
          <CohortPanel>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold">Cohort setup</p>
                <p className="mt-1 text-xs text-slate-400">Build this cohort in any order</p>
              </div>
              <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
                {readiness.filter((item) => item.done).length}/{readiness.length}
              </span>
            </div>
            <div className="mt-5 space-y-2">
              {readiness.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => onTab(item.tab)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-white/65 p-3 text-left transition hover:bg-white"
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${item.done ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                  >
                    {item.done ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <CircleDashed className="h-4 w-4" />
                    )}
                  </span>
                  <span className="flex-1 text-sm font-medium text-slate-700">{item.label}</span>
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                </button>
              ))}
            </div>
            {canManage && cohort.status === "draft" && (
              <p className="mt-4 text-xs leading-5 text-slate-400">
                Complete all five setup areas to activate the cohort and make it visible to
                students.
              </p>
            )}
          </CohortPanel>
          <div className="grid gap-5 sm:grid-cols-3 xl:grid-cols-1">
            <CohortPanel>
              <Users className="h-5 w-5 text-sky-600" />
              <p className="mt-4 text-3xl font-light text-slate-900">{cohort.studentIds.length}</p>
              <p className="text-xs text-slate-400">Students</p>
            </CohortPanel>
            <CohortPanel>
              <GraduationCap className="h-5 w-5 text-violet-600" />
              <p className="mt-4 text-3xl font-light text-slate-900">{cohort.teacherIds.length}</p>
              <p className="text-xs text-slate-400">Teachers</p>
            </CohortPanel>
            <CohortPanel>
              <BookOpen className="h-5 w-5 text-orange-600" />
              <p className="mt-4 text-3xl font-light text-slate-900">{cohort.subjects.length}</p>
              <p className="text-xs text-slate-400">Subjects</p>
            </CohortPanel>
          </div>
        </div>
      )}
      {tab === "people" && (
        <div className="grid gap-5 xl:grid-cols-2">
          <PeopleList
            kind="students"
            people={students}
            memberIds={cohort.studentIds}
            canManage={canManage}
            onToggle={onSetStudent}
          />
          <PeopleList
            kind="teachers"
            people={teachers}
            memberIds={cohort.teacherIds}
            canManage={canManage}
            onToggle={onSetTeacher}
          />
        </div>
      )}
      {tab === "subjects" && (
        <CohortPanel>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Subjects & teaching assignments</p>
              <p className="mt-1 text-xs text-slate-400">
                One teacher can hold different roles and specialties in each subject
              </p>
            </div>
            {canManage && <SubjectDialog onSave={onAddSubject} />}
          </div>
          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {cohort.subjects.map((subject) => (
              <article key={subject.id} className="rounded-2xl border border-white bg-white/60 p-5">
                <div className="flex items-start gap-3">
                  <span
                    className="mt-1 h-10 w-2 rounded-full"
                    style={{ backgroundColor: subject.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-serif text-xl text-slate-900">{subject.name}</h2>
                    <p className="mt-1 text-xs text-slate-400">
                      {
                        subject.assignments.filter((assignment) => assignment.status === "active")
                          .length
                      }{" "}
                      teachers · {subject.scheduleSlots.length} weekly lessons
                    </p>
                  </div>
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onRemoveSubject(subject.id)}
                      className="rounded-xl text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <div className="mt-4 space-y-2">
                  {subject.assignments
                    .filter((assignment) => assignment.status === "active")
                    .map((assignment) => (
                      <div
                        key={assignment.id}
                        className="flex items-center gap-3 rounded-xl bg-white/75 p-3"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-[10px] font-semibold text-violet-700">
                          {teacherName(assignment.teacherId)
                            .split(" ")
                            .map((word) => word[0])
                            .join("")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {teacherName(assignment.teacherId)}
                          </span>
                          <span className="block truncate text-[11px] text-slate-400">
                            {assignment.role} · {assignment.focus || "General instruction"}
                          </span>
                        </span>
                        {canManage && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onRemoveAssignment(subject.id, assignment)}
                            className="rounded-xl text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    ))}
                  {!subject.assignments.some((assignment) => assignment.status === "active") && (
                    <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-700">
                      No teacher assigned yet
                    </p>
                  )}
                </div>
                {canManage && (
                  <div className="mt-4">
                    <TeachingAssignmentDialog
                      subject={subject}
                      teachers={teachers}
                      allowedTeacherIds={cohort.teacherIds}
                      onSave={(assignment) => onAddAssignment(subject.id, assignment)}
                    />
                  </div>
                )}
              </article>
            ))}
            {!cohort.subjects.length && (
              <div className="col-span-full py-14 text-center">
                <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-3 text-sm font-medium text-slate-700">
                  Start with the first subject
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  A subject holds its own teachers, specialties, and weekly lessons.
                </p>
              </div>
            )}
          </div>
        </CohortPanel>
      )}
      {tab === "schedule" && (
        <CohortPanel>
          <CohortDates
            key={`${cohort.id}-${cohort.startsOn}-${cohort.endsOn}`}
            cohort={cohort}
            canManage={canManage}
            onSave={onUpdateDates}
          />
          <div>
            <p className="text-sm font-semibold">Weekly teaching plan</p>
            <p className="mt-1 text-xs text-slate-400">
              Monday is the first day of the week. Lessons are grouped by subject.
            </p>
          </div>
          <div className="mt-5 space-y-4">
            {cohort.subjects.map((subject) => (
              <article key={subject.id} className="rounded-2xl bg-white/60 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="h-8 w-2 rounded-full"
                      style={{ backgroundColor: subject.color }}
                    />
                    <div>
                      <p className="text-sm font-semibold">{subject.name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {subject.scheduleSlots.length} weekly lessons
                      </p>
                    </div>
                  </div>
                  {canManage && (
                    <ScheduleDialog
                      subject={subject}
                      onSave={(slot) => onAddSchedule(subject.id, slot)}
                    />
                  )}
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {[...subject.scheduleSlots]
                    .sort(
                      (a, b) =>
                        WEEKDAY_ORDER.indexOf(a.dayOfWeek as (typeof WEEKDAY_ORDER)[number]) -
                          WEEKDAY_ORDER.indexOf(b.dayOfWeek as (typeof WEEKDAY_ORDER)[number]) ||
                        a.startTime.localeCompare(b.startTime),
                    )
                    .map((slot) => {
                      const assignment = subject.assignments.find(
                        (item) => item.id === slot.teachingAssignmentId,
                      );
                      return (
                        <div
                          key={slot.id}
                          className="flex items-center gap-3 rounded-xl bg-white/80 p-3"
                        >
                          <CalendarDays className="h-4 w-4 text-sky-600" />
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium">
                              {WEEKDAYS[slot.dayOfWeek]} · {slot.startTime}
                            </span>
                            <span className="block truncate text-[11px] text-slate-400">
                              {slot.durationMinutes} min ·{" "}
                              {assignment ? teacherName(assignment.teacherId) : "Teacher not set"}
                            </span>
                          </span>
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onRemoveSchedule(subject.id, slot.id)}
                              className="h-8 w-8 rounded-lg text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  {!subject.scheduleSlots.length && (
                    <p className="col-span-full rounded-xl bg-slate-50 p-3 text-xs text-slate-400">
                      No weekly lessons scheduled.
                    </p>
                  )}
                </div>
              </article>
            ))}
            {!cohort.subjects.length && (
              <p className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">
                Add a subject before scheduling lessons.
              </p>
            )}
          </div>
        </CohortPanel>
      )}
      {tab === "attendance" && attendance}
      {tab === "homework" && homework}
      {tab === "performance" && performance}
    </>
  );
}
