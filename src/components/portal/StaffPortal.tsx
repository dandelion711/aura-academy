import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  FileUp,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  Megaphone,
  MoreHorizontal,
  Pencil,
  Paperclip,
  Plus,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import {
  demoClasses,
  demoAssignments,
  demoAttendanceRecords,
  demoMonthlyClasswork,
  demoStudents,
  demoTeachers,
  formatScheduleSlots,
  WEEKDAY_ORDER,
  WEEKDAYS,
  type AttendanceStatus,
  type Assignment,
  type ClassRecord,
  type LessonAttendanceRecord,
  type MonthlyClassworkRecord,
  type ScheduleSlot,
  type StudentRecord,
  type TeacherRecord,
} from "@/lib/portal-data";
import {
  createClassRecord,
  createManagedAccount,
  loadStaffData,
  saveAttendance,
  saveMonthlyClasswork,
  updateClassRecord,
  updateManagedAccount,
} from "@/lib/portal-api";
import {
  createHomeworkRecords,
  createLessonEarnings,
  createStudentBilling,
  createTeacherPaymentTerms,
  loadAnnouncements,
  storeAnnouncements,
  type Announcement,
  type HomeworkRecord,
  type HomeworkStatus,
  type StudentBilling,
  type TeacherPaymentTerms,
} from "@/lib/portal-workflows";
import { PortalShell, type PortalNavItem } from "./PortalShell";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { AnnouncementsWorkspace } from "./AnnouncementsWorkspace";
import { HomeworkTracker } from "./HomeworkTracker";
import { PaymentsWorkspace } from "./PaymentsWorkspace";
import { ExpandableDataSection } from "./ExpandableDataSection";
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
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const baseNav: PortalNavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "classes", label: "Classes", icon: GraduationCap },
  { id: "attendance", label: "Attendance", icon: CheckCircle2 },
  { id: "assignments", label: "Homework", icon: BookOpenCheck },
  { id: "performance", label: "Performance", icon: BarChart3 },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "payments", label: "Payments", icon: CircleDollarSign },
];

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

function classesByNextLesson(classes: ClassRecord[], now = new Date()) {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const nextOffset = (classRecord: ClassRecord) =>
    Math.min(
      ...classRecord.scheduleSlots.map((slot) => {
        const [hour, minute] = slot.startTime.split(":").map(Number);
        let dayOffset = (slot.dayOfWeek - now.getDay() + 7) % 7;
        if (dayOffset === 0 && hour * 60 + minute < currentMinutes) dayOffset = 7;
        return dayOffset * 1440 + hour * 60 + minute;
      }),
    );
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
  homeworkRecords,
  classworkRecords,
  announcements,
  navigate,
  openClass,
}: {
  role: "teacher" | "admin";
  students: StudentRecord[];
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  pendingPayment: number;
  attendanceRecords: LessonAttendanceRecord[];
  homeworkRecords: HomeworkRecord[];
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
      classRecord.scheduleSlots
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
  const homeworkAttention = classes.flatMap((classRecord) => {
    const exceptions = homeworkRecords.filter(
      (record) =>
        record.classId === classRecord.id &&
        (record.status === "incomplete" || record.status === "poor"),
    );
    return exceptions.length
      ? [{ classRecord, count: exceptions.length, meta: `${exceptions.length} flagged` }]
      : [];
  });
  const performanceAttention = classes.flatMap((classRecord) => {
    const classStudents = students.filter(
      (student) => student.classId === classRecord.id && student.status === "active",
    );
    const missing = classStudents.filter(
      (student) =>
        !classworkRecords.some(
          (record) =>
            record.classId === classRecord.id &&
            record.studentId === student.id &&
            record.month === currentMonth,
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
      id: "homework",
      label: "Homework",
      count: homeworkAttention.reduce((sum, item) => sum + item.count, 0),
      tone: "bg-red-400",
      rows: homeworkAttention,
      tab: "homework",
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
                <span className="mt-1 block truncate text-xs text-slate-400">{item.schedule}</span>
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
                      {classRecord.students} students · {slot.durationMinutes} min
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
                  <CircleDollarSign className="h-5 w-5" />
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </div>
              <p className="mt-5 text-sm font-semibold">
                {role === "admin" ? "Payments & billing" : "Your lesson earnings"}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {role === "admin"
                  ? "Teacher payroll and student billing controls"
                  : `${new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(pendingPayment)} awaiting payout · paid Sep 30`}
              </p>
            </Panel>
          </button>
        </div>
      </div>
    </>
  );
}

function ClassDialog({
  onSave,
  initial,
  trigger,
}: {
  onSave: (value: Omit<ClassRecord, "id" | "students" | "teacher">) => Promise<void>;
  initial?: ClassRecord;
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [slots, setSlots] = useState<ScheduleSlot[]>(
    initial?.scheduleSlots.length
      ? initial.scheduleSlots
      : [{ id: crypto.randomUUID(), dayOfWeek: 1, startTime: "17:00", durationMinutes: 60 }],
  );
  const updateSlot = (id: string, value: Partial<ScheduleSlot>) => {
    setSlots((items) => items.map((item) => (item.id === id ? { ...item, ...value } : item)));
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const scheduleSlots = slots.map((slot) => ({ ...slot }));
      await onSave({
        name: String(form.get("name")),
        language: String(form.get("language")),
        level: String(form.get("level")),
        schedule: formatScheduleSlots(scheduleSlots),
        scheduleSlots,
        color: String(form.get("color")),
      });
      setOpen(false);
      toast.success(initial ? "Class updated" : "Class created");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create class");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="rounded-full bg-[#173c5a]">
            <Plus className="mr-1 h-4 w-4" /> New class
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {initial ? "Edit class" : "Create a class"}
          </DialogTitle>
          <DialogDescription>
            Add each weekly lesson with its own day, start time, and duration.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>Class name</Label>
            <Input
              name="name"
              required
              defaultValue={initial?.name}
              placeholder="English B1 · Autumn"
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Language</Label>
              <Input
                name="language"
                required
                defaultValue={initial?.language ?? "English"}
                className={fieldClass}
              />
            </div>
            <div className="space-y-2">
              <Label>Level</Label>
              <Input
                name="level"
                required
                defaultValue={initial?.level}
                placeholder="B1"
                className={fieldClass}
              />
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>Weekly lessons</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSlots((items) => [
                    ...items,
                    {
                      id: crypto.randomUUID(),
                      dayOfWeek:
                        (items.at(-1)?.dayOfWeek ?? 0) === 6
                          ? 0
                          : (items.at(-1)?.dayOfWeek ?? 0) + 1,
                      startTime: items.at(-1)?.startTime ?? "17:00",
                      durationMinutes: 60,
                    },
                  ])
                }
                className="rounded-full text-sky-700"
              >
                <Plus className="mr-1 h-4 w-4" /> Add lesson
              </Button>
            </div>
            {slots.map((slot, index) => (
              <div key={slot.id} className="grid grid-cols-[1fr_110px_90px_36px] gap-2">
                <Select
                  value={String(slot.dayOfWeek)}
                  onValueChange={(value) => updateSlot(slot.id, { dayOfWeek: Number(value) })}
                >
                  <SelectTrigger aria-label={`Lesson ${index + 1} day`} className={fieldClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEKDAY_ORDER.map((dayIndex) => (
                      <SelectItem key={dayIndex} value={String(dayIndex)}>
                        {WEEKDAYS[dayIndex]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  aria-label={`Lesson ${index + 1} start time`}
                  type="time"
                  required
                  value={slot.startTime}
                  onChange={(event) => updateSlot(slot.id, { startTime: event.target.value })}
                  className={fieldClass}
                />
                <Select
                  value={String(slot.durationMinutes)}
                  onValueChange={(value) => updateSlot(slot.id, { durationMinutes: Number(value) })}
                >
                  <SelectTrigger aria-label={`Lesson ${index + 1} duration`} className={fieldClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[45, 60, 90, 120].map((minutes) => (
                      <SelectItem key={minutes} value={String(minutes)}>
                        {minutes}m
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={slots.length === 1}
                  onClick={() => setSlots((items) => items.filter((item) => item.id !== slot.id))}
                  aria-label={`Remove lesson ${index + 1}`}
                  className="mt-0.5 rounded-xl text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Label>Class color</Label>
            <Input
              name="color"
              type="color"
              defaultValue={initial?.color ?? "#74a9d8"}
              className={`${fieldClass} p-2`}
            />
          </div>
          <Button disabled={saving} className="mt-2 h-11 rounded-xl bg-[#173c5a]">
            {saving ? "Saving…" : initial ? "Save class" : "Create class"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ClassesView({
  role,
  classes,
  onCreate,
  onOpen,
  onUpdate,
}: {
  role: "teacher" | "admin";
  classes: ClassRecord[];
  onCreate: (value: Omit<ClassRecord, "id" | "students" | "teacher">) => Promise<void>;
  onOpen: (item: ClassRecord) => void;
  onUpdate: (
    item: ClassRecord,
    value: Omit<ClassRecord, "id" | "students" | "teacher">,
  ) => Promise<void>;
}) {
  const [visibleCount, setVisibleCount] = useState(4);
  const relevantClasses = classesByNextLesson(classes);
  return (
    <>
      <PageHeader
        eyebrow="Teaching structure"
        title="Classes"
        body={
          role === "admin"
            ? "Create cohorts, assign teachers, and keep every class organized."
            : "Open and update the courses assigned to you by an administrator."
        }
        action={role === "admin" ? <ClassDialog onSave={onCreate} /> : undefined}
      />
      <Panel>
        <div className="mb-5 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-sm font-semibold">Class records</p>
            <p className="mt-1 text-xs text-slate-400">Nearest scheduled lessons appear first</p>
          </div>
          <span className="rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
            {classes.length}
          </span>
        </div>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {relevantClasses.slice(0, visibleCount).map((item) => (
            <div key={item.id} className="rounded-2xl border border-white bg-white/55 p-5">
              <div className="flex items-start justify-between">
                <span className="h-12 w-3 rounded-full" style={{ backgroundColor: item.color }} />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="rounded-xl">
                      <MoreHorizontal className="h-5 w-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <ClassDialog
                      initial={item}
                      onSave={(value) => onUpdate(item, value)}
                      trigger={
                        <DropdownMenuItem onSelect={(event) => event.preventDefault()}>
                          <Pencil className="mr-2 h-4 w-4" /> Edit details
                        </DropdownMenuItem>
                      }
                    />
                    <DropdownMenuItem onClick={() => onOpen(item)}>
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
                <button
                  type="button"
                  onClick={() => onOpen(item)}
                  className="text-xs font-semibold text-sky-700"
                >
                  Open class →
                </button>
              </div>
            </div>
          ))}
        </div>
        {visibleCount < relevantClasses.length && (
          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => setVisibleCount((count) => Math.min(count + 4, classes.length))}
              className="rounded-full bg-white/70"
            >
              Load more · {relevantClasses.length - visibleCount} remaining
            </Button>
          </div>
        )}
      </Panel>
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
  role,
  students,
  classes,
  onCreate,
  onEdit,
}: {
  role: "teacher" | "admin";
  students: StudentRecord[];
  classes: ClassRecord[];
  onCreate: (value: {
    name: string;
    email: string;
    password: string;
    classId?: string;
  }) => Promise<void>;
  onEdit: (
    item: StudentRecord,
    value: { name: string; email?: string; classId?: string; status?: StudentRecord["status"] },
  ) => Promise<void>;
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
        body={
          role === "admin"
            ? "Create login accounts, place students in classes, and edit their information."
            : "Update learning profiles for students in your assigned classes. Login and enrollment are managed by administrators."
        }
        action={
          role === "admin" ? (
            <AccountDialog role="student" classes={classes} onSave={onCreate} />
          ) : undefined
        }
      />
      <ExpandableDataSection
        title="Student records"
        description="Credentials, enrollment, billing coverage, and status"
        total={filtered.length}
        initialCount={5}
        renderContent={(visibleCount) => (
          <>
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
      <ExpandableDataSection
        title="Teacher records"
        description="Accounts, expertise, and active class assignments"
        total={teachers.length}
        initialCount={6}
        renderContent={(visibleCount) => (
          <div className="grid gap-5 py-3 md:grid-cols-2 xl:grid-cols-3">
            {teachers.slice(0, visibleCount).map((teacher) => (
              <div key={teacher.id} className="rounded-2xl border border-white bg-white/55 p-5">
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
  onSave: (studentId: string, month: string, score: number) => Promise<void>;
}) {
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [editing, setEditing] = useState<string | null>(null);
  const scoreFor = (studentId: string) =>
    records.find(
      (record) =>
        record.classId === classRecord.id &&
        record.studentId === studentId &&
        record.month === month,
    )?.score;
  const save = async (studentId: string, score: number) => {
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return toast.error("Classwork must be between 0 and 100");
    }
    try {
      await onSave(studentId, month, score);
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
            Required once per month for every student in {classRecord.name}.
          </p>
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
      <ExpandableDataSection
        title="Student scores"
        description={`${month} monthly classwork`}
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
  onSave: (classId: string, studentId: string, month: string, score: number) => Promise<void>;
}) {
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? "");
  const selectedClass =
    classes.find((classRecord) => classRecord.id === selectedClassId) ?? classes[0];
  const classStudents = selectedClass
    ? students.filter((student) => student.classId === selectedClass.id)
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
        onSave={(studentId, month, score) => onSave(selectedClass.id, studentId, month, score)}
      />
    </>
  );
}

function ClassWorkspace({
  role,
  classRecord,
  students,
  attendanceRecords,
  classworkRecords,
  homeworkRecords,
  tab,
  onTab,
  onUpdate,
  onSaveAttendance,
  onSaveClasswork,
  onHomeworkChange,
  manageStudents,
  onEditStudent,
}: {
  role: "teacher" | "admin";
  classRecord: ClassRecord;
  students: StudentRecord[];
  attendanceRecords: LessonAttendanceRecord[];
  classworkRecords: MonthlyClassworkRecord[];
  homeworkRecords: import("@/lib/portal-workflows").HomeworkRecord[];
  tab: string;
  onTab: (tab: string) => void;
  onUpdate: (value: Omit<ClassRecord, "id" | "students" | "teacher">) => Promise<void>;
  onSaveAttendance: (lessonId: string, statuses: Record<string, AttendanceStatus>) => Promise<void>;
  onSaveClasswork: (studentId: string, month: string, score: number) => Promise<void>;
  onHomeworkChange: (recordIds: string[], status: HomeworkStatus) => void;
  manageStudents: () => void;
  onEditStudent: (
    item: StudentRecord,
    value: { name: string; email?: string; classId?: string; status?: StudentRecord["status"] },
  ) => Promise<void>;
}) {
  const classStudents = students.filter((student) => student.classId === classRecord.id);
  const classAttendance = attendanceRecords.filter((item) => item.classId === classRecord.id);
  return (
    <>
      <PageHeader
        eyebrow={`${classRecord.language} · ${classRecord.level}`}
        title={classRecord.name}
        body={`${classRecord.teacher} · ${classRecord.schedule}`}
        action={
          <ClassDialog
            initial={classRecord}
            onSave={onUpdate}
            trigger={
              <Button variant="outline" className="rounded-full border-white/80 bg-white/60">
                <Pencil className="mr-1 h-4 w-4" /> Edit class
              </Button>
            }
          />
        }
      />
      <div className="mb-5 flex flex-wrap gap-2">
        {["overview", "attendance", "performance", "homework"].map((item) => (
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
      {tab === "overview" ? (
        <div className="grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
          <div className="space-y-5">
            <Panel>
              <p className="text-sm font-semibold">Weekly schedule</p>
              <div className="mt-4 space-y-2">
                {classRecord.scheduleSlots.map((slot) => (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between rounded-2xl bg-white/60 p-3"
                  >
                    <span className="text-sm font-medium">{WEEKDAYS[slot.dayOfWeek]}</span>
                    <span className="text-xs text-slate-500">
                      {slot.startTime} · {slot.durationMinutes} min
                    </span>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel>
              <p className="text-sm font-semibold">Course details</p>
              <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-400">Language</dt>
                  <dd className="mt-1">{classRecord.language}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Level</dt>
                  <dd className="mt-1">{classRecord.level}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Teacher</dt>
                  <dd className="mt-1">{classRecord.teacher}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Students</dt>
                  <dd className="mt-1">{classStudents.length}</dd>
                </div>
              </dl>
            </Panel>
          </div>
          <ExpandableDataSection
            title="Students"
            description="Membership and progress"
            total={classStudents.length}
            initialCount={5}
            renderContent={(visibleCount) => (
              <div>
                {role === "admin" && (
                  <div className="pb-2 text-right">
                    <Button variant="outline" className="rounded-full" onClick={manageStudents}>
                      Manage student records
                    </Button>
                  </div>
                )}
                {classStudents.slice(0, visibleCount).map((student) => (
                  <div
                    key={student.id}
                    className="flex items-center gap-3 border-b border-slate-100 py-4 last:border-0"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 text-[11px] font-semibold text-sky-700">
                      {student.name
                        .split(" ")
                        .map((word) => word[0])
                        .join("")}
                    </span>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{student.name}</p>
                      <p className="text-xs text-slate-400">
                        {role === "admin" ? student.email : `${student.level} · ${student.status}`}
                      </p>
                    </div>
                    {role === "admin" && (
                      <span className="text-xs text-slate-500">
                        Paid through {student.paidThrough}
                      </span>
                    )}
                    {role === "admin" && (
                      <AccountDialog
                        role="student"
                        classes={[classRecord]}
                        initial={student}
                        onSave={(value) => onEditStudent(student, value)}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          />
        </div>
      ) : tab === "attendance" ? (
        classAttendance.length ? (
          <AttendanceManager records={classAttendance} onSave={onSaveAttendance} embedded />
        ) : (
          <Panel>
            <p className="text-sm font-semibold">No completed lessons yet</p>
            <p className="mt-2 text-sm text-slate-500">
              The first register will appear after this class completes a lesson.
            </p>
          </Panel>
        )
      ) : tab === "performance" ? (
        <PerformanceEditor
          classRecord={classRecord}
          students={classStudents}
          records={classworkRecords}
          onSave={onSaveClasswork}
        />
      ) : (
        <HomeworkTracker
          classes={[classRecord]}
          records={homeworkRecords.filter((record) => record.classId === classRecord.id)}
          onChange={onHomeworkChange}
          embedded
        />
      )}
    </>
  );
}

function ReviewWorkspace({ navigate }: { navigate: (id: string) => void }) {
  const work = [
    {
      title: "Homework to grade",
      value: "4",
      note: "English B2 · submitted today",
      action: "assignments",
      icon: BookOpenCheck,
      items: ["The city I would build · 4 ungraded", "Listening journal · 3 submitted"],
    },
    {
      title: "Attendance to complete",
      value: "1",
      note: "English B2 · Sep 2",
      action: "attendance",
      icon: CheckCircle2,
      items: ["Conversation Lab · ready to verify", "Wednesday register · 3 students"],
    },
    {
      title: "Monthly performance",
      value: "5",
      note: "Students still need September classwork",
      action: "classes",
      icon: BarChart3,
      items: ["English B2 · 1 missing", "English C1 · 4 missing"],
    },
  ];
  return (
    <>
      <PageHeader
        eyebrow="Teacher inbox"
        title="Needs attention"
        body="One workspace for everything that still needs grading, checking, or completion."
      />
      <div className="grid gap-5 lg:grid-cols-3">
        {work.map(({ title, value, note, action, items, icon: Icon }) => (
          <button type="button" key={title} onClick={() => navigate(action)} className="text-left">
            <Panel className="h-full transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="flex items-start justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                  <Icon className="h-5 w-5" />
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </div>
              <p className="mt-6 text-3xl font-light">{value}</p>
              <p className="mt-1 text-sm font-semibold">{title}</p>
              <p className="mt-3 text-xs leading-5 text-slate-400">{note}</p>
              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                {items.map((item) => (
                  <p key={item} className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> {item}
                  </p>
                ))}
              </div>
            </Panel>
          </button>
        ))}
      </div>
    </>
  );
}

function AssignmentManager({ classes }: { classes: ClassRecord[] }) {
  const [assignments, setAssignments] = useState<Assignment[]>(demoAssignments);
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const createAssignment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title")).trim();
    const body = String(form.get("body")).trim();
    const classId = String(form.get("classId"));
    const due = String(form.get("due"));
    if (!title || !body || !classId || !due) return toast.error("Complete every required field");
    const classRecord = classes.find((item) => item.id === classId);
    const newAssignment: Assignment = {
      id: crypto.randomUUID(),
      title,
      body,
      classId,
      subject: classRecord?.name ?? "Assigned class",
      due,
      dueLabel: new Date(`${due}T12:00:00`).toLocaleDateString("en", {
        month: "short",
        day: "numeric",
      }),
      status: "todo",
      attachments: files.map((file) => ({
        id: crypto.randomUUID(),
        name: file.name,
        size:
          file.size > 1024 * 1024
            ? `${(file.size / 1024 / 1024).toFixed(1)} MB`
            : `${Math.max(1, Math.round(file.size / 1024))} KB`,
      })),
    };
    setAssignments((items) => [newAssignment, ...items]);
    setFiles([]);
    setOpen(false);
    toast.success("Assignment created", {
      description: `${classRecord?.name ?? "Class"} students can now see it.`,
    });
  };
  return (
    <>
      <PageHeader
        eyebrow="Coursework"
        title="Assignments"
        body="Create work, set due dates, and review student submissions."
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-full bg-[#173c5a]">
                <Plus className="mr-1 h-4 w-4" /> New assignment
              </Button>
            </DialogTrigger>
            <DialogContent className="rounded-[24px] sm:max-w-xl">
              <DialogHeader>
                <DialogTitle className="font-serif text-2xl font-normal">
                  Create assignment
                </DialogTitle>
                <DialogDescription>
                  Add instructions, a due date, and any materials students need.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={createAssignment} className="mt-3 grid gap-4">
                <div className="space-y-2">
                  <Label>Title</Label>
                  <Input
                    name="title"
                    required
                    placeholder="Assignment title"
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Instructions</Label>
                  <Textarea
                    name="body"
                    required
                    placeholder="Describe the task, expected outcome, and submission format…"
                    className="min-h-32 rounded-xl border-slate-200 bg-white shadow-none"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Class</Label>
                    <Select name="classId" defaultValue={classes[0]?.id} required>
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
                  <div className="space-y-2">
                    <Label>Due date</Label>
                    <Input name="due" type="date" required className={fieldClass} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="assignment-files">Attachments</Label>
                  <label
                    htmlFor="assignment-files"
                    className="flex min-h-20 cursor-pointer items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 text-sm text-slate-500 transition hover:border-sky-300 hover:bg-sky-50/50"
                  >
                    <FileUp className="h-5 w-5 text-sky-700" />
                    {files.length
                      ? `${files.length} file${files.length === 1 ? "" : "s"} selected`
                      : "Choose one or more files"}
                  </label>
                  <Input
                    id="assignment-files"
                    type="file"
                    multiple
                    className="sr-only"
                    onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
                  />
                  {files.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {files.map((file) => (
                        <span
                          key={`${file.name}-${file.size}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-800"
                        >
                          <Paperclip className="h-3 w-3" /> {file.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <Button type="submit" className="mt-2 h-11 rounded-xl bg-[#173c5a]">
                  Create assignment
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        }
      />
      <div className="grid gap-5 lg:grid-cols-3">
        {assignments.map((assignment, index) => (
          <Panel key={assignment.id}>
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${assignment.status === "graded" ? "bg-emerald-100 text-emerald-700" : "bg-violet-100 text-violet-700"}`}
            >
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <h2 className="mt-5 font-serif text-xl">{assignment.title}</h2>
            <p className="mt-2 text-xs text-slate-400">
              {assignment.subject} · {assignment.status === "graded" ? "Closed" : "Due"}{" "}
              {assignment.dueLabel}
            </p>
            <p className="mt-4 line-clamp-3 text-sm leading-6 text-slate-600">{assignment.body}</p>
            {assignment.attachments.length > 0 && (
              <div className="mt-4 flex items-center gap-2 text-xs text-sky-700">
                <Paperclip className="h-3.5 w-3.5" />
                {assignment.attachments.length} attachment
                {assignment.attachments.length === 1 ? "" : "s"}
              </div>
            )}
            <div className="mt-6 h-1.5 rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-violet-500"
                style={{
                  width: assignment.status === "graded" ? "100%" : index % 2 ? "25%" : "67%",
                }}
              />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              {assignment.status === "graded"
                ? "12/12 graded"
                : index % 2
                  ? "3/12 submitted"
                  : "8/12 submitted"}
            </p>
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
  const [attendanceRecords, setAttendanceRecords] = useState(demoAttendanceRecords);
  const [monthlyClasswork, setMonthlyClasswork] = useState(demoMonthlyClasswork);
  const [homeworkRecords, setHomeworkRecords] = useState(() =>
    createHomeworkRecords(demoClasses, demoStudents),
  );
  const [announcements, setAnnouncements] = useState<Announcement[]>(loadAnnouncements);
  const [studentBilling, setStudentBilling] = useState(() => createStudentBilling(demoStudents));
  const [teacherTerms, setTeacherTerms] = useState(() => createTeacherPaymentTerms(demoTeachers));
  const [lessonEarnings, setLessonEarnings] = useState(() =>
    createLessonEarnings(demoClasses, demoTeachers, createTeacherPaymentTerms(demoTeachers)),
  );
  const [selectedClassId, setSelectedClassId] = useState(demoClasses[0].id);
  const [classTab, setClassTab] = useState("overview");
  useEffect(() => {
    loadStaffData()
      .then((data) => {
        if (!data) return;
        setClasses(data.classes);
        setStudents(data.students);
        setTeachers(data.teachers);
        setAttendanceRecords(data.attendanceRecords);
        setMonthlyClasswork(data.monthlyClasswork);
        const loadedTerms = createTeacherPaymentTerms(data.teachers);
        setHomeworkRecords(createHomeworkRecords(data.classes, data.students));
        setStudentBilling(createStudentBilling(data.students));
        setTeacherTerms(loadedTerms);
        setLessonEarnings(createLessonEarnings(data.classes, data.teachers, loadedTerms));
      })
      .catch((error) => toast.error("Could not load portal data", { description: error.message }));
  }, []);
  useEffect(() => {
    const generated = createHomeworkRecords(classes, students);
    setHomeworkRecords((current) =>
      generated.map((record) => current.find((item) => item.id === record.id) ?? record),
    );
  }, [classes, students]);
  const nav = useMemo(
    () =>
      role === "admin"
        ? [
            ...baseNav.slice(0, 2),
            { id: "students", label: "Students", icon: Users },
            { id: "teachers", label: "Teachers", icon: ShieldCheck },
            ...baseNav.slice(2),
          ]
        : baseNav,
    [role],
  );
  const visibleClasses = useMemo(
    () => (role === "admin" ? classes : classes.filter((item) => item.teacher === user?.name)),
    [classes, role, user?.name],
  );
  const visibleClassIds = useMemo(
    () => new Set(visibleClasses.map((item) => item.id)),
    [visibleClasses],
  );
  const visibleStudents = useMemo(
    () =>
      role === "admin" ? students : students.filter((item) => visibleClassIds.has(item.classId)),
    [role, students, visibleClassIds],
  );
  const visibleAttendanceRecords = useMemo(
    () =>
      role === "admin"
        ? attendanceRecords
        : attendanceRecords.filter((item) => visibleClassIds.has(item.classId)),
    [attendanceRecords, role, visibleClassIds],
  );
  const createClass = async (value: Omit<ClassRecord, "id" | "students" | "teacher">) => {
    const result = await createClassRecord(value, user!.id);
    setClasses((items) => [
      ...items,
      { ...value, id: result.id, students: 0, teacher: user!.name },
    ]);
  };
  const editClass = async (
    item: ClassRecord,
    value: Omit<ClassRecord, "id" | "students" | "teacher">,
  ) => {
    const updated = { ...item, ...value };
    await updateClassRecord(updated, user!.id);
    setClasses((items) => items.map((current) => (current.id === item.id ? updated : current)));
  };
  const openClass = (item: ClassRecord, tab = "overview") => {
    setSelectedClassId(item.id);
    setClassTab(tab);
    setActive("class");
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
    studentId: string,
    month: string,
    score: number,
  ) => {
    await saveMonthlyClasswork(classId, studentId, month, score, user!.id);
    setMonthlyClasswork((records) => [
      ...records.filter(
        (record) =>
          !(record.classId === classId && record.studentId === studentId && record.month === month),
      ),
      { classId, studentId, month, score },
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
    setStudentBilling((items) => [
      ...items,
      {
        studentId: result.id,
        lessonPrice: 33,
        discountPercent: 0,
        paidThrough: new Date().toISOString().slice(0, 10),
        status: "due_soon",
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
    setTeacherTerms((items) => [
      ...items,
      {
        teacherId: result.id,
        ratePerLesson: 45,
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
      classId?: string;
      status?: StudentRecord["status"];
    },
  ) => {
    const email = value.email ?? item.email;
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email,
      status: value.status ?? item.status,
    });
    setStudents((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email,
              classId: value.classId ?? current.classId,
              level:
                classes.find((classRecord) => classRecord.id === value.classId)?.level ??
                current.level,
              status: value.status ?? current.status,
            }
          : current,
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
  const changeHomework = (recordIds: string[], status: HomeworkStatus) => {
    const targets = new Set(recordIds);
    setHomeworkRecords((records) =>
      records.map((record) => (targets.has(record.id) ? { ...record, status } : record)),
    );
  };
  const publishAnnouncement = (announcement: Announcement) => {
    setAnnouncements((items) => {
      const next = [announcement, ...items];
      storeAnnouncements(next);
      return next;
    });
  };
  const updateTeacherTerms = (nextTerms: TeacherPaymentTerms) => {
    setTeacherTerms((items) =>
      items.map((item) => (item.teacherId === nextTerms.teacherId ? nextTerms : item)),
    );
    setLessonEarnings((items) =>
      items.map((item) =>
        item.teacherId === nextTerms.teacherId
          ? {
              ...item,
              amount:
                item.status === "cancelled"
                  ? 0
                  : Math.round(nextTerms.ratePerLesson * (item.durationMinutes / 60) * 100) / 100,
            }
          : item,
      ),
    );
  };
  const updateStudentBilling = (nextBilling: StudentBilling) => {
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
  const content =
    active === "overview" ? (
      <Overview
        role={role}
        students={visibleStudents}
        classes={visibleClasses}
        teachers={teachers}
        pendingPayment={lessonEarnings
          .filter((earning) => {
            if (earning.status !== "earned") return false;
            if (role === "admin") return true;
            const teacher = teachers.find((item) => item.name === user?.name);
            return earning.teacherId === teacher?.id;
          })
          .reduce((sum, earning) => sum + earning.amount, 0)}
        attendanceRecords={visibleAttendanceRecords}
        homeworkRecords={homeworkRecords.filter((record) => visibleClassIds.has(record.classId))}
        classworkRecords={monthlyClasswork}
        announcements={announcements}
        navigate={setActive}
        openClass={openClass}
      />
    ) : active === "classes" ? (
      <ClassesView
        role={role}
        classes={visibleClasses}
        onCreate={createClass}
        onOpen={openClass}
        onUpdate={editClass}
      />
    ) : active === "students" && role === "admin" ? (
      <StudentsView
        role={role}
        students={visibleStudents}
        classes={visibleClasses}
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
        teachers={teachers}
        students={students}
        terms={teacherTerms}
        earnings={lessonEarnings}
        billing={studentBilling}
        onUpdateTeacherTerms={updateTeacherTerms}
        onUpdateStudentBilling={updateStudentBilling}
      />
    ) : active === "class" ? (
      <ClassWorkspace
        role={role}
        classRecord={
          visibleClasses.find((item) => item.id === selectedClassId) ?? visibleClasses[0]
        }
        students={visibleStudents}
        attendanceRecords={visibleAttendanceRecords}
        classworkRecords={monthlyClasswork}
        homeworkRecords={homeworkRecords}
        tab={classTab}
        onTab={setClassTab}
        onUpdate={(value) =>
          editClass(
            visibleClasses.find((item) => item.id === selectedClassId) ?? visibleClasses[0],
            value,
          )
        }
        onSaveAttendance={saveLessonAttendance}
        onSaveClasswork={(studentId, month, score) =>
          saveClassworkScore(selectedClassId, studentId, month, score)
        }
        onHomeworkChange={changeHomework}
        manageStudents={() => setActive("students")}
        onEditStudent={editStudent}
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
