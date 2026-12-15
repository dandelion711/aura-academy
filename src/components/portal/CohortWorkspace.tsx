import { isInactiveCohort } from "@/lib/cohort-status";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { ShowInactiveToggle } from "./ShowInactiveToggle";
import { isInactiveStudent } from "@/lib/student-status";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { StudentLoginLinkDialog } from "./StudentLoginLinkDialog";
import { formatDisplayDate } from "@/lib/date-time";
import { CohortSchedule } from "./CohortSchedule";
import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  CircleDashed,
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
  GlassButton,
  GlassDialog,
  GlassInput,
  GlassModal,
  GlassSearchField,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  classScheduleSlots,
  type ClassRecord,
  type CohortSubject,
  type StudentRecord,
  type TeacherRecord,
  type TeachingAssignment,
} from "@/lib/portal-data";
import type { CohortDetailsInput } from "@/lib/portal-api";
import { useStudentGlass } from "./StudentPortalShared";

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

function CohortPanel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`portal-card rounded-[22px] p-5 sm:p-6 ${className}`}>{children}</section>
  );
}

function statusClass(status: ClassRecord["status"]) {
  if (status === "active") return "bg-emerald-100 text-emerald-700";
  if (status === "finished") return "bg-sky-100 text-sky-800";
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
      done: cohort.hasSchedulePlan ?? classScheduleSlots(cohort).length > 0,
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
        name: String(form.get("name") ?? "").trim(),
        term: String(form.get("term") ?? "").trim(),
        language: String(form.get("language") ?? tr("English")).trim(),
        level: String(form.get("level") ?? "").trim(),
        color: String(form.get("color") ?? "#74a9d8"),
        status: initial?.status ?? "draft",
      });
      setOpen(false);
      toast.success(initial ? tr("Cohort details updated") : tr("Draft cohort created"));
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not save cohort")));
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
            className="min-h-11"
            icon={<Pencil className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setOpen(true)}
          >
            {tr("Edit details")}
          </GlassButton>
        ) : (
          <GlassButton
            type="button"
            variant="filled"
            size="lg"
            className="min-h-11"
            icon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setOpen(true)}
          >
            {tr("New cohort")}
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
                {initial ? tr("Edit cohort") : tr("Create a cohort")}
              </GlassModal.Title>
              <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={saving} />
            </GlassModal.Header>
            <GlassModal.Body className="aura-overlay-body">
              <form onSubmit={submit} className="grid gap-4">
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-name`} className="aura-overlay-label">
                    {tr("Cohort name")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-name`}
                    name="name"
                    required
                    size="lg"
                    defaultValue={initial?.name ?? ""}
                    placeholder={tr("English B1 · Autumn")}
                    className="aura-overlay-input"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-term`} className="aura-overlay-label">
                    {tr("Term")}{" "}
                    <span className="font-normal text-[var(--lg-muted)]">{tr("(optional)")}</span>
                  </label>
                  <GlassInput
                    id={`${fieldId}-term`}
                    name="term"
                    size="lg"
                    defaultValue={initial?.term ?? ""}
                    placeholder={tr("Autumn 2026")}
                    className="aura-overlay-input"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <label htmlFor={`${fieldId}-language`} className="aura-overlay-label">
                      {tr("Language")}
                    </label>
                    <GlassInput
                      id={`${fieldId}-language`}
                      name="language"
                      size="lg"
                      defaultValue={initial?.language ?? "English"}
                      className="aura-overlay-input"
                    />
                  </div>
                  <div className="space-y-2">
                    <label htmlFor={`${fieldId}-level`} className="aura-overlay-label">
                      {tr("Level")}
                    </label>
                    <GlassInput
                      id={`${fieldId}-level`}
                      name="level"
                      size="lg"
                      defaultValue={initial?.level ?? ""}
                      placeholder="B1"
                      className="aura-overlay-input"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-color`} className="aura-overlay-label">
                    {tr("Cohort color")}
                  </label>
                  <input
                    id={`${fieldId}-color`}
                    name="color"
                    type="color"
                    defaultValue={initial?.color ?? "#74a9d8"}
                    className="h-11 w-full cursor-pointer rounded-xl border border-[var(--lg-field-outline)] bg-[var(--lg-field-glass)] p-1.5"
                  />
                </div>
                <GlassButton
                  type="submit"
                  variant="filled"
                  size="lg"
                  loading={saving}
                  disabled={saving}
                  className="mt-2 min-h-11 w-full justify-center"
                >
                  {saving ? tr("Saving…") : initial ? tr("Save details") : tr("Create cohort")}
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
        {trigger ?? (
          <Button className="rounded-full bg-[#173c5a]">
            <Plus className="mr-1 h-4 w-4" /> {tr("New cohort")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {initial ? tr("Edit cohort") : tr("Create a cohort")}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>{tr("Cohort name")}</Label>
            <Input
              name="name"
              required
              defaultValue={initial?.name}
              placeholder={tr("English B1 · Autumn")}
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>
              {tr("Term")} <span className="font-normal text-slate-400">{tr("(optional)")}</span>
            </Label>
            <Input
              name="term"
              defaultValue={initial?.term}
              placeholder={tr("Autumn 2026")}
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{tr("Language")}</Label>
              <Input
                name="language"
                defaultValue={initial?.language ?? "English"}
                className={fieldClass}
              />
            </div>
            <div className="space-y-2">
              <Label>{tr("Level")}</Label>
              <Input
                name="level"
                defaultValue={initial?.level}
                placeholder="B1"
                className={fieldClass}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>{tr("Cohort color")}</Label>
            <Input
              name="color"
              type="color"
              defaultValue={initial?.color ?? "#74a9d8"}
              className={`${fieldClass} p-2`}
            />
          </div>
          <Button disabled={saving} className="mt-2 h-11 rounded-xl bg-[#173c5a]">
            {saving ? tr("Saving…") : initial ? tr("Save details") : tr("Create cohort")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CohortsView({
  role,
  canManage = role === "admin",
  classes,
  teachers,
  onCreate,
  onSetup,
  onOpen,
}: {
  role: "teacher" | "admin";
  canManage?: boolean;
  classes: ClassRecord[];
  teachers: TeacherRecord[];
  onCreate: (value: CohortDetailsInput) => Promise<void>;
  onSetup?: () => void;
  onOpen: (item: ClassRecord) => void;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(4);
  const [showInactive, setShowInactive] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const ordered = classes
    .filter((cohort) => {
      if (!showInactive && isInactiveCohort(cohort.status)) return false;
      if (!normalizedQuery) return true;
      const teacherNames = cohort.teacherIds
        .map((id) => teachers.find((teacher) => teacher.id === id)?.name ?? "")
        .join(" ");
      const subjectNames = cohort.subjects.map((subject) => subject.name).join(" ");
      return `${cohort.name} ${cohort.language} ${cohort.level} ${cohort.term} ${subjectNames} ${teacherNames}`
        .toLowerCase()
        .includes(normalizedQuery);
    })
    .sort((a, b) => {
      const rank = { active: 0, draft: 1, finished: 2, archived: 3 };
      return rank[a.status] - rank[b.status] || a.name.localeCompare(b.name);
    });
  return (
    <>
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="portal-page-heading">
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {tr("Teaching structure")}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {canManage || role === "admin" ? tr("Cohorts") : tr("Your cohorts")}
          </h1>
        </div>
        {canManage &&
          (onSetup ? (
            glass ? (
              <GlassButton
                type="button"
                variant="filled"
                size="lg"
                className="min-h-11"
                icon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={onSetup}
              >
                {tr("New cohort")}
              </GlassButton>
            ) : (
              <Button className="rounded-full bg-[#173c5a]" onClick={onSetup}>
                <Plus className="mr-1 h-4 w-4" />
                {tr("New cohort")}
              </Button>
            )
          ) : (
            <CohortDetailsDialog onSave={onCreate} />
          ))}
      </div>
      <CohortPanel>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {glass ? (
            <GlassSearchField
              role="textbox"
              clearable
              size="lg"
              value={query}
              onValueChange={(value) => {
                setQuery(value);
                setVisibleCount(4);
              }}
              aria-label={tr("Search cohorts…")}
              placeholder={tr("Search cohorts…")}
              className="min-w-0 flex-1 basis-56 sm:max-w-sm"
            />
          ) : (
            <span />
          )}
          <ShowInactiveToggle
            records="cohorts"
            checked={showInactive}
            onChange={(checked) => {
              setShowInactive(checked);
              setVisibleCount(4);
            }}
          />
        </div>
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
                className={
                  glass
                    ? "surface-hover group rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-5 text-left hover:bg-[var(--lg-within-active)]"
                    : "surface-hover group rounded-2xl border border-white bg-white/55 p-5 text-left hover:bg-white"
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="h-12 w-3 rounded-full"
                    style={{ backgroundColor: cohort.color }}
                  />
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${statusClass(cohort.status)}`}
                  >
                    {tr(cohort.status)}
                  </span>
                </div>
                <p
                  className={
                    glass
                      ? "mt-6 text-xs font-medium uppercase tracking-wider text-[var(--lg-muted)]"
                      : "mt-6 text-xs font-medium uppercase tracking-wider text-slate-400"
                  }
                >
                  {[cohort.language, cohort.level, cohort.term].filter(Boolean).join(" · ") ||
                    tr("Draft cohort")}
                </p>
                <h2
                  className={
                    glass
                      ? "mt-2 font-serif text-2xl text-[var(--lg-foreground)]"
                      : "mt-2 font-serif text-2xl text-slate-900"
                  }
                >
                  {cohort.name}
                </h2>
                <p
                  className={
                    glass
                      ? "mt-3 line-clamp-2 min-h-10 text-sm text-[var(--lg-muted)]"
                      : "mt-3 line-clamp-2 min-h-10 text-sm text-slate-500"
                  }
                >
                  {cohort.subjects.length
                    ? cohort.subjects.map((subject) => subject.name).join(" · ")
                    : tr("No subjects yet")}
                </p>
                <p className="mt-3 truncate text-xs text-sky-700">
                  {teacherNames.length ? teacherNames.join(", ") : tr("No teachers yet")}
                </p>
                <div
                  className={
                    glass
                      ? "mt-6 grid grid-cols-3 gap-2 border-t border-[var(--lg-separator)] pt-4 text-center"
                      : "mt-6 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center"
                  }
                >
                  <span>
                    <strong
                      className={
                        glass
                          ? "block text-base text-[var(--lg-foreground)]"
                          : "block text-base text-slate-800"
                      }
                    >
                      {cohort.studentIds.length}
                    </strong>
                    <small
                      className={
                        glass ? "text-[10px] text-[var(--lg-muted)]" : "text-[10px] text-slate-400"
                      }
                    >
                      {tr("Students")}
                    </small>
                  </span>
                  <span>
                    <strong
                      className={
                        glass
                          ? "block text-base text-[var(--lg-foreground)]"
                          : "block text-base text-slate-800"
                      }
                    >
                      {cohort.teacherIds.length}
                    </strong>
                    <small
                      className={
                        glass ? "text-[10px] text-[var(--lg-muted)]" : "text-[10px] text-slate-400"
                      }
                    >
                      {tr("Teachers")}
                    </small>
                  </span>
                  <span>
                    <strong
                      className={
                        glass
                          ? "block text-base text-[var(--lg-foreground)]"
                          : "block text-base text-slate-800"
                      }
                    >
                      {cohort.subjects.length}
                    </strong>
                    <small
                      className={
                        glass ? "text-[10px] text-[var(--lg-muted)]" : "text-[10px] text-slate-400"
                      }
                    >
                      {tr("Subjects")}
                    </small>
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className={glass ? "text-[var(--lg-muted)]" : "text-slate-400"}>
                    {completed}/{readiness.length} {tr("setup steps")}
                  </span>
                  <span className="font-semibold text-sky-700">
                    {tr("Open")} <ChevronRight className="inline h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        {!ordered.length && (
          <div className="py-14 text-center">
            <GraduationCap className="mx-auto h-9 w-9 text-slate-300" />
            <p
              className={
                glass
                  ? "mt-3 text-sm font-medium text-[var(--lg-foreground)]"
                  : "mt-3 text-sm font-medium text-slate-700"
              }
            >
              {tr(
                normalizedQuery
                  ? "No cohorts match this view."
                  : classes.length
                    ? "No active cohorts."
                    : "No cohorts yet",
              )}
            </p>
            {normalizedQuery ? (
              <GlassButton
                type="button"
                size="sm"
                className="mt-3 min-h-11"
                onClick={() => setQuery("")}
              >
                {tr("Clear search")}
              </GlassButton>
            ) : (
              <p
                className={
                  glass ? "mt-1 text-xs text-[var(--lg-muted)]" : "mt-1 text-xs text-slate-400"
                }
              >
                {tr(
                  classes.length
                    ? "Turn on Show inactive cohorts to see finished and archived cohorts."
                    : "Create one to start building the teaching structure.",
                )}
              </p>
            )}
          </div>
        )}
        {visibleCount < ordered.length && (
          <div
            className={
              glass
                ? "mt-5 border-t border-[var(--lg-separator)] pt-4 text-center"
                : "mt-5 border-t border-slate-100 pt-4 text-center"
            }
          >
            {glass ? (
              <GlassButton
                type="button"
                size="md"
                className="min-h-11"
                onClick={() => setVisibleCount((count) => count + 4)}
              >
                {tr("Show {count} more", { count: ordered.length - visibleCount })}
              </GlassButton>
            ) : (
              <Button
                variant="outline"
                onClick={() => setVisibleCount((count) => count + 4)}
                className="rounded-full bg-white/70"
              >
                {tr("Show {count} more", { count: ordered.length - visibleCount })}
              </Button>
            )}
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
        id: crypto.randomUUID(),
        name: String(form.get("name") ?? "").trim(),
        color: String(form.get("color") ?? "#74a9d8"),
        assignments: [],
        scheduleSlots: [],
      });
      setOpen(false);
      toast.success(tr("Subject added"));
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not add subject")));
    } finally {
      setSaving(false);
    }
  };

  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          variant="filled"
          size="md"
          className="min-h-11"
          icon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setOpen(true)}
        >
          {tr("Add subject")}
        </GlassButton>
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
              <GlassModal.Title>{tr("Add a subject")}</GlassModal.Title>
              <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={saving} />
            </GlassModal.Header>
            <GlassModal.Body className="aura-overlay-body">
              <form onSubmit={submit} className="grid gap-4">
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-subject-name`} className="aura-overlay-label">
                    {tr("Subject name")}
                  </label>
                  <GlassInput
                    id={`${fieldId}-subject-name`}
                    name="name"
                    required
                    size="lg"
                    placeholder={tr("Academic writing")}
                    className="aura-overlay-input"
                  />
                </div>
                <div className="space-y-2">
                  <label htmlFor={`${fieldId}-subject-color`} className="aura-overlay-label">
                    {tr("Color")}
                  </label>
                  <input
                    id={`${fieldId}-subject-color`}
                    name="color"
                    type="color"
                    defaultValue="#74a9d8"
                    className="h-11 w-full cursor-pointer rounded-xl border border-[var(--lg-field-outline)] bg-[var(--lg-field-glass)] p-1.5"
                  />
                </div>
                <GlassButton
                  type="submit"
                  variant="filled"
                  size="lg"
                  loading={saving}
                  disabled={saving}
                  className="min-h-11 w-full justify-center"
                >
                  {saving ? tr("Adding…") : tr("Add subject")}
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
        {trigger ?? (
          <Button className="rounded-full bg-[#173c5a]">
            <Plus className="mr-1 h-4 w-4" /> {tr("Add subject")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {tr("Add a subject")}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>{tr("Subject name")}</Label>
            <Input
              name="name"
              required
              placeholder={tr("Academic writing")}
              className={fieldClass}
            />
          </div>
          <div className="space-y-2">
            <Label>{tr("Color")}</Label>
            <Input
              name="color"
              type="color"
              defaultValue="#74a9d8"
              className={`${fieldClass} p-2`}
            />
          </div>
          <Button disabled={saving} className="h-11 rounded-xl bg-[#173c5a]">
            {saving ? tr("Adding…") : tr("Add subject")}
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
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [teacherId, setTeacherId] = useState("");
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
    const chosenId = glass ? teacherId : String(form.get("teacherId") ?? "");
    if (!chosenId) return toast.error(tr("Choose a teacher"));
    setSaving(true);
    try {
      await onSave({
        id: crypto.randomUUID(),
        teacherId: chosenId,
        hourlyRate: 0,
        status: "active",
      });
      setTeacherId("");
      setOpen(false);
      toast.success(tr("Teacher assigned to subject"));
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not assign teacher")));
    } finally {
      setSaving(false);
    }
  };

  if (glass) {
    return (
      <>
        <GlassButton
          type="button"
          size="sm"
          disabled={!available.length}
          className="min-h-11"
          icon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => {
            setTeacherId(available[0]?.id ?? "");
            setOpen(true);
          }}
        >
          {tr("Assign teacher")}
        </GlassButton>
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
              <GlassModal.Title>{tr("Assign teacher")}</GlassModal.Title>
              <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={saving} />
            </GlassModal.Header>
            <GlassModal.Body className="aura-overlay-body">
              <p className="aura-overlay-description">
                {tr(
                  "Assign a teacher to {subject}. Cohort payment rates are managed in Payments & billing.",
                  { subject: subject.name },
                )}
              </p>
              <form onSubmit={submit} className="grid gap-4">
                <div className="space-y-2">
                  <span className="aura-overlay-label">{tr("Teacher")}</span>
                  <GlassClassSelect
                    label={tr("Teacher")}
                    size="lg"
                    value={teacherId}
                    onValueChange={setTeacherId}
                    placeholder={tr("Choose a cohort teacher")}
                    options={available.map((teacher) => ({
                      value: teacher.id,
                      label: teacher.name,
                    }))}
                  />
                </div>
                <GlassButton
                  type="submit"
                  variant="filled"
                  size="lg"
                  loading={saving}
                  disabled={saving}
                  className="min-h-11 w-full justify-center"
                >
                  {saving ? tr("Assigning…") : tr("Assign teacher")}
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
        <Button
          variant="outline"
          size="sm"
          disabled={!available.length}
          className="rounded-full bg-white/60"
        >
          <UserPlus className="mr-1 h-3.5 w-3.5" /> {tr("Assign teacher")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={tr("Close")} className="rounded-[24px] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl font-normal">
            {" "}
            {tr("Assign teacher")}
          </DialogTitle>
          <DialogDescription>
            {tr(
              "Assign a teacher to {subject}. Cohort payment rates are managed in Payments & billing.",
              { subject: subject.name },
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="mt-3 grid gap-4">
          <div className="space-y-2">
            <Label>{tr("Teacher")}</Label>
            <Select name="teacherId" required>
              <SelectTrigger className={fieldClass}>
                <SelectValue placeholder={tr("Choose a cohort teacher")} />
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
          <Button disabled={saving} className="h-11 rounded-xl bg-[#173c5a]">
            {saving ? tr("Assigning…") : tr("Assign teacher")}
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
  const { tr, number } = usePortalI18n();
  const glass = useStudentGlass();

  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(5);
  const [busyId, setBusyId] = useState("");
  const [showInactiveStudents, setShowInactiveStudents] = useState(false);
  const filtered = useMemo(
    () =>
      people.filter(
        (person) =>
          (kind !== "students" || showInactiveStudents || !isInactiveStudent(person.status)) &&
          (canManage || memberIds.includes(person.id)) &&
          `${person.name} ${person.email}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [people, query, kind, showInactiveStudents, canManage, memberIds],
  );
  return (
    <CohortPanel>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">
            {tr(kind === "students" ? "Students" : "Teachers")}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {
              people.filter(
                (person) =>
                  memberIds.includes(person.id) &&
                  (kind !== "students" ||
                    showInactiveStudents ||
                    !isInactiveStudent(person.status)),
              ).length
            }{" "}
            {tr("in this cohort")}
          </p>
        </div>
        <Users className="h-5 w-5 text-slate-300" />
      </div>
      {canManage &&
        (glass ? (
          <div className="mt-4">
            <GlassSearchField
              role="textbox"
              clearable
              size="lg"
              value={query}
              onValueChange={(value) => {
                setQuery(value);
                setVisibleCount(5);
              }}
              aria-label={tr(kind === "students" ? "Search students" : "Search teachers")}
              placeholder={tr(kind === "students" ? "Search students" : "Search teachers")}
              className="w-full"
            />
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 px-3">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisibleCount(5);
              }}
              placeholder={tr(kind === "students" ? "Search students" : "Search teachers")}
              className="h-10 w-full bg-transparent text-sm outline-none"
            />
          </div>
        ))}
      {kind === "students" && (
        <ShowInactiveToggle
          records="students"
          checked={showInactiveStudents}
          onChange={(checked) => {
            setShowInactiveStudents(checked);
            setVisibleCount(5);
          }}
        />
      )}
      <div className="mt-3 space-y-2">
        {filtered.slice(0, canManage ? visibleCount : filtered.length).map((person) => {
          const member = memberIds.includes(person.id);
          if (!canManage && !member) return null;
          return (
            <div
              key={person.id}
              className={
                glass
                  ? "flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3"
                  : `flex flex-wrap items-center gap-3 rounded-2xl p-3 ${member ? "bg-white/75" : "bg-slate-50/70"}`
              }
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
                <span
                  className={
                    glass
                      ? "block truncate text-sm font-medium text-[var(--lg-foreground)]"
                      : "block truncate text-sm font-medium text-slate-700"
                  }
                >
                  {person.name}
                </span>
                <span
                  className={
                    glass
                      ? "block truncate text-xs text-[var(--lg-muted)]"
                      : "block truncate text-xs text-slate-400"
                  }
                >
                  {person.email}
                </span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {canManage && member && kind === "students" && (
                  <StudentLoginLinkDialog student={person} />
                )}
                {canManage &&
                  (glass ? (
                    <GlassButton
                      type="button"
                      size="sm"
                      destructive={member}
                      variant="glass"
                      loading={busyId === person.id}
                      disabled={busyId === person.id || person.status !== "active"}
                      className="min-h-11"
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
                            tr(
                              error instanceof Error
                                ? error.message
                                : "Could not update membership",
                            ),
                          );
                        } finally {
                          setBusyId("");
                        }
                      }}
                    >
                      {busyId === person.id ? tr("Saving…") : member ? tr("Remove") : tr("Add")}
                    </GlassButton>
                  ) : (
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
                            tr(
                              error instanceof Error
                                ? error.message
                                : "Could not update membership",
                            ),
                          );
                        } finally {
                          setBusyId("");
                        }
                      }}
                      className={`rounded-full ${member ? "text-red-600" : "bg-white text-sky-700"}`}
                    >
                      {busyId === person.id ? tr("Saving…") : member ? tr("Remove") : tr("Add")}
                    </Button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
      {canManage && visibleCount < filtered.length && (
        <div
          className={
            glass
              ? "mt-4 border-t border-[var(--lg-separator)] pt-4 text-center"
              : "mt-4 border-t border-slate-100 pt-4 text-center"
          }
        >
          {glass ? (
            <GlassButton
              type="button"
              size="sm"
              className="min-h-11"
              onClick={() => setVisibleCount((count) => count + 5)}
            >
              {tr("Show {count} more", { count: number(filtered.length - visibleCount) })}
            </GlassButton>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setVisibleCount((count) => count + 5)}
              className="rounded-full text-sky-700"
            >
              {tr("Show {count} more", { count: number(filtered.length - visibleCount) })}
            </Button>
          )}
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
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const date = (value: string) => formatDisplayDate(value, intlLocale);

  const [startsOn, setStartsOn] = useState(cohort.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(cohort.endsOn ?? "");
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!startsOn || !endsOn || endsOn < startsOn) {
      toast.error(tr("Choose an end date on or after the start date"));
      return;
    }
    setSaving(true);
    try {
      await onSave(startsOn, endsOn);
      toast.success(tr("Cohort dates and scheduled lessons updated"));
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not update cohort dates")));
    } finally {
      setSaving(false);
    }
  };
  return (
    <section
      className={
        glass
          ? "mb-6 border-b border-[var(--lg-separator)] pb-6"
          : "mb-6 border-b border-slate-200 pb-6"
      }
    >
      <h2 className="font-semibold">{tr("Cohort dates")}</h2>
      {cohort.regularEndsOn && cohort.regularEndsOn !== cohort.endsOn && (
        <p className="mt-2 text-sm text-sky-800">
          {tr("Regular teaching ends")} {date(cohort.regularEndsOn)}
          {tr(". Replacement lessons extend the cohort through")}{" "}
          {cohort.endsOn ? date(cohort.endsOn) : ""}.
        </p>
      )}
      {canManage ? (
        <form onSubmit={submit} className="mt-3 space-y-3">
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div className="space-y-2">
              <Label htmlFor="cohort-start">{tr("Start date")}</Label>
              {glass ? (
                <GlassInput
                  id="cohort-start"
                  type="date"
                  required
                  size="lg"
                  value={startsOn}
                  disabled={saving}
                  onValueChange={setStartsOn}
                />
              ) : (
                <Input
                  id="cohort-start"
                  type="date"
                  required
                  value={startsOn}
                  disabled={saving}
                  onChange={(event) => setStartsOn(event.target.value)}
                />
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="cohort-end">{tr("End date")}</Label>
              {glass ? (
                <GlassInput
                  id="cohort-end"
                  type="date"
                  required
                  size="lg"
                  min={startsOn}
                  value={endsOn}
                  disabled={saving}
                  onValueChange={setEndsOn}
                />
              ) : (
                <Input
                  id="cohort-end"
                  type="date"
                  required
                  min={startsOn}
                  value={endsOn}
                  disabled={saving}
                  onChange={(event) => setEndsOn(event.target.value)}
                />
              )}
            </div>
            {glass ? (
              <GlassButton
                type="submit"
                variant="filled"
                size="lg"
                loading={saving}
                disabled={saving}
                className="min-h-11"
              >
                {saving ? tr("Updating lessons…") : tr("Save dates")}
              </GlassButton>
            ) : (
              <Button type="submit" disabled={saving} className="h-10 rounded-xl bg-[#173c5a]">
                {saving ? tr("Updating lessons…") : tr("Save dates")}
              </Button>
            )}
          </div>
          <p className={glass ? "text-sm text-[var(--lg-muted)]" : "text-sm text-slate-500"}>
            {tr(
              "Dates are inclusive. Changing them updates upcoming lessons and keeps past lesson history.",
            )}
          </p>
        </form>
      ) : (
        <p
          className={glass ? "mt-2 text-sm text-[var(--lg-muted)]" : "mt-2 text-sm text-slate-600"}
        >
          {cohort.startsOn ? date(cohort.startsOn) : tr("Start date not set")} →{" "}
          {cohort.endsOn ? date(cohort.endsOn) : tr("End date not set")}
        </p>
      )}
    </section>
  );
}

export function CohortWorkspace({
  role,
  canManage = role === "admin",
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
  onScheduleChanged,
  attendance,
  homework,
  performance,
  schedule,
}: {
  role: "teacher" | "admin";
  canManage?: boolean;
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
  onScheduleChanged: () => void;
  attendance: ReactNode;
  homework: ReactNode;
  performance: ReactNode;
  schedule?: ReactNode;
}) {
  const { tr, count, scheduleLabel } = usePortalI18n();
  const glass = useStudentGlass();
  const [removeSubjectTarget, setRemoveSubjectTarget] = useState<CohortSubject | null>(null);
  const [removeAssignmentTarget, setRemoveAssignmentTarget] = useState<{
    subjectId: string;
    assignment: TeachingAssignment;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  usePortalDetail(cohort.name, onBack);
  const readiness = cohortReadiness(cohort);
  const readyToActivate = readiness.every((item) => item.done);
  const teacherName = (id: string) =>
    teachers.find((teacher) => teacher.id === id)?.name ?? tr("Unknown teacher");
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
      {glass ? (
        <GlassButton
          type="button"
          size="sm"
          className="mb-4 min-h-11"
          icon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onBack}
        >
          {tr("Back to cohorts")}
        </GlassButton>
      ) : (
        <button
          type="button"
          onClick={onBack}
          className="mb-4 flex items-center gap-1 text-xs font-semibold text-sky-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {tr("Back to cohorts")}
        </button>
      )}
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="portal-page-heading">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
              {cohort.language || tr("Cohort")}
              {cohort.level ? ` · ${cohort.level}` : ""}
            </p>
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${statusClass(cohort.status)}`}
            >
              {tr(cohort.status)}
            </span>
          </div>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {cohort.name}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {cohort.engineId ? "" : `${cohort.term || tr("Term not set")} · `}
            {scheduleLabel(cohort)}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <CohortDetailsDialog
              initial={cohort}
              onSave={onUpdateDetails}
              trigger={
                <Button variant="outline" className="rounded-full bg-white/60">
                  <Pencil className="mr-1 h-4 w-4" /> {tr("Edit details")}
                </Button>
              }
            />
            {!isInactiveCohort(cohort.status) &&
              (glass ? (
                <GlassButton
                  type="button"
                  variant={cohort.status === "active" ? "glass" : "filled"}
                  size="md"
                  className="min-h-11"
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
                >
                  {cohort.status === "active" ? tr("Return to draft") : tr("Activate cohort")}
                </GlassButton>
              ) : (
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
                  {cohort.status === "active" ? tr("Return to draft") : tr("Activate cohort")}
                </Button>
              ))}
            {role === "admin" &&
              ["active", "finished"].includes(cohort.status) &&
              (glass ? (
                <GlassButton
                  type="button"
                  size="md"
                  className="min-h-11"
                  onClick={() =>
                    onUpdateDetails({
                      name: cohort.name,
                      term: cohort.term,
                      language: cohort.language,
                      level: cohort.level,
                      color: cohort.color,
                      status: cohort.status === "finished" ? "active" : "finished",
                    })
                  }
                >
                  {tr(cohort.status === "finished" ? "Reopen cohort" : "Mark as finished")}
                </GlassButton>
              ) : (
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() =>
                    onUpdateDetails({
                      name: cohort.name,
                      term: cohort.term,
                      language: cohort.language,
                      level: cohort.level,
                      color: cohort.color,
                      status: cohort.status === "finished" ? "active" : "finished",
                    })
                  }
                >
                  {tr(cohort.status === "finished" ? "Reopen cohort" : "Mark as finished")}
                </Button>
              ))}
          </div>
        )}
      </div>
      {glass ? (
        <nav
          aria-label={tr("Cohort workspace")}
          className="aura-glass-tab-strip mb-5 inline-flex max-w-full flex-wrap items-center gap-1"
        >
          {tabs.map((item) => {
            const active = tab === item;
            return (
              <button
                type="button"
                key={item}
                aria-pressed={active}
                data-active={active ? "true" : undefined}
                onClick={() => onTab(item)}
                className="aura-glass-tab-pill min-h-11 shrink-0 text-sm font-semibold capitalize"
              >
                {item}
              </button>
            );
          })}
        </nav>
      ) : (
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
      )}
      {tab === "overview" && (
        <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
          <CohortPanel>
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold">
                  {canManage ? tr("Cohort setup") : tr("Cohort workspace")}
                </p>
              </div>
              <span
                className={
                  glass
                    ? "rounded-full border border-[var(--lg-separator)] bg-[var(--lg-within)] px-2.5 py-1 text-[10px] font-semibold text-[var(--lg-muted)]"
                    : "rounded-full bg-white/80 px-2.5 py-1 text-[10px] font-semibold text-slate-500"
                }
              >
                {readiness.filter((item) => item.done).length}/{readiness.length}
              </span>
            </div>
            <div className="mt-5 space-y-2">
              {readiness.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => onTab(item.tab)}
                  className={
                    glass
                      ? "surface-hover flex w-full items-center gap-3 rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3 text-left hover:bg-[var(--lg-within-active)]"
                      : "surface-hover flex w-full items-center gap-3 rounded-2xl bg-white/65 p-3 text-left hover:bg-white"
                  }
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
                  <span
                    className={
                      glass
                        ? "flex-1 text-sm font-medium text-[var(--lg-foreground)]"
                        : "flex-1 text-sm font-medium text-slate-700"
                    }
                  >
                    {canManage
                      ? item.label
                      : {
                          students: tr("Students"),
                          teachers: tr("Teaching team"),
                          subjects: tr("Subjects"),
                          assignments: tr("Subject teachers"),
                          schedule: tr("Class schedule"),
                        }[item.id]}
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                </button>
              ))}
            </div>
            {canManage && cohort.status === "draft" && (
              <p
                className={
                  glass
                    ? "mt-4 text-xs leading-5 text-[var(--lg-muted)]"
                    : "mt-4 text-xs leading-5 text-slate-400"
                }
              >
                {tr("Finish all five steps to activate this cohort for students.")}
              </p>
            )}
          </CohortPanel>
          <div className="grid gap-5 sm:grid-cols-3 xl:grid-cols-1">
            <CohortPanel>
              <Users className="h-5 w-5 text-sky-600" />
              <p
                className={
                  glass
                    ? "mt-4 text-3xl font-light text-[var(--lg-foreground)]"
                    : "mt-4 text-3xl font-light text-slate-900"
                }
              >
                {cohort.studentIds.length}
              </p>
              <p className={glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-400"}>
                {tr("Students")}
              </p>
            </CohortPanel>
            <CohortPanel>
              <GraduationCap className="h-5 w-5 text-violet-600" />
              <p
                className={
                  glass
                    ? "mt-4 text-3xl font-light text-[var(--lg-foreground)]"
                    : "mt-4 text-3xl font-light text-slate-900"
                }
              >
                {cohort.teacherIds.length}
              </p>
              <p className={glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-400"}>
                {tr("Teachers")}
              </p>
            </CohortPanel>
            <CohortPanel>
              <BookOpen className="h-5 w-5 text-orange-600" />
              <p
                className={
                  glass
                    ? "mt-4 text-3xl font-light text-[var(--lg-foreground)]"
                    : "mt-4 text-3xl font-light text-slate-900"
                }
              >
                {cohort.subjects.length}
              </p>
              <p className={glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-400"}>
                {tr("Subjects")}
              </p>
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
              <p className="text-sm font-semibold">{tr("Subjects & teachers")}</p>
            </div>
            {canManage && <SubjectDialog onSave={onAddSubject} />}
          </div>
          <div className="mt-5 grid gap-4 xl:grid-cols-2">
            {cohort.subjects.map((subject) => (
              <article
                key={subject.id}
                className={
                  glass
                    ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-5"
                    : "rounded-2xl border border-white bg-white/60 p-5"
                }
              >
                <div className="flex items-start gap-3">
                  <span
                    className="mt-1 h-10 w-2 rounded-full"
                    style={{ backgroundColor: subject.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <h2
                      className={
                        glass
                          ? "font-serif text-xl text-[var(--lg-foreground)]"
                          : "font-serif text-xl text-slate-900"
                      }
                    >
                      {subject.name}
                    </h2>
                    <p
                      className={
                        glass
                          ? "mt-1 text-xs text-[var(--lg-muted)]"
                          : "mt-1 text-xs text-slate-400"
                      }
                    >
                      {count(
                        "teachers",
                        subject.assignments.filter((assignment) => assignment.status === "active")
                          .length,
                      )}{" "}
                      ·{" "}
                      {cohort.engineId
                        ? tr("See class schedule")
                        : tr("{value0} recurring lessons", {
                            value0: subject.scheduleSlots.length,
                          })}
                    </p>
                  </div>
                  {canManage &&
                    (glass ? (
                      <GlassButton
                        type="button"
                        size="sm"
                        destructive
                        className="min-h-11 min-w-11"
                        aria-label={tr("Delete {value0}", { value0: subject.name })}
                        icon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                        onClick={() => setRemoveSubjectTarget(subject)}
                      />
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onRemoveSubject(subject.id)}
                        className="rounded-xl text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ))}
                </div>
                <div className="mt-4 space-y-2">
                  {subject.assignments
                    .filter((assignment) => assignment.status === "active")
                    .map((assignment) => (
                      <div
                        key={assignment.id}
                        className={
                          glass
                            ? "flex items-center gap-3 rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-3"
                            : "flex items-center gap-3 rounded-xl bg-white/75 p-3"
                        }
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
                        </span>
                        {canManage &&
                          (glass ? (
                            <GlassButton
                              type="button"
                              size="sm"
                              destructive
                              className="min-h-11 min-w-11"
                              aria-label={tr("Delete {value0}", {
                                value0: teacherName(assignment.teacherId),
                              })}
                              icon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                              onClick={() =>
                                setRemoveAssignmentTarget({ subjectId: subject.id, assignment })
                              }
                            />
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => onRemoveAssignment(subject.id, assignment)}
                              className="rounded-xl text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          ))}
                      </div>
                    ))}
                  {!subject.assignments.some((assignment) => assignment.status === "active") && (
                    <p
                      className={
                        glass
                          ? "rounded-xl border border-amber-500/25 bg-amber-500/12 p-3 text-xs text-[var(--lg-foreground)]"
                          : "rounded-xl bg-amber-50 p-3 text-xs text-amber-700"
                      }
                    >
                      {tr("No teacher assigned yet")}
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
                <p className="mt-3 text-sm font-medium text-slate-700">{tr("No subjects yet")}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {tr("Add a subject to assign teachers and schedule weekly lessons.")}
                </p>
              </div>
            )}
          </div>
        </CohortPanel>
      )}
      {tab === "schedule" &&
        (schedule ?? (
          <CohortPanel>
            <CohortDates
              key={`${cohort.id}-${cohort.startsOn}-${cohort.endsOn}`}
              cohort={cohort}
              canManage={canManage}
              onSave={onUpdateDates}
            />
            <CohortSchedule
              cohort={cohort}
              teachers={teachers}
              canManage={canManage}
              onChanged={onScheduleChanged}
            />
          </CohortPanel>
        ))}
      {tab === "attendance" && attendance}
      {tab === "homework" && homework}
      {tab === "performance" && performance}
      {glass && (
        <>
          <GlassDialog
            open={!!removeSubjectTarget}
            onOpenChange={(open) => {
              if (!open && !removing) setRemoveSubjectTarget(null);
            }}
            role="alertdialog"
            title={tr("Remove subject?")}
            description={tr(
              "Past lessons and evaluations stay in history. You can add this subject again later.",
            )}
            actions={
              <>
                <GlassButton
                  type="button"
                  className="min-h-11"
                  disabled={removing}
                  onClick={() => setRemoveSubjectTarget(null)}
                >
                  {tr("Cancel")}
                </GlassButton>
                <GlassButton
                  type="button"
                  destructive
                  className="min-h-11"
                  loading={removing}
                  disabled={removing}
                  onClick={async () => {
                    if (!removeSubjectTarget) return;
                    setRemoving(true);
                    try {
                      await onRemoveSubject(removeSubjectTarget.id);
                      setRemoveSubjectTarget(null);
                    } catch (error) {
                      toast.error(
                        error instanceof Error ? error.message : tr("Could not remove subject"),
                      );
                    } finally {
                      setRemoving(false);
                    }
                  }}
                >
                  {tr("Remove subject")}
                </GlassButton>
              </>
            }
          />
          <GlassDialog
            open={!!removeAssignmentTarget}
            onOpenChange={(open) => {
              if (!open && !removing) setRemoveAssignmentTarget(null);
            }}
            role="alertdialog"
            title={tr("End teaching assignment?")}
            description={tr("Past lessons and evaluations stay in history.")}
            actions={
              <>
                <GlassButton
                  type="button"
                  className="min-h-11"
                  disabled={removing}
                  onClick={() => setRemoveAssignmentTarget(null)}
                >
                  {tr("Cancel")}
                </GlassButton>
                <GlassButton
                  type="button"
                  destructive
                  className="min-h-11"
                  loading={removing}
                  disabled={removing}
                  onClick={async () => {
                    if (!removeAssignmentTarget) return;
                    setRemoving(true);
                    try {
                      await onRemoveAssignment(
                        removeAssignmentTarget.subjectId,
                        removeAssignmentTarget.assignment,
                      );
                      setRemoveAssignmentTarget(null);
                    } catch (error) {
                      toast.error(
                        error instanceof Error ? error.message : tr("Could not end assignment"),
                      );
                    } finally {
                      setRemoving(false);
                    }
                  }}
                >
                  {tr("End assignment")}
                </GlassButton>
              </>
            }
          />
        </>
      )}
    </>
  );
}
