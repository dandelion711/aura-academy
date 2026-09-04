import { useMemo, useState, type FormEvent } from "react";
import {
  Banknote,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Pencil,
  ReceiptText,
} from "lucide-react";
import { toast } from "sonner";
import type { StudentRecord, TeacherRecord } from "@/lib/portal-data";
import type { LessonEarning, StudentBilling, TeacherPaymentTerms } from "@/lib/portal-workflows";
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

function inputDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function SummaryCard({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: typeof Banknote;
  tone: string;
}) {
  return (
    <Panel>
      <span className={`flex h-10 w-10 items-center justify-center rounded-2xl ${tone}`}>
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-5 text-3xl font-light text-slate-900">{value}</p>
      <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      <p className="mt-2 text-xs text-slate-400">{note}</p>
    </Panel>
  );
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

function LessonLedger({ earnings }: { earnings: LessonEarning[] }) {
  return (
    <Panel>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Lesson earnings</p>
          <p className="mt-1 text-xs text-slate-400">Each lesson and its calculated payout.</p>
        </div>
        <ReceiptText className="h-5 w-5 text-slate-300" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[650px] text-left">
          <thead>
            <tr className="border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <th className="pb-3">Lesson</th>
              <th className="pb-3">Date</th>
              <th className="pb-3">Duration</th>
              <th className="pb-3">Status</th>
              <th className="pb-3 text-right">Earned</th>
            </tr>
          </thead>
          <tbody>
            {earnings.map((earning) => (
              <tr key={earning.id} className="border-b border-slate-100 last:border-0">
                <td className="py-4 text-sm font-medium">{earning.className}</td>
                <td className="py-4 text-xs text-slate-500">{dateLabel(earning.startsAt)}</td>
                <td className="py-4 text-xs text-slate-500">{earning.durationMinutes} min</td>
                <td className="py-4">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${earning.status === "paid" ? "bg-emerald-100 text-emerald-700" : earning.status === "earned" ? "bg-amber-100 text-amber-700" : "bg-sky-100 text-sky-700"}`}
                  >
                    {earning.status}
                  </span>
                </td>
                <td className="py-4 text-right text-sm font-semibold">{money(earning.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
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
  const activeTeacherId =
    role === "teacher" ? (currentTeacherId ?? teachers[0]?.id) : selectedTeacherId;
  const activeTeacher = teachers.find((item) => item.id === activeTeacherId);
  const activeTerms = terms.find((item) => item.teacherId === activeTeacherId);
  const activeEarnings = earnings.filter((item) => item.teacherId === activeTeacherId);
  const totals = useMemo(
    () => ({
      earned: activeEarnings
        .filter((item) => item.status === "earned")
        .reduce((sum, item) => sum + item.amount, 0),
      paid: activeEarnings
        .filter((item) => item.status === "paid")
        .reduce((sum, item) => sum + item.amount, 0),
      lessons: activeEarnings.filter((item) => item.status !== "scheduled").length,
    }),
    [activeEarnings],
  );

  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {role === "admin" ? "Finance operations" : "Your compensation"}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {role === "admin" ? "Payments & billing" : "Pay & lesson earnings"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {role === "admin"
              ? "Manage student billing and teacher compensation from one auditable workspace."
              : "See your rate, next pay date, and the amount earned from every completed lesson."}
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
          {role === "admin" && (
            <Panel className="mb-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-sm font-semibold">Teacher account</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Choose a teacher to inspect or edit.
                  </p>
                </div>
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
              </div>
            </Panel>
          )}
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="Awaiting payout"
              value={money(totals.earned)}
              note={`Next pay date ${dateLabel(activeTerms.nextPayDate)}`}
              icon={Banknote}
              tone="bg-amber-100 text-amber-700"
            />
            <SummaryCard
              label="Already paid"
              value={money(totals.paid)}
              note="In the current ledger"
              icon={CheckCircle2}
              tone="bg-emerald-100 text-emerald-700"
            />
            <SummaryCard
              label="Lesson rate"
              value={`${money(activeTerms.ratePerLesson)}/hr`}
              note="90-minute lessons are prorated"
              icon={CircleDollarSign}
              tone="bg-sky-100 text-sky-700"
            />
            <SummaryCard
              label="Completed lessons"
              value={String(totals.lessons)}
              note={`${activeEarnings.reduce((sum, item) => sum + item.durationMinutes, 0) / 60} teaching hours`}
              icon={CalendarClock}
              tone="bg-violet-100 text-violet-700"
            />
          </div>
          <LessonLedger earnings={activeEarnings} />
        </>
      )}

      {role === "admin" && section === "student" && (
        <Panel>
          <div className="mb-5">
            <p className="text-sm font-semibold">Student billing accounts</p>
            <p className="mt-1 text-xs text-slate-400">
              Administrators control lesson prices, discounts, and paid-through dates.
            </p>
          </div>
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
                {students.map((student) => {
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
                          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${account.status === "current" ? "bg-emerald-100 text-emerald-700" : account.status === "due_soon" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}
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
        </Panel>
      )}
    </>
  );
}
