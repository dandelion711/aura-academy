import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  WalletCards,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import {
  demoClasses,
  demoAttendanceRecords,
  demoMonthlyClasswork,
  demoStudents,
  demoTeachers,
  classScheduleLabel,
  classScheduleSlots,
  classTeachingAssignments,
  type AttendanceStatus,
  type ClassRecord,
  type CohortSubject,
  type LessonAttendanceRecord,
  type MonthlyClassworkRecord,
  type ScheduleSlot,
  type StudentRecord,
  type TeacherRecord,
  type TeachingAssignment,
} from "@/lib/portal-data";
import {
  archiveClassSubject,
  createClassSubject,
  createClassRecord,
  createManagedAccount,
  createSubjectScheduleSlot,
  createTeachingAssignment,
  deleteManagedAccount,
  loadStaffData,
  publishAnnouncement as publishAnnouncementRecord,
  removeSubjectScheduleSlot,
  saveAttendance,
  saveMonthlyClasswork,
  saveHomeworkStatuses,
  saveStudentBilling,
  saveTeacherPaymentProfile,
  setClassStudentMembership,
  setClassTeacherMembership,
  updateClassRecord,
  updateManagedAccount,
  updateTeachingAssignment,
  type CohortDetailsInput,
} from "@/lib/portal-api";
import {
  createHomeworkRecords,
  createLessonEarnings,
  createStudentBilling,
  createTeacherPaymentTerms,
  formatPriceTotals,
  loadAnnouncements,
  type Announcement,
  type HomeworkStatus,
  type StudentBilling,
  type TeacherPaymentTerms,
} from "@/lib/portal-workflows";
import { PortalShell, type PortalNavItem } from "./PortalShell";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { AnnouncementsWorkspace } from "./AnnouncementsWorkspace";
import { HomeworkTracker } from "./HomeworkTracker";
import { PaymentsWorkspace } from "./PaymentsWorkspace";
import { ExpandableDataSection, PaginatedDataSection } from "./ExpandableDataSection";
import { CohortsView, CohortWorkspace } from "./CohortWorkspace";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const baseNav: PortalNavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "classes", label: "Classes", icon: GraduationCap },
  { id: "attendance", label: "Attendance", icon: CheckCircle2 },
  { id: "assignments", label: "Homework", icon: BookOpenCheck },
  { id: "performance", label: "Performance", icon: BarChart3 },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "payments", label: "Payments", icon: WalletCards },
];

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

function classesByNextLesson(classes: ClassRecord[], now = new Date()) {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const nextOffset = (classRecord: ClassRecord) => {
    const slots = classScheduleSlots(classRecord);
    if (!slots.length) return Number.MAX_SAFE_INTEGER;
    return Math.min(
      ...slots.map((slot) => {
        const [hour, minute] = slot.startTime.split(":").map(Number);
        let dayOffset = (slot.dayOfWeek - now.getDay() + 7) % 7;
        if (dayOffset === 0 && hour * 60 + minute < currentMinutes) dayOffset = 7;
        return dayOffset * 1440 + hour * 60 + minute;
      }),
    );
  };
  return [...classes].sort((a, b) => nextOffset(a) - nextOffset(b));
}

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
  onClick,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Users;
  tone: string;
  onClick?: () => void;
}) {
  const content = (
    <Panel
      className={onClick ? "h-full transition hover:-translate-y-0.5 hover:shadow-lg" : "h-full"}
    >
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
  return onClick ? (
    <button type="button" onClick={onClick} className="text-left">
      {content}
    </button>
  ) : (
    content
  );
}

function Overview({
  role,
  students,
  classes,
  teachers,
  pendingPayment,
  attendanceRecords,
  classworkRecords,
  announcements,
  navigate,
  openClass,
}: {
  role: "teacher" | "admin";
  students: StudentRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  pendingPayment: string;
  attendanceRecords: LessonAttendanceRecord[];
  classworkRecords: MonthlyClassworkRecord[];
  announcements: Announcement[];
  navigate: (id: string) => void;
  openClass: (item: ClassRecord, tab?: string) => void;
}) {
  const { user } = useAuth();
  const [openAttention, setOpenAttention] = useState("");
  const [attentionVisible, setAttentionVisible] = useState<Record<string, number>>({});
  const [visibleClassCount, setVisibleClassCount] = useState(4);
  const today = new Date();
  const todaysClasses = classes
    .flatMap((classRecord) =>
      classScheduleSlots(classRecord)
        .filter((slot) => slot.dayOfWeek === today.getDay())
        .map((slot) => ({ classRecord, slot })),
    )
    .sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const relevantClasses = classesByNextLesson(classes, today);
  const recentAnnouncements = [...announcements]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3);
  const attendanceAttention = classes.flatMap((classRecord) => {
    const classRecords = attendanceRecords.filter(
      (record) => record.classId === classRecord.id && !record.status,
    );
    return classRecords.length
      ? [{ classRecord, count: classRecords.length, meta: `${classRecords.length} unmarked` }]
      : [];
  });
  const performanceAttention = classes.flatMap((classRecord) => {
    const classStudents = students.filter(
      (student) => student.cohortIds.includes(classRecord.id) && student.status === "active",
    );
    const missing = classRecord.subjects.flatMap((subject) =>
      classStudents.filter(
        (student) =>
          !classworkRecords.some(
            (record) =>
              record.classId === classRecord.id &&
              record.subjectId === subject.id &&
              record.studentId === student.id &&
              record.month === currentMonth,
          ),
      ),
    ).length;
    return missing ? [{ classRecord, count: missing, meta: `${missing} missing` }] : [];
  });
  const attentionItems = [
    {
      id: "attendance",
      label: "Attendance",
      count: attendanceAttention.reduce((sum, item) => sum + item.count, 0),
      tone: "bg-amber-400",
      rows: attendanceAttention,
      tab: "attendance",
    },
    {
      id: "performance",
      label: "Performance",
      count: performanceAttention.reduce((sum, item) => sum + item.count, 0),
      tone: "bg-violet-400",
      rows: performanceAttention,
      tab: "performance",
    },
  ].filter((item) => item.count > 0);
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
      <Panel className="mb-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">Your classes</p>
            <p className="mt-1 text-xs text-slate-400">Nearest scheduled lessons first</p>
          </div>
          <Button
            variant="outline"
            onClick={() => navigate("classes")}
            className="rounded-full border-white/80 bg-white/60"
          >
            {role === "admin" ? (
              <>
                <Plus className="mr-1 h-4 w-4" /> Manage classes
              </>
            ) : (
              <>
                <CalendarDays className="mr-1 h-4 w-4" /> Full schedule
              </>
            )}
          </Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {relevantClasses.slice(0, visibleClassCount).map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => openClass(item)}
              className="group flex items-center gap-4 rounded-2xl bg-white/65 p-4 text-left transition hover:bg-white"
            >
              <span className="h-12 w-2 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-800">
                  {item.name}
                </span>
                <span className="mt-1 block truncate text-xs text-slate-400">
                  {classScheduleLabel(item)}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-sky-600" />
            </button>
          ))}
        </div>
        {visibleClassCount < relevantClasses.length && (
          <div className="mt-4 border-t border-slate-100 pt-4 text-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => setVisibleClassCount((count) => Math.min(count + 4, classes.length))}
              className="rounded-full bg-white/70"
            >
              Load more · {relevantClasses.length - visibleClassCount} remaining
            </Button>
          </div>
        )}
      </Panel>
      <div className="grid gap-5 xl:grid-cols-[1.12fr_.88fr]">
        <Panel className="!bg-[#173c5a] text-white">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-sky-200">Today’s teaching plan</p>
              <h2 className="mt-3 font-serif text-3xl font-light">
                {todaysClasses.length} {todaysClasses.length === 1 ? "class" : "classes"} today
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                {today.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })}
              </p>
            </div>
            <CalendarDays className="h-6 w-6 text-sky-200" />
          </div>
          <div className="mt-7 space-y-2">
            {todaysClasses.length ? (
              todaysClasses.map(({ classRecord, slot }) => (
                <button
                  type="button"
                  key={`${classRecord.id}-${slot.id}`}
                  onClick={() => openClass(classRecord)}
                  className="group flex w-full items-center gap-4 rounded-2xl bg-white/10 p-3 text-left transition hover:bg-white/15"
                >
                  <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-xl bg-white/10 text-xs font-semibold text-white">
                    {slot.startTime}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white">
                      {classRecord.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-sky-200">
                      {classRecord.studentIds.length} students · {slot.durationMinutes} min
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-sky-200 transition group-hover:translate-x-0.5" />
                </button>
              ))
            ) : (
              <div className="rounded-2xl bg-white/10 p-4 text-sm text-slate-300">
                No classes are scheduled today. Use the time for planning or grading.
              </div>
            )}
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel>
            <div className="flex items-center justify-between">
              <p className="font-sans text-sm font-semibold leading-5 text-slate-800">
                Needs attention
              </p>
              {attentionItems.length > 0 && (
                <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-semibold text-red-700">
                  {attentionItems.length}
                </span>
              )}
            </div>
            {attentionItems.length ? (
              <Accordion
                type="single"
                collapsible
                value={openAttention}
                onValueChange={setOpenAttention}
                className="mt-3"
              >
                {attentionItems.map((item) => (
                  <AccordionItem
                    key={item.id}
                    value={item.id}
                    className="border-slate-100 last:border-0"
                  >
                    <AccordionTrigger className="gap-3 py-3 font-sans text-sm font-medium leading-5 text-slate-700 hover:no-underline">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${item.tone}`} />
                        <span>{item.label}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          {item.count}
                        </span>
                      </span>
                    </AccordionTrigger>
                    <AccordionContent>
                      {openAttention === item.id && (
                        <div className="space-y-2 rounded-2xl border border-white bg-white/55 p-2">
                          {item.rows.slice(0, attentionVisible[item.id] ?? 3).map((row) => (
                            <button
                              type="button"
                              key={`${item.id}-${row.classRecord.id}`}
                              onClick={() => openClass(row.classRecord, item.tab)}
                              className="flex w-full items-center gap-3 rounded-xl bg-white/75 px-3 py-2.5 text-left transition hover:bg-white"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-medium text-slate-700">
                                  {row.classRecord.name}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-slate-400">
                                  {row.meta}
                                </span>
                              </span>
                              <span className="text-[10px] font-semibold text-sky-700">Open →</span>
                            </button>
                          ))}
                          {(attentionVisible[item.id] ?? 3) < item.rows.length && (
                            <button
                              type="button"
                              onClick={() =>
                                setAttentionVisible((current) => ({
                                  ...current,
                                  [item.id]: Math.min(
                                    (current[item.id] ?? 3) + 3,
                                    item.rows.length,
                                  ),
                                }))
                              }
                              className="w-full rounded-xl px-3 py-2 text-center text-[10px] font-semibold text-sky-700 transition hover:bg-white/60"
                            >
                              Load more · {item.rows.length - (attentionVisible[item.id] ?? 3)}
                            </button>
                          )}
                        </div>
                      )}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            ) : (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-emerald-50/80 p-4 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
                <span className="font-sans text-sm font-medium">Everything is done</span>
              </div>
            )}
          </Panel>
          <Panel>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
                  <Megaphone className="h-4 w-4" />
                </span>
                <p className="text-sm font-semibold text-slate-800">Announcements</p>
              </div>
              <button
                type="button"
                onClick={() => navigate("announcements")}
                className="text-[11px] font-semibold text-sky-700"
              >
                View all →
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {recentAnnouncements.length ? (
                recentAnnouncements.map((announcement) => (
                  <button
                    type="button"
                    key={announcement.id}
                    onClick={() => navigate("announcements")}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white/60 px-3 py-3 text-left transition hover:bg-white"
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${announcement.audience === "students" ? "bg-orange-400" : "bg-sky-500"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-700">
                        {announcement.title}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-400">
                        {announcement.audience === "students" ? "Students" : "Staff"} ·{" "}
                        {new Date(announcement.createdAt).toLocaleDateString("en", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </span>
                  </button>
                ))
              ) : (
                <p className="rounded-2xl bg-white/60 p-4 text-xs text-slate-400">
                  No announcements yet.
                </p>
              )}
            </div>
          </Panel>
          <button
            type="button"
            onClick={() => navigate("payments")}
            className="block w-full text-left"
          >
            <Panel className="portal-card-hover">
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <WalletCards className="h-5 w-5" />
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </div>
              <p className="mt-5 text-sm font-semibold">
                {role === "admin" ? "Payments & billing" : "Your lesson earnings"}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {role === "admin"
                  ? "Teacher payroll and student billing controls"
                  : `${pendingPayment || "—"} awaiting payout · paid Sep 30`}
              </p>
            </Panel>
          </button>
        </div>
      </div>
    </>
  );
}

function AccountDialog({
  role,
  initial,
  onSave,
}: {
  role: "student" | "teacher";
  initial?: StudentRecord | TeacherRecord;
  onSave: (value: { name: string; email: string; password: string }) => Promise<void>;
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
        password: String(form.get("password") ?? ""),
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
              : `Create a secure login to share directly with the new ${role}. Cohort membership is managed inside each cohort.`}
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
          <div className="space-y-2">
            <Label>{initial ? "New password (optional)" : "Temporary password"}</Label>
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              required={!initial}
              minLength={8}
              placeholder={
                initial ? "Leave blank to keep current password" : "At least 8 characters"
              }
              className={fieldClass}
            />
            <p className="text-[11px] text-slate-400">
              {initial
                ? "Only enter a password when you want to replace the current one."
                : `The ${role} should change this after signing in.`}
            </p>
          </div>
          <Button disabled={saving} className="mt-2 h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Saving…" : initial ? "Save changes" : "Create account"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AccountStatusButton({
  active,
  name,
  onToggle,
}: {
  active: boolean;
  name: string;
  onToggle: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const action = active ? "Deactivate" : "Activate";

  const toggle = async () => {
    setSaving(true);
    try {
      await onToggle();
      toast.success(`${name} ${active ? "deactivated" : "activated"}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : `Could not ${action.toLowerCase()} account`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={saving}
      onClick={toggle}
      aria-label={`${action} ${name}`}
      className={`rounded-xl ${active ? "text-slate-500 hover:bg-red-50 hover:text-red-700" : "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"}`}
    >
      {active ? <PowerOff className="mr-1.5 h-4 w-4" /> : <Power className="mr-1.5 h-4 w-4" />}
      {saving ? "Saving…" : action}
    </Button>
  );
}

function DeleteAccountButton({
  accountRole,
  name,
  onDelete,
}: {
  accountRole: "student" | "teacher";
  name: string;
  onDelete: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDeleting(true);
    try {
      await onDelete();
      setOpen(false);
      toast.success(`${accountRole === "student" ? "Student" : "Teacher"} deleted`, {
        description: `${name}'s login and account-owned records were permanently removed.`,
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete account");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Delete ${name}`}
          className="rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-700"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-[24px] sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-2xl font-normal">
            Permanently delete {name}?
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            {accountRole === "student"
              ? "This removes the student's login, cohort memberships, billing, attendance, homework, and performance records."
              : "This removes the teacher's login, cohort memberships, and payment records. Shared lessons and announcements remain without an active author."}{" "}
            This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Keep account</AlertDialogCancel>
          <AlertDialogAction
            disabled={deleting}
            onClick={remove}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            {deleting ? "Deleting…" : "Delete permanently"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function StudentsView({
  role,
  students,
  classes,
  onCreate,
  onEdit,
  onDelete,
}: {
  role: "teacher" | "admin";
  students: StudentRecord[];
  classes: ClassRecord[];
  onCreate: (value: { name: string; email: string; password: string }) => Promise<void>;
  onEdit: (
    item: StudentRecord,
    value: {
      name: string;
      email?: string;
      password?: string;
      status?: StudentRecord["status"];
    },
  ) => Promise<void>;
  onDelete: (item: StudentRecord) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const filtered = students.filter((item) => {
    const cohortNames = item.cohortIds
      .map((id) => classes.find((classRecord) => classRecord.id === id)?.name ?? "")
      .join(" ");
    return `${item.name} ${item.email} ${cohortNames}`.toLowerCase().includes(query.toLowerCase());
  });
  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Students"
        body={
          role === "admin"
            ? "Create login accounts and edit student information. Cohort membership is managed inside each cohort."
            : "Update learning profiles for students in your assigned classes. Login and enrollment are managed by administrators."
        }
        action={role === "admin" ? <AccountDialog role="student" onSave={onCreate} /> : undefined}
      />
      <PaginatedDataSection
        title="Student records"
        description="Credentials, enrollment, billing coverage, and status"
        total={filtered.length}
        initialCount={5}
        emptyLabel="No students match this search"
        controls={
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search every student"
              className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </div>
        }
        renderContent={(visibleCount) => (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="pb-3">Student</th>
                    <th className="pb-3">Cohorts</th>
                    <th className="pb-3">Paid through</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, visibleCount).map((student) => (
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
                        {student.cohortIds.length
                          ? student.cohortIds
                              .map((id) => classes.find((item) => item.id === id)?.name)
                              .filter(Boolean)
                              .join(", ")
                          : "Unassigned"}
                      </td>
                      <td className="py-4 text-sm text-slate-600">{student.paidThrough}</td>
                      <td className="py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${student.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                        >
                          {student.status === "active" ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {role === "admin" && (
                            <AccountStatusButton
                              active={student.status === "active"}
                              name={student.name}
                              onToggle={() =>
                                onEdit(student, {
                                  name: student.name,
                                  email: student.email,
                                  status: student.status === "active" ? "paused" : "active",
                                })
                              }
                            />
                          )}
                          <AccountDialog
                            role="student"
                            initial={student}
                            onSave={(value) => onEdit(student, value)}
                          />
                          {role === "admin" && (
                            <DeleteAccountButton
                              accountRole="student"
                              name={student.name}
                              onDelete={() => onDelete(student)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      />
    </>
  );
}

function TeachersView({
  teachers,
  classes,
  onCreate,
  onEdit,
  onDelete,
}: {
  teachers: TeacherRecord[];
  classes: ClassRecord[];
  onCreate: (value: { name: string; email: string; password: string }) => Promise<void>;
  onEdit: (
    item: TeacherRecord,
    value: {
      name: string;
      email: string;
      password?: string;
      status?: TeacherRecord["status"];
    },
  ) => Promise<void>;
  onDelete: (item: TeacherRecord) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const assignmentsForTeacher = (teacherId: string) =>
    classes.flatMap((classRecord) =>
      classRecord.subjects.flatMap((subject) =>
        subject.assignments
          .filter(
            (assignment) => assignment.teacherId === teacherId && assignment.status === "active",
          )
          .map((assignment) => ({ classRecord, subject, assignment })),
      ),
    );
  const filtered = teachers.filter((teacher) => {
    const assignmentSearch = assignmentsForTeacher(teacher.id)
      .map(
        ({ classRecord, subject, assignment }) =>
          `${classRecord.name} ${subject.name} ${assignment.focus}`,
      )
      .join(" ");
    return `${teacher.name} ${teacher.email} ${teacher.status} ${assignmentSearch}`
      .toLowerCase()
      .includes(query.toLowerCase());
  });
  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="Teachers"
        body="Create teacher logins and manage accounts. Cohort and subject assignments are managed inside each cohort."
        action={<AccountDialog role="teacher" onSave={onCreate} />}
      />
      <PaginatedDataSection
        title="Teacher records"
        description="Accounts, expertise, and active class assignments"
        total={filtered.length}
        initialCount={5}
        emptyLabel="No teachers match this search"
        controls={
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search every teacher"
              className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </div>
        }
        renderContent={(visibleCount) => (
          <div className="grid gap-5 py-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.slice(0, visibleCount).map((teacher) => (
              <div key={teacher.id} className="rounded-2xl border border-white bg-white/55 p-5">
                <div className="flex items-start justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 font-serif text-lg text-violet-700">
                    {teacher.name
                      .split(" ")
                      .map((word) => word[0])
                      .join("")}
                  </span>
                  <div className="flex items-center gap-1">
                    <AccountStatusButton
                      active={teacher.status === "active"}
                      name={teacher.name}
                      onToggle={() =>
                        onEdit(teacher, {
                          name: teacher.name,
                          email: teacher.email,
                          status: teacher.status === "active" ? "paused" : "active",
                        })
                      }
                    />
                    <AccountDialog
                      role="teacher"
                      initial={teacher}
                      onSave={(value) => onEdit(teacher, value)}
                    />
                    <DeleteAccountButton
                      accountRole="teacher"
                      name={teacher.name}
                      onDelete={() => onDelete(teacher)}
                    />
                  </div>
                </div>
                <h2 className="mt-5 font-serif text-xl text-slate-900">{teacher.name}</h2>
                <p className="mt-1 text-xs text-slate-400">{teacher.email}</p>
                <div className="mt-4 min-h-20 space-y-2">
                  {assignmentsForTeacher(teacher.id).length ? (
                    assignmentsForTeacher(teacher.id)
                      .slice(0, 3)
                      .map(({ classRecord, subject, assignment }) => (
                        <div key={assignment.id} className="rounded-xl bg-white/65 px-3 py-2">
                          <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            {classRecord.name}
                          </p>
                          <p className="mt-1 text-sm text-slate-700">{subject.name}</p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">
                            {assignment.role} · {assignment.focus || "General instruction"}
                          </p>
                        </div>
                      ))
                  ) : (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-400">
                      No subject assignments yet
                    </p>
                  )}
                </div>
                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                  <span className="text-xs text-slate-500">
                    {teacher.cohortIds.length} cohorts · {assignmentsForTeacher(teacher.id).length}{" "}
                    subjects
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${teacher.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                  >
                    {teacher.status === "active"
                      ? "Active"
                      : teacher.status === "invited"
                        ? "Invited"
                        : "Inactive"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function lessonDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function StatusButtons({
  status,
  onChange,
}: {
  status: AttendanceStatus | null;
  onChange: (status: AttendanceStatus) => void;
}) {
  const options: AttendanceStatus[] = ["present", "late", "absent", "excused"];
  return (
    <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
      {options.map((option) => (
        <button
          type="button"
          key={option}
          onClick={() => onChange(option)}
          className={`rounded-lg px-2 py-2 text-[10px] font-semibold capitalize transition-colors ${status === option ? (option === "present" ? "bg-emerald-500 text-white" : option === "late" ? "bg-amber-400 text-white" : option === "absent" ? "bg-red-500 text-white" : "bg-sky-500 text-white") : "text-slate-500"}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function LessonRegister({
  records,
  onSave,
}: {
  records: LessonAttendanceRecord[];
  onSave: (lessonId: string, statuses: Record<string, AttendanceStatus>) => Promise<void>;
}) {
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    () =>
      Object.fromEntries(
        records.filter((item) => item.status).map((item) => [item.studentId, item.status]),
      ) as Record<string, AttendanceStatus>,
  );
  const [saving, setSaving] = useState(false);
  const complete = records.every((item) => statuses[item.studentId]);
  const submit = async () => {
    if (!complete) return toast.error("Choose a status for every student");
    setSaving(true);
    try {
      await onSave(records[0].lessonId, statuses);
      toast.success("Attendance saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save attendance");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Panel>
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <p className="text-sm font-semibold">{records[0].lessonTitle}</p>
          <p className="mt-1 text-xs text-slate-400">
            {lessonDate(records[0].startsAt)} · {records[0].level} · {records.length} students
          </p>
        </div>
        <Button disabled={saving} onClick={submit} className="rounded-full bg-[#173c5a]">
          <Save className="mr-1 h-4 w-4" /> {saving ? "Saving…" : "Save register"}
        </Button>
      </div>
      {records.map((record) => (
        <div
          key={record.studentId}
          className="flex flex-col gap-3 border-b border-slate-100 py-4 last:border-0 last:pb-0 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold">
              {record.studentName
                .split(" ")
                .map((word) => word[0])
                .join("")}
            </span>
            <div>
              <p className="text-sm font-medium">{record.studentName}</p>
              <p className="text-xs text-slate-400">
                {record.level} · {lessonDate(record.startsAt)}
              </p>
            </div>
          </div>
          <StatusButtons
            status={statuses[record.studentId] ?? null}
            onChange={(status) =>
              setStatuses((value) => ({ ...value, [record.studentId]: status }))
            }
          />
        </div>
      ))}
    </Panel>
  );
}

function AttendanceManager({
  records,
  onSave,
  embedded = false,
}: {
  records: LessonAttendanceRecord[];
  onSave: (lessonId: string, statuses: Record<string, AttendanceStatus>) => Promise<void>;
  embedded?: boolean;
}) {
  const lessonGroups = useMemo(() => {
    const groups = new Map<string, LessonAttendanceRecord[]>();
    records.forEach((record) =>
      groups.set(record.lessonId, [...(groups.get(record.lessonId) ?? []), record]),
    );
    return [...groups.values()].sort(
      (a, b) => new Date(b[0].startsAt).getTime() - new Date(a[0].startsAt).getTime(),
    );
  }, [records]);
  const [selectedLesson, setSelectedLesson] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const selected = lessonGroups.find((group) => group[0].lessonId === selectedLesson);
  const selectedDayGroups = selectedDate
    ? lessonGroups.filter((group) => group[0].startsAt.slice(0, 10) === selectedDate)
    : [];
  return (
    <>
      {!embedded && (
        <PageHeader
          eyebrow="Lesson history"
          title="Attendance"
          body="Select any lesson day to review its register and update every student."
        />
      )}
      {lessonGroups.length ? (
        <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
          <Panel className="h-fit">
            <div className="mb-5">
              <p className="text-sm font-semibold">Register calendar</p>
              <p className="mt-1 text-xs text-slate-400">
                Select a lesson day to open its register. Amber dates still need marking.
              </p>
            </div>
            <AttendanceCalendar
              mode="teacher"
              selectedDate={selectedDate}
              entries={lessonGroups.map((group) => ({
                date: group[0].startsAt,
                status: group.some((item) => !item.status) ? "incomplete" : "complete",
                label: `${group[0].className} · ${group[0].lessonTitle}`,
              }))}
              onDateSelect={(date) => {
                const dayGroups = lessonGroups.filter(
                  (group) => group[0].startsAt.slice(0, 10) === date,
                );
                setSelectedDate(date);
                setSelectedLesson(dayGroups[0]?.[0].lessonId ?? "");
              }}
            />
          </Panel>
          {selected ? (
            <div className="space-y-3">
              {selectedDayGroups.length > 1 && (
                <Panel className="!p-3">
                  <div className="flex flex-wrap gap-2">
                    {selectedDayGroups.map((group) => (
                      <button
                        type="button"
                        key={group[0].lessonId}
                        onClick={() => setSelectedLesson(group[0].lessonId)}
                        className={`rounded-full px-3 py-2 text-[10px] font-semibold transition ${selectedLesson === group[0].lessonId ? "bg-[#173c5a] text-white" : "bg-slate-100 text-slate-500"}`}
                      >
                        {group[0].className} ·{" "}
                        {new Date(group[0].startsAt).toLocaleTimeString("en", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </button>
                    ))}
                  </div>
                </Panel>
              )}
              <LessonRegister key={selected[0].lessonId} records={selected} onSave={onSave} />
            </div>
          ) : (
            <Panel className="flex min-h-64 items-center justify-center text-center">
              <div>
                <p className="text-sm font-semibold">Choose a lesson</p>
                <p className="mt-2 text-xs text-slate-400">
                  Select a date on the calendar to update attendance.
                </p>
              </div>
            </Panel>
          )}
        </div>
      ) : (
        <Panel>
          <p className="text-sm font-semibold">No completed lessons yet</p>
          <p className="mt-2 text-sm text-slate-500">
            Registers will appear automatically when a scheduled lesson has finished.
          </p>
        </Panel>
      )}
    </>
  );
}

function PerformanceEditor({
  classRecord,
  students,
  records,
  onSave,
}: {
  classRecord: ClassRecord;
  students: StudentRecord[];
  records: MonthlyClassworkRecord[];
  onSave: (subjectId: string, studentId: string, month: string, score: number) => Promise<void>;
}) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [selectedSubjectId, setSelectedSubjectId] = useState(classRecord.subjects[0]?.id ?? "");
  const [editing, setEditing] = useState<string | null>(null);
  const selectedSubject =
    classRecord.subjects.find((subject) => subject.id === selectedSubjectId) ??
    classRecord.subjects[0];
  const scoreFor = (studentId: string) =>
    records.find(
      (record) =>
        record.classId === classRecord.id &&
        record.subjectId === selectedSubject?.id &&
        record.studentId === studentId &&
        record.month === month,
    )?.score;
  const save = async (studentId: string, score: number) => {
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return toast.error("Classwork must be between 0 and 100");
    }
    if (!selectedSubject) return toast.error("Add a subject before recording performance");
    try {
      await onSave(selectedSubject.id, studentId, month, score);
      setEditing(null);
      toast.success("Monthly classwork saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save classwork");
    }
  };
  return (
    <Panel>
      <div className="mb-5 flex flex-col justify-between gap-3 border-b border-slate-100 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold">Monthly classwork</p>
          <p className="mt-1 text-xs text-slate-400">
            Required once per subject, per month, for every student in {classRecord.name}.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="space-y-1">
            <Label className="text-[11px] text-slate-500">Subject</Label>
            <Select value={selectedSubject?.id ?? ""} onValueChange={setSelectedSubjectId}>
              <SelectTrigger className={`${fieldClass} w-52`}>
                <SelectValue placeholder="Choose subject" />
              </SelectTrigger>
              <SelectContent>
                {classRecord.subjects.map((subject) => (
                  <SelectItem key={subject.id} value={subject.id}>
                    {subject.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="classwork-month" className="text-[11px] text-slate-500">
              Month
            </Label>
            <Input
              id="classwork-month"
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className={`${fieldClass} w-44`}
            />
          </div>
        </div>
      </div>
      <ExpandableDataSection
        title="Student scores"
        description={`${selectedSubject?.name ?? "No subject"} · ${month}`}
        total={students.length}
        initialCount={5}
        className="!bg-white/30 !shadow-none"
        renderContent={(visibleCount) => (
          <div>
            {students.slice(0, visibleCount).map((student) => (
              <div
                key={student.id}
                className="flex flex-col gap-3 border-b border-slate-100 py-4 last:border-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="flex-1">
                  <p className="text-sm font-medium">{student.name}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {scoreFor(student.id) === undefined
                      ? "Not completed"
                      : `${scoreFor(student.id)}% saved`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {editing === student.id && (
                    <Input
                      autoFocus
                      aria-label={`${student.name} classwork score`}
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={scoreFor(student.id) ?? ""}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          save(student.id, Number(event.currentTarget.value));
                        }
                      }}
                      className={`${fieldClass} w-24`}
                    />
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => save(student.id, 100)}
                    className="rounded-full"
                  >
                    100%
                  </Button>
                  <Button
                    type="button"
                    variant={editing === student.id ? "default" : "outline"}
                    onClick={(event) => {
                      if (editing === student.id) {
                        const input = event.currentTarget.parentElement?.querySelector("input");
                        if (input) save(student.id, Number(input.value));
                      } else {
                        setEditing(student.id);
                      }
                    }}
                    className={
                      editing === student.id ? "rounded-full bg-[#173c5a]" : "rounded-full"
                    }
                  >
                    {editing === student.id ? "Save" : "Other"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      />
    </Panel>
  );
}

function PerformanceWorkspace({
  classes,
  students,
  records,
  onSave,
}: {
  classes: ClassRecord[];
  students: StudentRecord[];
  records: MonthlyClassworkRecord[];
  onSave: (
    classId: string,
    subjectId: string,
    studentId: string,
    month: string,
    score: number,
  ) => Promise<void>;
}) {
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? "");
  const selectedClass =
    classes.find((classRecord) => classRecord.id === selectedClassId) ?? classes[0];
  const classStudents = selectedClass
    ? students.filter((student) => student.cohortIds.includes(selectedClass.id))
    : [];

  if (!selectedClass) {
    return (
      <Panel>
        <p className="text-sm font-semibold">No classes available</p>
        <p className="mt-2 text-sm text-slate-500">
          Performance records will appear after a class is assigned.
        </p>
      </Panel>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Academic progress"
        title="Performance"
        body="Move between classes, review every student, and update monthly classwork scores from one place."
      />
      <Panel className="mb-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold">Choose a class</p>
            <p className="mt-1 text-xs text-slate-400">
              {classStudents.length} students in the selected class
            </p>
          </div>
          <Select value={selectedClass.id} onValueChange={setSelectedClassId}>
            <SelectTrigger className={`${fieldClass} w-full sm:w-72`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {classesByNextLesson(classes).map((classRecord) => (
                <SelectItem key={classRecord.id} value={classRecord.id}>
                  {classRecord.name} · {classRecord.level}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Panel>
      <PerformanceEditor
        key={selectedClass.id}
        classRecord={selectedClass}
        students={classStudents}
        records={records}
        onSave={(subjectId, studentId, month, score) =>
          onSave(selectedClass.id, subjectId, studentId, month, score)
        }
      />
    </>
  );
}

export function StaffPortal() {
  const { user, demoMode } = useAuth();
  const role = user?.role === "admin" ? "admin" : "teacher";
  const [active, setActive] = useState("overview");
  const [classes, setClasses] = useState(() => (demoMode ? demoClasses : []));
  const [students, setStudents] = useState(() => (demoMode ? demoStudents : []));
  const [teachers, setTeachers] = useState(() => (demoMode ? demoTeachers : []));
  const [attendanceRecords, setAttendanceRecords] = useState(() =>
    demoMode ? demoAttendanceRecords : [],
  );
  const [monthlyClasswork, setMonthlyClasswork] = useState(() =>
    demoMode ? demoMonthlyClasswork : [],
  );
  const [homeworkRecords, setHomeworkRecords] = useState(() =>
    demoMode ? createHomeworkRecords(demoClasses, demoStudents) : [],
  );
  const [announcements, setAnnouncements] = useState<Announcement[]>(() =>
    demoMode ? loadAnnouncements() : [],
  );
  const [studentBilling, setStudentBilling] = useState(() =>
    demoMode ? createStudentBilling(demoStudents) : [],
  );
  const [teacherTerms, setTeacherTerms] = useState(() =>
    demoMode ? createTeacherPaymentTerms(demoTeachers, demoClasses) : [],
  );
  const [lessonEarnings, setLessonEarnings] = useState(() =>
    demoMode
      ? createLessonEarnings(
          demoClasses,
          demoTeachers,
          createTeacherPaymentTerms(demoTeachers, demoClasses),
        )
      : [],
  );
  const [selectedClassId, setSelectedClassId] = useState(() => (demoMode ? demoClasses[0].id : ""));
  const [classTab, setClassTab] = useState("overview");
  useEffect(() => {
    if (demoMode) return;
    loadStaffData()
      .then((data) => {
        if (!data) return;
        setClasses(data.classes);
        setStudents(data.students);
        setTeachers(data.teachers);
        setAttendanceRecords(data.attendanceRecords);
        setMonthlyClasswork(data.monthlyClasswork);
        const loadedTerms = data.teacherTerms;
        setHomeworkRecords(data.homeworkRecords);
        setStudentBilling(data.studentBilling);
        setTeacherTerms(loadedTerms);
        setLessonEarnings(data.lessonEarnings);
        setAnnouncements(data.announcements);
      })
      .catch((error) => toast.error("Could not load portal data", { description: error.message }));
  }, [demoMode]);
  useEffect(() => {
    if (!demoMode) return;
    const generated = createHomeworkRecords(classes, students);
    setHomeworkRecords((current) =>
      generated.map((record) => current.find((item) => item.id === record.id) ?? record),
    );
  }, [classes, demoMode, students]);
  const nav = useMemo(
    () =>
      role === "admin"
        ? [
            baseNav[0],
            { id: "classes", label: "Cohorts", icon: GraduationCap },
            { id: "students", label: "Students", icon: Users },
            { id: "teachers", label: "Teachers", icon: ShieldCheck },
            ...baseNav.slice(2),
          ]
        : baseNav,
    [role],
  );
  const visibleClasses = useMemo(() => {
    if (role === "admin") return classes;
    const teacher = teachers.find((item) => item.id === user?.id || item.name === user?.name);
    return teacher ? classes.filter((item) => item.teacherIds.includes(teacher.id)) : [];
  }, [classes, role, teachers, user?.id, user?.name]);
  const visibleClassIds = useMemo(
    () => new Set(visibleClasses.map((item) => item.id)),
    [visibleClasses],
  );
  const visibleStudents = useMemo(
    () =>
      role === "admin"
        ? students
        : students.filter((item) => item.cohortIds.some((id) => visibleClassIds.has(id))),
    [role, students, visibleClassIds],
  );
  const visibleAttendanceRecords = useMemo(
    () =>
      role === "admin"
        ? attendanceRecords
        : attendanceRecords.filter((item) => visibleClassIds.has(item.classId)),
    [attendanceRecords, role, visibleClassIds],
  );
  const createClass = async (value: CohortDetailsInput) => {
    const result = await createClassRecord(value);
    const created: ClassRecord = {
      ...value,
      id: result.id,
      studentIds: [],
      teacherIds: [],
      subjects: [],
    };
    setClasses((items) => [...items, created]);
    setSelectedClassId(result.id);
    setClassTab("overview");
    setActive("class");
  };
  const editClass = async (item: ClassRecord, value: CohortDetailsInput) => {
    await updateClassRecord(item.id, value);
    setClasses((items) =>
      items.map((current) => (current.id === item.id ? { ...current, ...value } : current)),
    );
  };
  const openClass = (item: ClassRecord, tab = "overview") => {
    setSelectedClassId(item.id);
    setClassTab(tab);
    setActive("class");
  };
  const setCohortStudent = async (classId: string, studentId: string, active: boolean) => {
    await setClassStudentMembership(classId, studentId, active);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              studentIds: active
                ? [...new Set([...item.studentIds, studentId])]
                : item.studentIds.filter((id) => id !== studentId),
            }
          : item,
      ),
    );
    setStudents((items) =>
      items.map((item) =>
        item.id === studentId
          ? {
              ...item,
              cohortIds: active
                ? [...new Set([...item.cohortIds, classId])]
                : item.cohortIds.filter((id) => id !== classId),
            }
          : item,
      ),
    );
  };
  const setCohortTeacher = async (classId: string, teacherId: string, active: boolean) => {
    await setClassTeacherMembership(classId, teacherId, active);
    const classRecord = classes.find((item) => item.id === classId);
    if (!active && classRecord) {
      const assignments = classTeachingAssignments(classRecord).filter(
        (assignment) => assignment.teacherId === teacherId && assignment.status === "active",
      );
      await Promise.all(
        assignments.map((assignment) =>
          updateTeachingAssignment({ ...assignment, status: "inactive" }),
        ),
      );
    }
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              teacherIds: active
                ? [...new Set([...item.teacherIds, teacherId])]
                : item.teacherIds.filter((id) => id !== teacherId),
              subjects: active
                ? item.subjects
                : item.subjects.map((subject) => ({
                    ...subject,
                    assignments: subject.assignments.map((assignment) =>
                      assignment.teacherId === teacherId
                        ? { ...assignment, status: "inactive" }
                        : assignment,
                    ),
                  })),
            }
          : item,
      ),
    );
    setTeachers((items) =>
      items.map((item) => {
        if (item.id !== teacherId) return item;
        const cohortIds = active
          ? [...new Set([...item.cohortIds, classId])]
          : item.cohortIds.filter((id) => id !== classId);
        return { ...item, cohortIds, classCount: cohortIds.length };
      }),
    );
    if (active) {
      setTeacherTerms((items) =>
        items.map((terms) =>
          terms.teacherId === teacherId
            ? {
                ...terms,
                cohortRates: {
                  ...terms.cohortRates,
                  [classId]: terms.cohortRates[classId] ?? { amount: 0, currency: "USD" },
                },
              }
            : terms,
        ),
      );
    }
  };
  const addCohortSubject = async (classId: string, subject: CohortSubject) => {
    await createClassSubject(classId, subject);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId ? { ...item, subjects: [...item.subjects, subject] } : item,
      ),
    );
  };
  const removeCohortSubject = async (classId: string, subjectId: string) => {
    await archiveClassSubject(subjectId);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? { ...item, subjects: item.subjects.filter((subject) => subject.id !== subjectId) }
          : item,
      ),
    );
    toast.success("Subject removed from the active cohort plan");
  };
  const addCohortAssignment = async (
    classId: string,
    subjectId: string,
    assignment: TeachingAssignment,
  ) => {
    await createTeachingAssignment(subjectId, assignment);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? { ...subject, assignments: [...subject.assignments, assignment] }
                  : subject,
              ),
            }
          : item,
      ),
    );
  };
  const removeCohortAssignment = async (
    classId: string,
    subjectId: string,
    assignment: TeachingAssignment,
  ) => {
    await updateTeachingAssignment({ ...assignment, status: "inactive" });
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? {
                      ...subject,
                      assignments: subject.assignments.map((current) =>
                        current.id === assignment.id ? { ...current, status: "inactive" } : current,
                      ),
                    }
                  : subject,
              ),
            }
          : item,
      ),
    );
    toast.success("Teaching assignment ended; its history is preserved");
  };
  const addCohortSchedule = async (classId: string, subjectId: string, slot: ScheduleSlot) => {
    await createSubjectScheduleSlot(classId, subjectId, slot);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? { ...subject, scheduleSlots: [...subject.scheduleSlots, slot] }
                  : subject,
              ),
            }
          : item,
      ),
    );
  };
  const removeCohortSchedule = async (classId: string, subjectId: string, slotId: string) => {
    await removeSubjectScheduleSlot(slotId);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? {
                      ...subject,
                      scheduleSlots: subject.scheduleSlots.filter((slot) => slot.id !== slotId),
                    }
                  : subject,
              ),
            }
          : item,
      ),
    );
  };
  const saveLessonAttendance = async (
    lessonId: string,
    statuses: Record<string, AttendanceStatus>,
  ) => {
    await saveAttendance(lessonId, statuses, user!.id);
    setAttendanceRecords((records) =>
      records.map((record) =>
        record.lessonId === lessonId
          ? { ...record, status: statuses[record.studentId] ?? record.status }
          : record,
      ),
    );
  };
  const saveClassworkScore = async (
    classId: string,
    subjectId: string,
    studentId: string,
    month: string,
    score: number,
  ) => {
    await saveMonthlyClasswork(classId, subjectId, studentId, month, score, user!.id);
    setMonthlyClasswork((records) => [
      ...records.filter(
        (record) =>
          !(
            record.classId === classId &&
            record.subjectId === subjectId &&
            record.studentId === studentId &&
            record.month === month
          ),
      ),
      { classId, subjectId, studentId, month, score },
    ]);
  };
  const createStudent = async (value: { name: string; email: string; password: string }) => {
    const result = await createManagedAccount({
      role: "student",
      fullName: value.name,
      email: value.email,
      password: value.password,
    });
    setStudents((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        cohortIds: [],
        level: "—",
        paidThrough: "Not set",
        status: "active",
      },
    ]);
    setStudentBilling((items) => [
      ...items,
      {
        studentId: result.id,
        defaultLessonPrice: 33,
        discountedLessonPrice: 33,
        currency: "USD",
        discountPercent: 0,
        paidThrough: new Date().toISOString().slice(0, 10),
        status: "due_soon",
      },
    ]);
  };
  const createTeacher = async (value: { name: string; email: string; password: string }) => {
    const result = await createManagedAccount({
      role: "teacher",
      fullName: value.name,
      email: value.email,
      password: value.password,
    });
    setTeachers((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        cohortIds: [],
        classCount: 0,
        status: "active",
      },
    ]);
    setTeacherTerms((items) => [
      ...items,
      {
        teacherId: result.id,
        cohortRates: {},
        nextPayDate: "2026-09-30",
        status: "active",
      },
    ]);
  };
  const editStudent = async (
    item: StudentRecord,
    value: {
      name: string;
      email?: string;
      password?: string;
      status?: StudentRecord["status"];
    },
  ) => {
    const email = value.email ?? item.email;
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email,
      password: value.password || undefined,
      status: value.status ?? item.status,
    });
    setStudents((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email,
              status: value.status ?? current.status,
            }
          : current,
      ),
    );
  };
  const editTeacher = async (
    item: TeacherRecord,
    value: {
      name: string;
      email: string;
      password?: string;
      status?: TeacherRecord["status"];
    },
  ) => {
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email: value.email,
      password: value.password || undefined,
      status: value.status ?? item.status,
    });
    setTeachers((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email: value.email,
              status: value.status ?? current.status,
            }
          : current,
      ),
    );
    if (value.status) {
      setTeacherTerms((items) =>
        items.map((terms) =>
          terms.teacherId === item.id
            ? { ...terms, status: value.status === "active" ? "active" : "on_hold" }
            : terms,
        ),
      );
    }
  };
  const deleteStudent = async (item: StudentRecord) => {
    await deleteManagedAccount(item.id);
    setStudents((items) => items.filter((student) => student.id !== item.id));
    setClasses((items) =>
      items.map((classRecord) => ({
        ...classRecord,
        studentIds: classRecord.studentIds.filter((studentId) => studentId !== item.id),
      })),
    );
    setStudentBilling((items) => items.filter((account) => account.studentId !== item.id));
    setAttendanceRecords((items) => items.filter((record) => record.studentId !== item.id));
    setMonthlyClasswork((items) => items.filter((record) => record.studentId !== item.id));
    setHomeworkRecords((items) => items.filter((record) => record.studentId !== item.id));
  };
  const deleteTeacher = async (item: TeacherRecord) => {
    await deleteManagedAccount(item.id);
    const deletedAssignmentIds = new Set(
      classes.flatMap((classRecord) =>
        classRecord.subjects.flatMap((subject) =>
          subject.assignments
            .filter((assignment) => assignment.teacherId === item.id)
            .map((assignment) => assignment.id),
        ),
      ),
    );
    setTeachers((items) => items.filter((teacher) => teacher.id !== item.id));
    setClasses((items) =>
      items.map((classRecord) => ({
        ...classRecord,
        teacherIds: classRecord.teacherIds.filter((teacherId) => teacherId !== item.id),
        subjects: classRecord.subjects.map((subject) => ({
          ...subject,
          assignments: subject.assignments.filter((assignment) => assignment.teacherId !== item.id),
          scheduleSlots: subject.scheduleSlots.map((slot) =>
            slot.teachingAssignmentId && deletedAssignmentIds.has(slot.teachingAssignmentId)
              ? { ...slot, teachingAssignmentId: undefined }
              : slot,
          ),
        })),
      })),
    );
    setTeacherTerms((items) => items.filter((terms) => terms.teacherId !== item.id));
    setLessonEarnings((items) => items.filter((earning) => earning.teacherId !== item.id));
  };
  const changeHomework = async (recordIds: string[], status: HomeworkStatus) => {
    const targets = new Set(recordIds);
    const changedRecords = homeworkRecords
      .filter((record) => targets.has(record.id))
      .map((record) => ({ ...record, status }));
    await saveHomeworkStatuses(changedRecords, user!.id);
    setHomeworkRecords((records) =>
      records.map((record) => (targets.has(record.id) ? { ...record, status } : record)),
    );
  };
  const publishAnnouncement = async (announcement: Announcement) => {
    await publishAnnouncementRecord(announcement, user!.id);
    setAnnouncements((items) => [announcement, ...items]);
  };
  const updateTeacherTerms = async (nextTerms: TeacherPaymentTerms) => {
    await saveTeacherPaymentProfile(nextTerms);
    setTeacherTerms((items) =>
      items.map((item) => (item.teacherId === nextTerms.teacherId ? nextTerms : item)),
    );
    setLessonEarnings((items) =>
      items.map((item) =>
        item.teacherId === nextTerms.teacherId && item.status === "scheduled"
          ? {
              ...item,
              amount:
                Math.round(
                  (nextTerms.cohortRates[item.classId]?.amount ?? 0) *
                    (item.durationMinutes / 60) *
                    100,
                ) / 100,
              currency: nextTerms.cohortRates[item.classId]?.currency ?? item.currency,
            }
          : item,
      ),
    );
  };
  const updateStudentBilling = async (nextBilling: StudentBilling) => {
    await saveStudentBilling(nextBilling);
    setStudentBilling((items) =>
      items.map((item) => (item.studentId === nextBilling.studentId ? nextBilling : item)),
    );
    setStudents((items) =>
      items.map((item) =>
        item.id === nextBilling.studentId
          ? { ...item, paidThrough: nextBilling.paidThrough }
          : item,
      ),
    );
  };
  const selectedClass =
    visibleClasses.find((item) => item.id === selectedClassId) ?? visibleClasses[0];
  const content =
    active === "overview" ? (
      <Overview
        role={role}
        students={visibleStudents}
        classes={visibleClasses}
        teachers={teachers}
        pendingPayment={formatPriceTotals(
          lessonEarnings
            .filter((earning) => {
              if (earning.status !== "earned") return false;
              if (role === "admin") return true;
              const teacher = teachers.find((item) => item.name === user?.name);
              return earning.teacherId === teacher?.id;
            })
            .map((earning) => ({ amount: earning.amount, currency: earning.currency })),
        )}
        attendanceRecords={visibleAttendanceRecords}
        classworkRecords={monthlyClasswork}
        announcements={announcements}
        navigate={setActive}
        openClass={openClass}
      />
    ) : active === "classes" ? (
      <CohortsView
        role={role}
        classes={visibleClasses}
        teachers={teachers}
        onCreate={createClass}
        onOpen={openClass}
      />
    ) : active === "students" && role === "admin" ? (
      <StudentsView
        role={role}
        students={visibleStudents}
        classes={visibleClasses}
        onCreate={createStudent}
        onEdit={editStudent}
        onDelete={deleteStudent}
      />
    ) : active === "teachers" ? (
      <TeachersView
        teachers={teachers}
        classes={classes}
        onCreate={createTeacher}
        onEdit={editTeacher}
        onDelete={deleteTeacher}
      />
    ) : active === "attendance" ? (
      <AttendanceManager records={visibleAttendanceRecords} onSave={saveLessonAttendance} />
    ) : active === "assignments" ? (
      <HomeworkTracker
        classes={visibleClasses}
        records={homeworkRecords.filter((record) => visibleClassIds.has(record.classId))}
        onChange={changeHomework}
      />
    ) : active === "performance" ? (
      <PerformanceWorkspace
        classes={visibleClasses}
        students={visibleStudents}
        records={monthlyClasswork}
        onSave={saveClassworkScore}
      />
    ) : active === "payments" ? (
      <PaymentsWorkspace
        role={role}
        currentTeacherId={teachers.find((teacher) => teacher.name === user?.name)?.id}
        classes={classes}
        teachers={teachers}
        students={students}
        terms={teacherTerms}
        earnings={lessonEarnings}
        billing={studentBilling}
        onUpdateTeacherTerms={updateTeacherTerms}
        onUpdateStudentBilling={updateStudentBilling}
      />
    ) : active === "class" && selectedClass ? (
      <CohortWorkspace
        role={role}
        cohort={selectedClass}
        teachers={teachers}
        students={role === "admin" ? students : visibleStudents}
        tab={classTab}
        onTab={setClassTab}
        onBack={() => setActive("classes")}
        onUpdateDetails={(value) => editClass(selectedClass, value)}
        onSetStudent={(studentId, isActive) =>
          setCohortStudent(selectedClass.id, studentId, isActive)
        }
        onSetTeacher={(teacherId, isActive) =>
          setCohortTeacher(selectedClass.id, teacherId, isActive)
        }
        onAddSubject={(subject) => addCohortSubject(selectedClass.id, subject)}
        onRemoveSubject={(subjectId) => removeCohortSubject(selectedClass.id, subjectId)}
        onAddAssignment={(subjectId, assignment) =>
          addCohortAssignment(selectedClass.id, subjectId, assignment)
        }
        onRemoveAssignment={(subjectId, assignment) =>
          removeCohortAssignment(selectedClass.id, subjectId, assignment)
        }
        onAddSchedule={(subjectId, slot) => addCohortSchedule(selectedClass.id, subjectId, slot)}
        onRemoveSchedule={(subjectId, slotId) =>
          removeCohortSchedule(selectedClass.id, subjectId, slotId)
        }
        attendance={
          visibleAttendanceRecords.some((record) => record.classId === selectedClass.id) ? (
            <AttendanceManager
              records={visibleAttendanceRecords.filter(
                (record) => record.classId === selectedClass.id,
              )}
              onSave={saveLessonAttendance}
              embedded
            />
          ) : (
            <Panel>
              <p className="text-sm font-semibold">No completed lessons yet</p>
              <p className="mt-2 text-sm text-slate-500">
                Attendance registers will appear here after a scheduled lesson finishes.
              </p>
            </Panel>
          )
        }
        homework={
          <HomeworkTracker
            classes={[selectedClass]}
            records={homeworkRecords.filter((record) => record.classId === selectedClass.id)}
            onChange={changeHomework}
            embedded
          />
        }
        performance={
          <PerformanceEditor
            classRecord={selectedClass}
            students={visibleStudents.filter((student) =>
              student.cohortIds.includes(selectedClass.id),
            )}
            records={monthlyClasswork}
            onSave={(subjectId, studentId, month, score) =>
              saveClassworkScore(selectedClass.id, subjectId, studentId, month, score)
            }
          />
        }
      />
    ) : (
      <AnnouncementsWorkspace
        role={role}
        author={user?.name ?? "Aura team"}
        classes={visibleClasses}
        announcements={announcements}
        onPublish={publishAnnouncement}
      />
    );
  return (
    <PortalShell active={active} onNavigate={setActive} nav={nav}>
      {content}
    </PortalShell>
  );
}
