import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { toast } from "sonner";
import type { StudentRecord, TeacherRecord } from "@/lib/portal-data";
import type { LessonEarning, StudentBilling, TeacherPaymentTerms } from "@/lib/portal-workflows";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`portal-card rounded-[26px] p-5 sm:p-6 ${className}`}>{children}</div>;
}

function money(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not set";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(
    date,
  );
}

function dateKey(date: Date) {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function inputDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateKey(date);
}

function TeacherTermsDialog({
  teacher,
  terms,
  onSave,
}: {
  teacher: TeacherRecord;
  terms: TeacherPaymentTerms;
  onSave: (terms: TeacherPaymentTerms) => void;
}) {
  const [open, setOpen] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      ...terms,
      ratePerLesson: Number(form.get("ratePerLesson")),
      nextPayDate: String(form.get("nextPayDate")),
      status: String(form.get("status")) as TeacherPaymentTerms["status"],
    });
    setOpen(false);
    toast.success(`${teacher.name}’s payment terms updated`);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-full">
          <Pencil className="mr-1 h-3.5 w-3.5" /> Edit terms
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">Teacher payment</DialogTitle>
          <DialogDescription>
            Update {teacher.name}’s hourly lesson rate and next pay cycle.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 space-y-4">
          <div className="space-y-2">
            <Label>Rate per 60 minutes (USD)</Label>
            <Input
              name="ratePerLesson"
              type="number"
              min="0"
              step="0.01"
              required
              defaultValue={terms.ratePerLesson}
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>Next pay date</Label>
            <Input
              name="nextPayDate"
              type="date"
              required
              defaultValue={inputDate(terms.nextPayDate)}
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>Payment status</Label>
            <Select name="status" defaultValue={terms.status}>
              <SelectTrigger className={fieldClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="on_hold">On hold</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="h-11 w-full rounded-xl bg-[#173c5a]">
            Save payment terms
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StudentBillingDialog({
  student,
  billing,
  onSave,
}: {
  student: StudentRecord;
  billing: StudentBilling;
  onSave: (billing: StudentBilling) => void;
}) {
  const [open, setOpen] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({
      ...billing,
      lessonPrice: Number(form.get("lessonPrice")),
      discountPercent: Number(form.get("discountPercent")),
      paidThrough: String(form.get("paidThrough")),
      status: String(form.get("status")) as StudentBilling["status"],
    });
    setOpen(false);
    toast.success(`${student.name}’s billing updated`);
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-xl"
          aria-label={`Edit ${student.name} billing`}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">Student billing</DialogTitle>
          <DialogDescription>
            Edit lesson pricing and payment coverage for {student.name}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Lesson price</Label>
              <Input
                name="lessonPrice"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={billing.lessonPrice}
                className={fieldClass}
              />
            </div>
            <div className="space-y-2">
              <Label>Discount %</Label>
              <Input
                name="discountPercent"
                type="number"
                min="0"
                max="100"
                required
                defaultValue={billing.discountPercent}
                className={fieldClass}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Paid through</Label>
            <Input
              name="paidThrough"
              type="date"
              required
              defaultValue={inputDate(billing.paidThrough)}
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>Account status</Label>
            <Select name="status" defaultValue={billing.status}>
              <SelectTrigger className={fieldClass}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="current">Current</SelectItem>
                <SelectItem value="due_soon">Due soon</SelectItem>
                <SelectItem value="overdue">Overdue</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" className="h-11 w-full rounded-xl bg-[#173c5a]">
            Save billing
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type DayTone = "complete" | "partial" | "cancelled" | "scheduled";

function dayTone(records: LessonEarning[]): DayTone {
  if (records.every((item) => item.status === "cancelled")) return "cancelled";
  if (records.some((item) => item.status === "cancelled")) return "partial";
  if (records.every((item) => item.status === "scheduled")) return "scheduled";
  return "complete";
}

const calendarTone: Record<DayTone, string> = {
  complete: "bg-emerald-500 text-white shadow-sm",
  partial: "bg-amber-400 text-white shadow-sm",
  cancelled: "bg-red-500 text-white shadow-sm",
  scheduled: "border border-sky-200 bg-sky-50 text-sky-700",
};

function PaymentCalendar({
  month,
  onMonthChange,
  records,
  selectedDate,
  onDateSelect,
}: {
  month: Date;
  onMonthChange: (month: Date) => void;
  records: LessonEarning[];
  selectedDate: string | null;
  onDateSelect: (date: string) => void;
}) {
  const recordsByDate = useMemo(() => {
    const map = new Map<string, LessonEarning[]>();
    records.forEach((record) => {
      const key = record.startsAt.slice(0, 10);
      map.set(key, [...(map.get(key) ?? []), record]);
    });
    return map;
  }, [records]);
  const firstCell = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(firstCell);
    day.setDate(firstCell.getDate() + index);
    return day;
  });

  return (
    <Panel>
      <div className="mb-5 flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Previous month"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="rounded-xl bg-white/60"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="text-center">
          <p className="text-sm font-semibold text-slate-800">
            {month.toLocaleDateString("en", { month: "long", year: "numeric" })}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Select a teaching day</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Next month"
          onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="rounded-xl bg-white/60"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <span key={day} className="pb-2 text-[10px] font-semibold uppercase text-slate-400">
            {day}
          </span>
        ))}
        {days.map((day) => {
          const key = dateKey(day);
          const dayRecords = recordsByDate.get(key) ?? [];
          const tone = dayRecords.length ? dayTone(dayRecords) : null;
          const inMonth = day.getMonth() === month.getMonth();
          return (
            <button
              type="button"
              key={key}
              disabled={!dayRecords.length}
              onClick={() => onDateSelect(key)}
              aria-label={
                tone
                  ? `${day.toLocaleDateString("en", { month: "long", day: "numeric" })}, ${tone}`
                  : undefined
              }
              className={`relative mx-auto flex h-10 w-10 items-center justify-center rounded-xl text-xs transition ${
                tone
                  ? `${calendarTone[tone]} hover:-translate-y-0.5 ${selectedDate === key ? "ring-2 ring-[#173c5a] ring-offset-2" : ""}`
                  : inMonth
                    ? "text-slate-600"
                    : "text-slate-300"
              }`}
            >
              {day.getDate()}
              {dayRecords.length > 1 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-white bg-[#173c5a] px-0.5 text-[8px] text-white">
                  {dayRecords.length}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4">
        {[
          ["bg-emerald-500", "Completed"],
          ["bg-amber-400", "Some cancelled"],
          ["bg-red-500", "All cancelled"],
          ["bg-sky-100", "Scheduled"],
        ].map(([tone, label]) => (
          <span key={label} className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className={`h-2 w-2 rounded-full ${tone}`} /> {label}
          </span>
        ))}
      </div>
    </Panel>
  );
}

export function PaymentsWorkspace({
  role,
  currentTeacherId,
  teachers,
  students,
  terms,
  earnings,
  billing,
  onUpdateTeacherTerms,
  onUpdateStudentBilling,
}: {
  role: "teacher" | "admin";
  currentTeacherId?: string;
  teachers: TeacherRecord[];
  students: StudentRecord[];
  terms: TeacherPaymentTerms[];
  earnings: LessonEarning[];
  billing: StudentBilling[];
  onUpdateTeacherTerms: (terms: TeacherPaymentTerms) => void;
  onUpdateStudentBilling: (billing: StudentBilling) => void;
}) {
  const [section, setSection] = useState<"teacher" | "student">("teacher");
  const [selectedTeacherId, setSelectedTeacherId] = useState(
    currentTeacherId ?? teachers[0]?.id ?? "",
  );
  const [month, setMonth] = useState(() => {
    const latest = earnings[0] ? new Date(earnings[0].startsAt) : new Date();
    return new Date(latest.getFullYear(), latest.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activeTeacherId =
    role === "teacher" ? (currentTeacherId ?? teachers[0]?.id) : selectedTeacherId;
  const activeTeacher = teachers.find((item) => item.id === activeTeacherId);
  const activeTerms = terms.find((item) => item.teacherId === activeTeacherId);
  const monthRecords = earnings.filter((item) => {
    const date = new Date(item.startsAt);
    return (
      item.teacherId === activeTeacherId &&
      date.getFullYear() === month.getFullYear() &&
      date.getMonth() === month.getMonth()
    );
  });
  const selectedRecords = selectedDate
    ? monthRecords.filter((item) => item.startsAt.slice(0, 10) === selectedDate)
    : [];
  const classSummaries = useMemo(() => {
    const map = new Map<
      string,
      { classId: string; className: string; completed: number; cancelled: number; earned: number }
    >();
    monthRecords.forEach((record) => {
      const current = map.get(record.classId) ?? {
        classId: record.classId,
        className: record.className,
        completed: 0,
        cancelled: 0,
        earned: 0,
      };
      if (record.status === "cancelled") current.cancelled += 1;
      if (record.status === "earned" || record.status === "paid") {
        current.completed += 1;
        current.earned += record.amount;
      }
      map.set(record.classId, current);
    });
    return [...map.values()].sort((a, b) => b.earned - a.earned);
  }, [monthRecords]);
  const monthEarned = classSummaries.reduce((sum, item) => sum + item.earned, 0);
  const cancelledCount = classSummaries.reduce((sum, item) => sum + item.cancelled, 0);

  useEffect(() => setSelectedDate(null), [activeTeacherId, month]);

  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {role === "admin" ? "Finance operations" : "Your compensation"}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {role === "admin" ? "Payments & billing" : "Pay calendar"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Review completed and cancelled teaching days, then compare earnings by class for the
            selected month.
          </p>
        </div>
        {role === "admin" && (
          <div className="flex rounded-xl bg-white/55 p-1 shadow-sm">
            <button
              type="button"
              onClick={() => setSection("teacher")}
              className={`rounded-lg px-4 py-2 text-xs font-semibold ${section === "teacher" ? "bg-[#173c5a] text-white" : "text-slate-500"}`}
            >
              Teacher payments
            </button>
            <button
              type="button"
              onClick={() => setSection("student")}
              className={`rounded-lg px-4 py-2 text-xs font-semibold ${section === "student" ? "bg-[#173c5a] text-white" : "text-slate-500"}`}
            >
              Student billing
            </button>
          </div>
        )}
      </div>

      {(role === "teacher" || section === "teacher") && activeTeacher && activeTerms && (
        <>
          <Panel className="mb-5">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              {role === "admin" ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
                    <SelectTrigger className={`${fieldClass} min-w-64`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {teachers.map((teacher) => (
                        <SelectItem key={teacher.id} value={teacher.id}>
                          {teacher.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <TeacherTermsDialog
                    teacher={activeTeacher}
                    terms={activeTerms}
                    onSave={onUpdateTeacherTerms}
                  />
                </div>
              ) : (
                <div>
                  <p className="text-sm font-semibold">{activeTeacher.name}</p>
                  <p className="mt-1 text-xs text-slate-400">{activeTeacher.specialty}</p>
                </div>
              )}
              <div className="grid grid-cols-3 gap-x-6 gap-y-3">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">
                    Month earned
                  </p>
                  <p className="mt-1 text-lg font-semibold text-slate-800">{money(monthEarned)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Cancelled</p>
                  <p className="mt-1 text-lg font-semibold text-slate-800">{cancelledCount}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Rate</p>
                  <p className="mt-1 text-lg font-semibold text-slate-800">
                    {money(activeTerms.ratePerLesson)}/hr
                  </p>
                </div>
              </div>
            </div>
          </Panel>

          <div className="mb-5 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
            <PaymentCalendar
              month={month}
              onMonthChange={setMonth}
              records={monthRecords}
              selectedDate={selectedDate}
              onDateSelect={setSelectedDate}
            />
            <Panel>
              {selectedDate ? (
                <>
                  <p className="text-sm font-semibold">{dateLabel(selectedDate)}</p>
                  <p className="mt-1 text-xs text-slate-400">Day details</p>
                  <div className="mt-5 space-y-3">
                    {selectedRecords.map((record) => (
                      <div key={record.id} className="rounded-2xl bg-white/65 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium">{record.className}</p>
                            <p className="mt-1 text-xs text-slate-400">
                              {new Date(record.startsAt).toLocaleTimeString("en", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              · {record.durationMinutes} min
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${
                              record.status === "cancelled"
                                ? "bg-red-100 text-red-700"
                                : record.status === "scheduled"
                                  ? "bg-sky-100 text-sky-700"
                                  : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {record.status === "earned" || record.status === "paid"
                              ? "completed"
                              : record.status}
                          </span>
                        </div>
                        <p className="mt-4 text-sm font-semibold text-slate-800">
                          {record.status === "cancelled" ? "$0.00" : money(record.amount)}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex min-h-72 flex-col items-center justify-center text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
                    <CalendarDays className="h-5 w-5" />
                  </span>
                  <p className="mt-4 text-sm font-semibold">Choose a calendar day</p>
                  <p className="mt-2 max-w-56 text-xs leading-5 text-slate-400">
                    Classes, times, cancellation state, and earnings for that day will appear here.
                  </p>
                </div>
              )}
            </Panel>
          </div>

          <ExpandableDataSection
            title="Earnings by class"
            description={`${month.toLocaleDateString("en", { month: "long", year: "numeric" })} summary`}
            total={classSummaries.length}
            initialCount={4}
            renderContent={(visibleCount) => (
              <div>
                {classSummaries.slice(0, visibleCount).map((summary) => (
                  <div
                    key={summary.classId}
                    className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-slate-100 py-4 last:border-0"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-800">{summary.className}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {summary.completed} completed · {summary.cancelled} cancelled
                      </p>
                    </div>
                    <p className="text-base font-semibold text-slate-900">
                      {money(summary.earned)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          />
        </>
      )}

      {role === "admin" && section === "student" && (
        <ExpandableDataSection
          title="Student billing accounts"
          description="Pricing, discounts, and coverage dates"
          total={students.length}
          initialCount={5}
          renderContent={(visibleCount) => (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="pb-3">Student</th>
                    <th className="pb-3">Lesson price</th>
                    <th className="pb-3">Discount</th>
                    <th className="pb-3">Paid through</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3 text-right">Edit</th>
                  </tr>
                </thead>
                <tbody>
                  {students.slice(0, visibleCount).map((student) => {
                    const account = billing.find((item) => item.studentId === student.id);
                    if (!account) return null;
                    return (
                      <tr key={student.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-4">
                          <p className="text-sm font-medium">{student.name}</p>
                          <p className="mt-0.5 text-xs text-slate-400">{student.email}</p>
                        </td>
                        <td className="py-4 text-sm">{money(account.lessonPrice)}</td>
                        <td className="py-4 text-sm text-slate-500">{account.discountPercent}%</td>
                        <td className="py-4 text-sm text-slate-500">
                          {dateLabel(account.paidThrough)}
                        </td>
                        <td className="py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${
                              account.status === "current"
                                ? "bg-emerald-100 text-emerald-700"
                                : account.status === "due_soon"
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-red-100 text-red-700"
                            }`}
                          >
                            {account.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-4 text-right">
                          <StudentBillingDialog
                            student={student}
                            billing={account}
                            onSave={onUpdateStudentBilling}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        />
      )}
    </>
  );
}
