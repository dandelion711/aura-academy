import { useId, useState, type FormEvent } from "react";
import { Archive, Eye, Pencil, Power, PowerOff, Search, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import { currencyDigits, formatCurrencyAmount } from "@/lib/course-platform/currencies";
import { studentBalanceTotals } from "@/lib/course-platform/student-balances";
import type { ClassRecord, StudentRecord, TeacherRecord } from "@/lib/portal-data";
import { isInactiveStudent } from "@/lib/student-status";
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
  GlassButton,
  GlassDialog,
  GlassInput,
  GlassModal,
  GlassSearchField,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { PaginatedDataSection } from "./ExpandableDataSection";
import { ShowInactiveToggle } from "./ShowInactiveToggle";
import { fieldClass, PageHeader } from "./StaffPortalPrimitives";
import { StudentLoginLinkDialog, TeacherLoginLinkDialog } from "./StudentLoginLinkDialog";
import { useStudentGlass } from "./StudentPortalShared";
import { StudentView } from "./StudentView";

function AccountDialog({
  role,
  initial,
  onSave,
}: {
  role: "student" | "teacher";
  initial?: StudentRecord | TeacherRecord;
  onSave: (value: { name: string; email: string; password: string }) => Promise<void>;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();
  const fieldId = useId();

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
        initial
          ? tr("{value0} updated", { value0: role === "student" ? "Student" : "Teacher" })
          : tr("Account created"),
        initial ? undefined : { description: tr("Login details are ready to share.") },
      );
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not save account")));
    } finally {
      setSaving(false);
    }
  };

  if (glass) {
    return (
      <>
        {initial ? (
          <GlassButton
            type="button"
            size="md"
            className="min-h-11 min-w-11"
            aria-label={tr("Edit {value0}", { value0: initial.name })}
            icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setOpen(true)}
          />
        ) : (
          <GlassButton
            type="button"
            variant="filled"
            size="lg"
            className="min-h-11 rounded-full"
            icon={<UserPlus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setOpen(true)}
          >
            {tr(role === "student" ? "Add student" : "Add teacher")}
          </GlassButton>
        )}
        {open && (
          <GlassModal
            open
            onOpenChange={(next) => !saving && setOpen(next)}
            role="dialog"
            size="lg"
            dismissible={!saving}
            className="aura-glass-overlay-modal"
          >
            <GlassModal.Header>
              <GlassModal.Title>
                {initial
                  ? tr("Edit {value0}", { value0: role })
                  : tr("Create {value0} account", { value0: role })}
              </GlassModal.Title>
              <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={saving} />
            </GlassModal.Header>
            <GlassModal.Body className="aura-overlay-body">
              {!initial && (
                <p className="aura-overlay-description">
                  {tr("After creating the account, add the {value0} inside each cohort.", {
                    value0: role,
                  })}
                </p>
              )}
              <form onSubmit={submit} className="grid gap-4">
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-name`} className="aura-overlay-label">
                    {tr("Full name")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-name`}
                    name="name"
                    required
                    size="lg"
                    defaultValue={initial?.name ?? ""}
                    className="aura-overlay-input"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-email`} className="aura-overlay-label">
                    {tr("Email address")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-email`}
                    name="email"
                    type="email"
                    required
                    size="lg"
                    defaultValue={initial?.email ?? ""}
                    className="aura-overlay-input"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-password`} className="aura-overlay-label">
                    {initial ? tr("New password (optional)") : tr("Temporary password")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-password`}
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    required={!initial}
                    minLength={8}
                    size="lg"
                    placeholder={
                      initial
                        ? tr("Leave blank to keep current password")
                        : tr("At least 8 characters")
                    }
                    className="aura-overlay-input"
                  />
                  {!initial && (
                    <p className="aura-overlay-hint">
                      {tr("The {value0} should change this after signing in.", { value0: role })}
                    </p>
                  )}
                </div>
                <GlassButton
                  type="submit"
                  variant="filled"
                  size="lg"
                  loading={saving}
                  disabled={saving}
                  className="mt-2 min-h-11 w-full justify-center"
                >
                  {saving ? tr("Saving…") : initial ? tr("Save changes") : tr("Create account")}
                </GlassButton>
              </form>
            </GlassModal.Body>
          </GlassModal>
        )}
      </>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {initial ? (
          <Button variant="ghost" size="icon" className="rounded-xl">
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button className="rounded-full bg-[#173c5a]">
            <UserPlus className="mr-1 h-4 w-4" />{" "}
            {tr(role === "student" ? "Add student" : "Add teacher")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {initial
              ? tr("Edit {value0}", { value0: role })
              : tr("Create {value0} account", { value0: role })}
          </DialogTitle>
          {!initial && (
            <DialogDescription>
              {tr("After creating the account, add the {value0} inside each cohort.", {
                value0: role,
              })}
            </DialogDescription>
          )}
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>{tr("Full name")}</Label>
            <Input name="name" required defaultValue={initial?.name} className={fieldClass} />
          </div>
          <div className="space-y-2">
            <Label>{tr("Email address")}</Label>
            <Input
              name="email"
              type="email"
              required
              defaultValue={initial?.email}
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>{initial ? tr("New password (optional)") : tr("Temporary password")}</Label>
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              required={!initial}
              minLength={8}
              placeholder={
                initial ? tr("Leave blank to keep current password") : tr("At least 8 characters")
              }
              className={fieldClass}
            />
            {!initial && (
              <p className="text-[11px] text-slate-400">
                {tr("The {value0} should change this after signing in.", { value0: role })}
              </p>
            )}
          </div>
          <Button disabled={saving} className="mt-2 h-11 rounded-xl bg-[#173c5a]">
            {saving ? tr("Saving…") : initial ? tr("Save changes") : tr("Create account")}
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
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [saving, setSaving] = useState(false);
  const action = active ? tr("Deactivate") : tr("Activate");

  const toggle = async () => {
    setSaving(true);
    try {
      await onToggle();
      toast.success(tr(active ? "{name} deactivated" : "{name} activated", { name }));
    } catch (error) {
      toast.error(
        tr(
          error instanceof Error
            ? error.message
            : active
              ? "Could not deactivate account"
              : "Could not activate account",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  if (glass) {
    return (
      <GlassButton
        type="button"
        size="md"
        variant="glass"
        tint={active ? undefined : "#047857"}
        disabled={saving}
        loading={saving}
        onClick={toggle}
        aria-label={`${action} ${name}`}
        className="min-h-11"
        icon={
          active ? (
            <PowerOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Power className="h-4 w-4" aria-hidden="true" />
          )
        }
      >
        {saving ? tr("Saving…") : action}
      </GlassButton>
    );
  }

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
      {saving ? tr("Saving…") : action}
    </Button>
  );
}

function DeleteStudentButton({ name, onDelete }: { name: string; onDelete: () => Promise<void> }) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = async (event?: React.MouseEvent<HTMLButtonElement>) => {
    event?.preventDefault();
    setDeleting(true);
    try {
      await onDelete();
      setOpen(false);
      toast.success(tr("{value0} deleted", { value0: "Student" }), {
        description: tr("{value0}’s login and student records were permanently deleted.", {
          value0: name,
        }),
      });
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not delete account")));
    } finally {
      setDeleting(false);
    }
  };

  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          size="md"
          destructive
          disabled={deleting}
          aria-label={tr("Delete {value0}", { value0: name })}
          className="min-h-11 min-w-11"
          icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setOpen(true)}
        />
        {open && (
          <GlassDialog
            open
            onOpenChange={(next) => !deleting && setOpen(next)}
            role="alertdialog"
            dismissible={!deleting}
            className="aura-glass-overlay-dialog"
            title={tr("Permanently delete {name}?", { name })}
            description={`${tr(
              "This removes the student's login, cohort memberships, billing, attendance, homework, and performance records.",
            )} ${tr("This action cannot be undone.")}`}
            actions={
              <>
                <GlassButton
                  type="button"
                  size="md"
                  disabled={deleting}
                  className="min-h-11"
                  onClick={() => setOpen(false)}
                >
                  {tr("Keep account")}
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="filled"
                  destructive
                  size="md"
                  loading={deleting}
                  disabled={deleting}
                  className="min-h-11"
                  onClick={() => void remove()}
                >
                  {deleting ? tr("Deleting…") : tr("Delete permanently")}
                </GlassButton>
              </>
            }
          />
        )}
      </>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleting && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={tr("Delete {value0}", { value0: name })}
          className="rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-700"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-[24px] sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-2xl font-normal">
            {tr("Permanently delete {name}?", { name })}
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            {tr(
              "This removes the student's login, cohort memberships, billing, attendance, homework, and performance records.",
            )}{" "}
            {tr("This action cannot be undone.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>{tr("Keep account")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={deleting}
            onClick={remove}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            {deleting ? tr("Deleting…") : tr("Delete permanently")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ArchiveTeacherButton({
  name,
  onArchive,
}: {
  name: string;
  onArchive: () => Promise<void>;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [open, setOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const archive = async (event?: React.MouseEvent<HTMLButtonElement>) => {
    event?.preventDefault();
    setArchiving(true);
    try {
      await onArchive();
      setOpen(false);
      toast.success(tr("Teacher archived"), {
        description: tr("{value0} can no longer sign in, and past records remain intact.", {
          value0: name,
        }),
      });
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not archive teacher")));
    } finally {
      setArchiving(false);
    }
  };

  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          size="md"
          disabled={archiving}
          aria-label={tr("Archive {value0}", { value0: name })}
          className="min-h-11 min-w-11"
          icon={<Archive className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setOpen(true)}
        />
        {open && (
          <GlassDialog
            open
            onOpenChange={(next) => !archiving && setOpen(next)}
            role="alertdialog"
            dismissible={!archiving}
            className="aura-glass-overlay-dialog"
            title={tr("Archive {value0}?", { value0: name })}
            description={tr(
              "This disables the teacher's sign-in and hides them from active lists. Past lessons, cohort records, and payment history stay intact.",
            )}
            actions={
              <>
                <GlassButton
                  type="button"
                  size="md"
                  disabled={archiving}
                  className="min-h-11"
                  onClick={() => setOpen(false)}
                >
                  {tr("Keep account")}
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="filled"
                  tint="#b45309"
                  size="md"
                  loading={archiving}
                  disabled={archiving}
                  className="min-h-11"
                  onClick={() => void archive()}
                >
                  {archiving ? tr("Archiving…") : tr("Archive teacher")}
                </GlassButton>
              </>
            }
          />
        )}
      </>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !archiving && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={tr("Archive {value0}", { value0: name })}
          className="rounded-xl text-slate-400 hover:bg-amber-50 hover:text-amber-700"
        >
          <Archive className="h-4 w-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-[24px] sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif text-2xl font-normal">
            {tr("Archive {value0}?", { value0: name })}
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            {tr(
              "This disables the teacher's sign-in and hides them from active lists. Past lessons, cohort records, and payment history stay intact.",
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={archiving}>{tr("Keep account")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={archiving}
            onClick={archive}
            className="bg-amber-600 text-white hover:bg-amber-700"
          >
            {archiving ? tr("Archiving…") : tr("Archive teacher")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function StudentsView({
  role,
  students,
  classes,
  courseSnapshot,
  onCreate,
  onEdit,
  onDelete,
}: {
  role: "teacher" | "admin";
  students: StudentRecord[];
  classes: ClassRecord[];
  courseSnapshot: CoursePortalSnapshot | null;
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
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const [query, setQuery] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedStudent = students.find((student) => student.id === selectedId);
  usePortalDetail(
    selectedStudent ? tr("Student view · {name}", { name: selectedStudent.name }) : undefined,
    () => setSelectedId(null),
  );

  const filtered = students.filter((item) => {
    if (!showInactive && isInactiveStudent(item.status)) return false;
    const cohortNames = item.cohortIds
      .map((id) => classes.find((classRecord) => classRecord.id === id)?.name ?? "")
      .join(" ");
    if (cohortId && !item.cohortIds.includes(cohortId)) return false;
    return `${item.name} ${item.email} ${cohortNames}`.toLowerCase().includes(query.toLowerCase());
  });
  if (selectedStudent)
    return (
      <StudentView
        key={selectedStudent.id}
        student={selectedStudent}
        snapshot={courseSnapshot}
        onClose={() => setSelectedId(null)}
      />
    );
  return (
    <>
      <PageHeader
        eyebrow={tr("People")}
        title={tr(role === "teacher" ? "My students" : "Students")}
        body={
          role === "admin"
            ? tr("Cohort membership is managed inside each cohort.")
            : tr("View students in your cohorts. Edit accounts and enrollments in My cohorts.")
        }
        action={role === "admin" ? <AccountDialog role="student" onSave={onCreate} /> : undefined}
      />
      <PaginatedDataSection
        title={tr("Student records")}
        description={
          role === "admin"
            ? tr(
                "Current balance includes prepaid tuition across all cohorts in the same currency. Amounts cover priced tuition only.",
              )
            : undefined
        }
        total={filtered.length}
        initialCount={5}
        emptyLabel="No students match this search"
        controls={
          <div className="flex flex-wrap gap-3">
            {glass ? (
              <>
                <GlassSearchField
                  role="textbox"
                  clearable
                  size="lg"
                  value={query}
                  onValueChange={setQuery}
                  aria-label={tr(role === "teacher" ? "Search your students" : "Search students")}
                  placeholder={tr(role === "teacher" ? "Search your students" : "Search students")}
                  className="min-w-0 flex-1 basis-56"
                />
                <GlassClassSelect
                  label={tr("Filter students by cohort")}
                  value={cohortId}
                  onValueChange={setCohortId}
                  size="lg"
                  className="w-full sm:w-auto sm:max-w-xs"
                  options={[
                    { value: "", label: tr("All cohorts") },
                    ...classes.map((cohort) => ({ value: cohort.id, label: cohort.name })),
                  ]}
                />
              </>
            ) : (
              <>
                <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl bg-slate-50 px-4">
                  <Search className="h-4 w-4 text-slate-400" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    aria-label={tr(role === "teacher" ? "Search your students" : "Search students")}
                    placeholder={tr(
                      role === "teacher" ? "Search your students" : "Search students",
                    )}
                    className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
                  />
                </div>
                <select
                  aria-label={tr("Filter students by cohort")}
                  value={cohortId}
                  onChange={(event) => setCohortId(event.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm sm:w-auto sm:max-w-xs"
                >
                  <option value="">{tr("All cohorts")}</option>
                  {classes.map((cohort) => (
                    <option key={cohort.id} value={cohort.id}>
                      {cohort.name}
                    </option>
                  ))}
                </select>
              </>
            )}
            <ShowInactiveToggle
              records="students"
              checked={showInactive}
              onChange={setShowInactive}
            />
          </div>
        }
        renderContent={(visibleCount) => (
          <>
            <div className="overflow-x-auto">
              <table role="table" className="portal-roster-table w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="pb-3">{tr("Student")}</th>
                    <th className="pb-3">{tr("Cohorts")}</th>
                    {role === "admin" && <th className="pb-3">{tr("Current balance")}</th>}
                    {role === "admin" && <th className="pb-3">{tr("Paid through")}</th>}
                    <th className="pb-3">{tr("Status")}</th>
                    <th className="pb-3 text-right">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, visibleCount).map((student) => {
                    const balances = courseSnapshot
                      ? studentBalanceTotals(courseSnapshot.balances, student.id)
                      : undefined;
                    return (
                      <tr
                        data-record-reveal
                        role="row"
                        key={student.id}
                        className="border-b border-slate-100 last:border-0"
                      >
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
                        <td
                          role="cell"
                          data-label={tr("Cohorts")}
                          className="py-4 text-sm text-slate-600"
                        >
                          {student.cohortIds.length
                            ? student.cohortIds
                                .map((id) => classes.find((item) => item.id === id)?.name)
                                .filter(Boolean)
                                .join(", ")
                            : tr("Unassigned")}
                        </td>
                        {role === "admin" && (
                          <td
                            role="cell"
                            data-label={tr("Current balance")}
                            className="py-4 text-sm font-semibold tabular-nums text-slate-900"
                          >
                            {balances
                              ? balances.length
                                ? balances.map((balance) => (
                                    <span key={balance.currency} className="block">
                                      {formatCurrencyAmount(
                                        balance.amount / 10 ** currencyDigits(balance.currency),
                                        balance.currency,
                                        intlLocale,
                                      )}
                                    </span>
                                  ))
                                : tr("No billing activity yet.")
                              : tr("Billing information is unavailable.")}
                          </td>
                        )}
                        {role === "admin" && (
                          <td
                            role="cell"
                            data-label={tr("Paid through")}
                            className="py-4 text-sm text-slate-600"
                          >
                            {student.paidThrough}
                          </td>
                        )}
                        <td role="cell" data-label={tr("Status")} className="py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${student.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                          >
                            {student.status === "active" ? tr("Active") : tr("Inactive")}
                          </span>
                        </td>
                        <td role="cell" data-label={tr("Actions")} className="py-4 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {glass ? (
                              <GlassButton
                                type="button"
                                size="md"
                                className="min-h-11"
                                icon={<Eye aria-hidden="true" className="h-4 w-4" />}
                                aria-label={tr("View as {name}", { name: student.name })}
                                onClick={() => setSelectedId(student.id)}
                              >
                                {tr("Student view")}
                              </GlassButton>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                className="min-h-11 gap-2 rounded-xl"
                                aria-label={tr("View as {name}", { name: student.name })}
                                onClick={() => setSelectedId(student.id)}
                              >
                                <Eye aria-hidden="true" className="h-4 w-4" />
                                {tr("Student view")}
                              </Button>
                            )}
                            {role === "admin" && <StudentLoginLinkDialog student={student} />}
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
                            {role === "admin" && (
                              <AccountDialog
                                role="student"
                                initial={student}
                                onSave={(value) => onEdit(student, value)}
                              />
                            )}
                            {role === "admin" && (
                              <DeleteStudentButton
                                name={student.name}
                                onDelete={() => onDelete(student)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      />
    </>
  );
}

export function TeachersView({
  teachers,
  classes,
  onCreate,
  onEdit,
  onArchive,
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
  onArchive: (item: TeacherRecord) => Promise<void>;
}) {
  const { tr, count } = usePortalI18n();
  const glass = useStudentGlass();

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
      .map(({ classRecord, subject }) => `${classRecord.name} ${subject.name}`)
      .join(" ");
    return `${teacher.name} ${teacher.email} ${teacher.status} ${assignmentSearch}`
      .toLowerCase()
      .includes(query.toLowerCase());
  });
  return (
    <>
      <PageHeader
        eyebrow={tr("Administration")}
        title={tr("Teachers")}
        body={tr("Cohort and subject assignments are managed inside each cohort.")}
        action={<AccountDialog role="teacher" onSave={onCreate} />}
      />
      <PaginatedDataSection
        title={tr("Teacher records")}
        total={filtered.length}
        initialCount={5}
        emptyLabel="No teachers match this search"
        controls={
          glass ? (
            <GlassSearchField
              role="textbox"
              clearable
              size="lg"
              value={query}
              onValueChange={setQuery}
              aria-label={tr("Search teachers")}
              placeholder={tr("Search teachers")}
              className="w-full"
            />
          ) : (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={tr("Search teachers")}
                className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          )
        }
        renderContent={(visibleCount) => (
          <div className="grid gap-5 py-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.slice(0, visibleCount).map((teacher) => (
              <div
                data-record-reveal
                key={teacher.id}
                className={
                  glass
                    ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-5"
                    : "rounded-2xl border border-white bg-white/55 p-5"
                }
              >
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
                    <ArchiveTeacherButton
                      name={teacher.name}
                      onArchive={() => onArchive(teacher)}
                    />
                  </div>
                </div>
                <h2
                  className={
                    glass
                      ? "mt-5 font-serif text-xl text-[var(--lg-foreground)]"
                      : "mt-5 font-serif text-xl text-slate-900"
                  }
                >
                  {teacher.name}
                </h2>
                <p
                  className={
                    glass ? "mt-1 text-xs text-[var(--lg-muted)]" : "mt-1 text-xs text-slate-400"
                  }
                >
                  {teacher.email}
                </p>
                <div className="mt-4 min-h-20 space-y-2">
                  {assignmentsForTeacher(teacher.id).length ? (
                    assignmentsForTeacher(teacher.id)
                      .slice(0, 3)
                      .map(({ classRecord, subject, assignment }) => (
                        <div
                          key={assignment.id}
                          className={
                            glass
                              ? "rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] px-3 py-2"
                              : "rounded-xl bg-white/65 px-3 py-2"
                          }
                        >
                          <p
                            className={
                              glass
                                ? "truncate text-[10px] font-semibold uppercase tracking-wider text-[var(--lg-muted)]"
                                : "truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400"
                            }
                          >
                            {classRecord.name}
                          </p>
                          <p
                            className={
                              glass
                                ? "mt-1 text-sm text-[var(--lg-foreground)]"
                                : "mt-1 text-sm text-slate-700"
                            }
                          >
                            {subject.name}
                          </p>
                        </div>
                      ))
                  ) : (
                    <p
                      className={
                        glass
                          ? "rounded-xl bg-[var(--lg-within)] p-3 text-xs text-[var(--lg-muted)]"
                          : "rounded-xl bg-slate-50 p-3 text-xs text-slate-400"
                      }
                    >
                      {tr("No subject assignments yet")}
                    </p>
                  )}
                </div>
                <div className="mt-4">
                  <TeacherLoginLinkDialog teacher={teacher} />
                </div>
                <div
                  className={
                    glass
                      ? "mt-6 flex items-center justify-between border-t border-[var(--lg-separator)] pt-4"
                      : "mt-6 flex items-center justify-between border-t border-slate-100 pt-4"
                  }
                >
                  <span
                    className={glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-500"}
                  >
                    {count("cohorts", teacher.cohortIds.length)} ·{" "}
                    {count("subjects", assignmentsForTeacher(teacher.id).length)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${teacher.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                  >
                    {teacher.status === "active" ? tr("Active") : tr("Inactive")}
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
