import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Archive,
  ArrowLeft,
  ChevronRight,
  Eye,
  Pencil,
  Power,
  PowerOff,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { formatCourseMoney } from "@/lib/course-platform/portal-adapter";
import { followUpStudents, studentDirectory, teacherDirectory } from "@/lib/staff-directory";
import { StaffStudentProfile, TeacherProfile, type StaffRecords } from "./StaffProfiles";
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
  GlassSegmentedControl,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { ShowInactiveToggle } from "./ShowInactiveToggle";
import { fieldClass, PageHeader } from "./StaffPortalPrimitives";
import { StudentLoginLinkDialog, TeacherLoginLinkDialog } from "./StudentLoginLinkDialog";
import { useCompactViewport, useStudentGlass } from "./StudentPortalShared";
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
          <Button
            variant="ghost"
            size="icon"
            className="rounded-xl"
            aria-label={tr("Edit {value0}", { value0: initial.name })}
          >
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

type AccountInput = { name: string; email: string; password: string };
type AccountChange = {
  name: string;
  email: string;
  password?: string;
  status?: StudentRecord["status"];
};
type DirectoryProps = StaffRecords & {
  showTeachers: boolean;
  onScopeChange: (view: "teachers" | "students") => void;
  students: StudentRecord[];
  teachers: TeacherRecord[];
  classes: ClassRecord[];
  createStudent: (value: AccountInput) => Promise<void>;
  createTeacher: (value: AccountInput) => Promise<void>;
  editStudent: (student: StudentRecord, value: AccountChange) => Promise<void>;
  editTeacher: (teacher: TeacherRecord, value: AccountChange) => Promise<void>;
  deleteStudent: (student: StudentRecord) => Promise<void>;
  archiveTeacher: (teacher: TeacherRecord) => Promise<void>;
};

function Initials({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-sky-100 font-semibold text-sky-800 ${large ? "size-10 min-[360px]:size-14 min-[360px]:text-lg" : "size-10 text-xs"}`}
    >
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}

function DirectoryFilter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const glass = useStudentGlass();
  if (glass)
    return (
      <GlassClassSelect
        label={label}
        value={value}
        onValueChange={onChange}
        size="lg"
        className="w-full"
        options={options}
      />
    );
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-11 w-full rounded-xl border border-[var(--portal-line)] bg-white px-3"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function StaffPeopleDirectory(props: DirectoryProps) {
  const { role, students, teachers, classes, snapshot, onScopeChange } = props;
  const admin = role === "admin";
  const teaching = admin && props.showTeachers;
  const { tr, count, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const compact = useCompactViewport(960);
  const [query, setQuery] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [review, setReview] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [limit, setLimit] = useState(25);
  const [preview, setPreview] = useState(false);
  const roster = useRef<HTMLDivElement>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const entries = useMemo(() => {
    const rows = teaching
      ? teacherDirectory(teachers, classes, snapshot)
      : studentDirectory(students, classes, admin ? snapshot?.balances : undefined);
    return rows.sort((a, b) =>
      a.person.name.localeCompare(b.person.name, intlLocale, { numeric: true }),
    );
  }, [teaching, teachers, classes, snapshot, students, admin, intlLocale]);
  const matching = useMemo(
    () =>
      followUpStudents(
        review,
        classes.filter((c) => !cohortId || c.id === cohortId),
        props.attendance,
        props.homework,
        Date.now(),
      ),
    [review, cohortId, classes, props.attendance, props.homework],
  );
  const term = query.trim().toLowerCase();
  const filtered = entries.filter(
    (entry) =>
      (teaching || showInactive || !isInactiveStudent(entry.person.status)) &&
      (!cohortId || entry.cohorts.some((c) => c.id === cohortId)) &&
      (!matching || matching.has(entry.person.id)) &&
      (review !== "unassigned" || !entry.cohorts.length) &&
      (review !== "due" ||
        (entry.kind === "student" &&
          entry.billing.some(
            (a) =>
              a.dueNow > 0 &&
              (!cohortId ||
                entry.cohorts.some((c) => c.id === cohortId && c.engineId === a.courseId)),
          ))) &&
      entry.search.includes(term),
  );
  const current =
    filtered.find((row) => row.person.id === selectedId) ?? (compact ? undefined : filtered[0]);
  const previewStudent =
    preview && current?.kind === "student" && current.person.id === selectedId
      ? current.person
      : undefined;
  function back() {
    const button = selectedButton.current;
    if (preview) setPreview(false);
    else setSelectedId("");
    requestAnimationFrame(() => {
      if (preview) heading.current?.focus();
      else button?.focus();
    });
  }
  usePortalDetail(
    previewStudent
      ? tr("Student view · {name}", { name: previewStudent.name })
      : compact
        ? current?.person.name
        : undefined,
    back,
  );
  function resetResults() {
    setSelectedId("");
    setLimit(25);
    roster.current?.scrollTo(0, 0);
  }
  const search = tr(
    teaching ? "Search teachers" : admin ? "Search students" : "Search your students",
  );
  const filter = tr(teaching ? "Filter teachers by cohort" : "Filter students by cohort");
  const options = [
    { value: "", label: tr("All cohorts") },
    ...classes.map((c) => ({ value: c.id, label: c.name })),
  ];
  const onSearch = (text: string) => {
    setQuery(text);
    resetResults();
  };
  const onFilter = (id: string) => {
    setCohortId(id);
    if (id && review === "unassigned") setReview("");
    resetResults();
  };
  const person = current?.person;
  const edit = async (value: AccountChange) => {
    if (!current) return;
    if (current.kind === "teacher") await props.editTeacher(current.person, value);
    else await props.editStudent(current.person, value);
  };
  const reviewOptions = [
    { value: "", label: tr("All students") },
    { value: "absent", label: tr("Absent in the last 30 days") },
    { value: "homework", label: tr("Homework to review · 30 days") },
    ...(admin
      ? [
          { value: "due", label: tr("Due now") },
          { value: "unassigned", label: tr("Unassigned") },
        ]
      : []),
  ];
  function onReview(value: string) {
    setReview(value);
    if (value === "unassigned") setCohortId("");
    resetResults();
  }
  if (previewStudent)
    return (
      <StudentView
        key={previewStudent.id}
        student={previewStudent}
        snapshot={snapshot}
        onClose={back}
      />
    );
  return (
    <div className="space-y-4 text-sm text-slate-900">
      {(!compact || !current) &&
        (glass ? (
          <PageHeader
            eyebrow={tr("Directory")}
            title={tr(admin ? "People" : "My students")}
            action={
              admin ? (
                <div className="flex flex-wrap items-center gap-2">
                  <GlassSegmentedControl
                    value={teaching ? "teachers" : "students"}
                    onValueChange={(value) => {
                      const scope = value as "students" | "teachers";
                      if ((scope === "teachers") !== teaching) onScopeChange(scope);
                    }}
                    aria-label={tr("Directory")}
                    items={[
                      { value: "students", label: tr("Students") },
                      { value: "teachers", label: tr("Teachers") },
                    ]}
                  />
                  <AccountDialog
                    role={teaching ? "teacher" : "student"}
                    onSave={teaching ? props.createTeacher : props.createStudent}
                  />
                </div>
              ) : undefined
            }
          />
        ) : (
          <div className="portal-card flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <h1 className="mr-auto font-serif text-3xl tracking-tight">
              {tr(admin ? "People" : "My students")}
            </h1>
            {admin && (
              <>
                <div className="order-last flex w-full flex-wrap rounded-2xl bg-slate-100 p-1 sm:order-none sm:w-auto">
                  {(["students", "teachers"] as const).map((scope) => {
                    const selected = (scope === "teachers") === teaching;
                    return (
                      <button
                        key={scope}
                        aria-pressed={selected}
                        onClick={() => {
                          if (!selected) onScopeChange(scope);
                        }}
                        className={`min-h-11 flex-1 rounded-xl px-4 font-medium ${selected ? "bg-white text-sky-800 shadow-sm" : "text-slate-600 hover:text-sky-700"}`}
                      >
                        {tr(scope === "students" ? "Students" : "Teachers")}
                      </button>
                    );
                  })}
                </div>
                <AccountDialog
                  role={teaching ? "teacher" : "student"}
                  onSave={teaching ? props.createTeacher : props.createStudent}
                />
              </>
            )}
          </div>
        ))}
      <div
        className={
          compact ? "" : "grid grid-cols-[minmax(16rem,32%)_minmax(0,1fr)] items-start gap-4"
        }
      >
        <section
          hidden={compact && !!current}
          aria-label={tr(teaching ? "Teacher records" : "Student records")}
          className="portal-card overflow-hidden"
        >
          <div className="space-y-2 p-4 pb-2">
            {glass ? (
              <GlassSearchField
                role="textbox"
                clearable
                size="lg"
                value={query}
                onValueChange={onSearch}
                aria-label={search}
                placeholder={search}
                className="w-full [&_input:focus-visible]:outline-none!"
              />
            ) : (
              <label className="flex min-h-11 items-center gap-2 rounded-xl bg-slate-50 px-3 focus-within:ring-2 focus-within:ring-sky-600">
                <Search aria-hidden className="size-4 shrink-0 text-slate-600" />
                <input
                  className="min-w-0 flex-1 bg-transparent outline-none"
                  aria-label={search}
                  placeholder={search}
                  value={query}
                  onChange={(e) => onSearch(e.target.value)}
                />
              </label>
            )}
            <DirectoryFilter
              label={filter}
              value={cohortId}
              onChange={onFilter}
              options={options}
            />
            {!teaching && (
              <DirectoryFilter
                label={tr("Filter student records")}
                value={review}
                onChange={onReview}
                options={reviewOptions}
              />
            )}
            {!teaching && (
              <ShowInactiveToggle
                records="students"
                checked={showInactive}
                onChange={(value) => {
                  setShowInactive(value);
                  resetResults();
                }}
              />
            )}
            <div className="flex min-h-8 items-center justify-between gap-2 text-xs font-medium text-slate-600">
              <span aria-live="polite">
                {count(teaching ? "teachers" : "students", filtered.length)}
              </span>
              {(term || cohortId || review || showInactive) &&
                (glass ? (
                  <GlassButton
                    type="button"
                    size="sm"
                    className="min-h-11"
                    onClick={() => {
                      onSearch("");
                      setCohortId("");
                      setReview("");
                      setShowInactive(false);
                    }}
                  >
                    {tr("Clear filters")}
                  </GlassButton>
                ) : (
                  <button
                    className="min-h-9 text-sky-700 hover:underline"
                    onClick={() => {
                      onSearch("");
                      setCohortId("");
                      setReview("");
                      setShowInactive(false);
                    }}
                  >
                    {tr("Clear filters")}
                  </button>
                ))}
            </div>
          </div>
          <div
            ref={roster}
            className={
              compact
                ? "p-2 pt-0"
                : "max-h-[max(23rem,calc(100dvh-30rem))] overflow-y-auto p-2 pt-0"
            }
          >
            {filtered.slice(0, limit).map((row) => {
              const { person: p, cohorts } = row;
              const selected = current?.person.id === p.id;
              return (
                <button
                  key={p.id}
                  ref={selected ? selectedButton : undefined}
                  aria-label={tr("Open profile for {name}", { name: p.name })}
                  title={p.email}
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedId(p.id);
                    requestAnimationFrame(() => {
                      heading.current?.focus({ preventScroll: true });
                      if (compact || (heading.current?.getBoundingClientRect().top ?? 0) < 60)
                        heading.current?.scrollIntoView({ block: "center" });
                    });
                  }}
                  className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left outline-offset-[-2px] active:bg-sky-100 ${selected ? "bg-sky-50 ring-1 ring-sky-600/40 ring-inset" : "hover:bg-slate-50"}`}
                >
                  <Initials name={p.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-slate-600">{p.email}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-600">
                      {cohorts[0]?.name ?? tr("Unassigned")}
                      {cohorts.length > 1 && ` +${cohorts.length - 1}`}
                    </span>
                    {p.status !== "active" && (
                      <span className="text-xs font-medium text-amber-800">{tr("Inactive")} </span>
                    )}
                    {row.kind === "student" &&
                      admin &&
                      row.totals.map((b) => (
                        <span
                          key={b.currency}
                          aria-label={tr("Current balance")}
                          className="mr-2 inline-block text-xs font-semibold text-sky-800 tabular-nums"
                        >
                          {formatCourseMoney(b.amount, b.currency, intlLocale)}
                        </span>
                      ))}
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-slate-500" />
                </button>
              );
            })}
            {filtered.length > limit &&
              (glass ? (
                <GlassButton
                  type="button"
                  size="md"
                  className="mt-2 min-h-11 w-full justify-center"
                  onClick={() => setLimit(limit + 25)}
                >
                  {tr("Show {count} more", { count: Math.min(25, filtered.length - limit) })}
                </GlassButton>
              ) : (
                <button
                  className="min-h-11 w-full text-sky-800 hover:underline"
                  onClick={() => setLimit(limit + 25)}
                >
                  {tr("Show {count} more", { count: Math.min(25, filtered.length - limit) })}
                </button>
              ))}
            {review === "homework" && props.homeworkError ? (
              <button
                className="min-h-11 px-4 text-sky-700 underline"
                onClick={props.retryHomework}
              >
                {tr("Retry homework")}
              </button>
            ) : review === "homework" && props.homeworkLoading ? (
              <p role="status" className="p-4">
                {tr("Loading homework…")}
              </p>
            ) : (
              !filtered.length && (
                <p className="p-4 text-slate-600">
                  {tr(teaching ? "No teachers match this search" : "No students match this search")}
                </p>
              )
            )}
          </div>
        </section>
        {current && person && (
          <section
            key={person.id}
            aria-label={person.name}
            className="portal-card min-w-0 p-4 [overflow-wrap:anywhere] sm:p-6"
          >
            {compact && !glass && (
              <button
                className="mb-2 flex min-h-11 items-center gap-2 font-medium text-sky-800"
                onClick={back}
              >
                <ArrowLeft aria-hidden className="size-4" />
                {tr(teaching ? "Back to teachers" : "Back to students")}
              </button>
            )}
            <div className="flex items-center gap-3">
              <Initials name={person.name} large />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3">
                  <h2
                    ref={heading}
                    tabIndex={-1}
                    className="font-serif text-2xl tracking-tight outline-none sm:text-3xl"
                  >
                    {person.name}
                  </h2>
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-medium ${person.status === "active" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
                  >
                    {tr(person.status === "active" ? "Active" : "Inactive")}
                  </span>
                </div>
                <a
                  className="text-slate-600 hover:underline max-[359px]:text-xs"
                  href={`mailto:${person.email}`}
                >
                  {person.email}
                </a>
              </div>
              {admin && <AccountDialog role={current.kind} initial={person} onSave={edit} />}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {current.kind === "student" &&
                (glass ? (
                  <GlassButton
                    type="button"
                    size="md"
                    className="min-h-11"
                    icon={<Eye aria-hidden className="size-4" />}
                    aria-label={tr("View as {name}", { name: person.name })}
                    onClick={() => {
                      setSelectedId(person.id);
                      setPreview(true);
                    }}
                  >
                    <span className={admin ? "max-[374px]:sr-only" : ""}>{tr("Student view")}</span>
                  </GlassButton>
                ) : (
                  <button
                    className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-[var(--portal-line)] px-4 font-medium hover:bg-slate-50 max-[374px]:px-3"
                    aria-label={tr("View as {name}", { name: person.name })}
                    onClick={() => {
                      setSelectedId(person.id);
                      setPreview(true);
                    }}
                  >
                    <Eye aria-hidden className="size-4" />
                    <span className={admin ? "max-[374px]:sr-only" : ""}>{tr("Student view")}</span>
                  </button>
                ))}
              {admin &&
                (current.kind === "student" ? (
                  <StudentLoginLinkDialog student={current.person} />
                ) : (
                  <TeacherLoginLinkDialog teacher={current.person} />
                ))}
            </div>
            {current.kind === "student" ? (
              <StaffStudentProfile entry={current} records={props} />
            ) : (
              <TeacherProfile entry={current} snapshot={snapshot} />
            )}
            {admin && (
              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[var(--portal-line)] pt-4">
                <AccountStatusButton
                  active={person.status === "active"}
                  name={person.name}
                  onToggle={() =>
                    edit({
                      name: person.name,
                      email: person.email,
                      status: person.status === "active" ? "paused" : "active",
                    })
                  }
                />
                {current.kind === "student" ? (
                  <DeleteStudentButton
                    name={person.name}
                    onDelete={() => props.deleteStudent(current.person)}
                  />
                ) : (
                  <ArchiveTeacherButton
                    name={person.name}
                    onArchive={() => props.archiveTeacher(current.person)}
                  />
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
