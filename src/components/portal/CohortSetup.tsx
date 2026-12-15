import { PortalErrorMessage } from "./PortalErrorMessage";
import { useAuth } from "@/context/AuthProvider";
import { canUseSupabase } from "@/lib/supabase";
import { useCohortSetupSave } from "@/hooks/use-cohort-setup-save";
import { setupSnapshot, type SavedSetupDraft } from "@/lib/course-platform/setup-draft";
import { listSetupDrafts, discardSetupDraft } from "@/lib/course-platform/setup-draft-api";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { isInactiveStudent } from "@/lib/student-status";
import { formatDisplayDate } from "@/lib/date-time";
import { discountFromPrices } from "@/lib/billing";
import {
  cloneElement,
  useCallback,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { createManagedAccount } from "@/lib/portal-api";
import { StudentLoginLinkDialog } from "./StudentLoginLinkDialog";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { portalPrimaryAction, portalSecondaryAction } from "./action-styles";
import { StudentLoginDetails } from "./StudentLoginDetails";
import type { CreatedLoginLink } from "@/lib/login-links";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  GlassButton,
  GlassDialog,
  GlassInput,
  GlassModal,
  GlassSearchField,
  GlassSpinner,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { useStudentGlass } from "./StudentPortalShared";
import { StudentPasswordField } from "./StudentPasswordField";
import {
  generateStudentPassword,
  studentAccountReady,
  type StudentCredentials,
} from "@/lib/student-credentials";
import { reviewCourses, type Review } from "@/lib/course-platform/api";
import { localTime, type Command } from "@/lib/course-platform/domain";
import {
  buildCohortSetupCommands,
  newCohortSetup,
  newSetupTimetable,
  setupMoney,
  setupPrice,
  setupStudent,
  validateSetupStep,
  updateCohortSetup,
  type CohortSetupDraft,
  type SetupPerson,
  type SetupStudent,
} from "@/lib/course-platform/cohort-setup";
import { TimezoneSelect } from "./TimezoneSelect";
import { CurrencySelect } from "./CurrencySelect";
import { courseLanguages, courseLanguageName } from "@/lib/course-platform/languages";
import {
  learningFeatureKeys,
  learningFeatureLabels,
} from "@/lib/course-platform/learning-features";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const input =
  "cohort-setup-input mt-2 box-border min-h-11 w-full min-w-0 max-w-full rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600";
const primary = portalPrimaryAction;
const secondary = portalSecondaryAction;
const panel = "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
const steps = [
  { title: "Details", icon: BookOpen },
  { title: "Timetables", icon: CalendarDays },
  { title: "Students", icon: Users },
  { title: "Payments", icon: Wallet },
  { title: "Review", icon: CheckCircle2 },
];
const weekdays = [1, 2, 3, 4, 5, 6, 0];
const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const basisLabels = {
  lesson: "Per lesson",
  hour: "Per hour",
  month: "Per month",
  course: "Entire course",
  package: "Lesson package",
};
const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();
  const id = useId();
  const directControl =
    isValidElement(children) &&
    (children.type === "input" ||
      children.type === "select" ||
      children.type === CurrencySelect ||
      children.type === GlassInput ||
      children.type === GlassClassSelect);
  return (
    <div className="min-w-0">
      <label
        htmlFor={directControl ? id : undefined}
        className={`block text-sm font-medium ${glass ? "text-[var(--lg-foreground)]" : "text-slate-800"}`}
      >
        {tr(label)}
        {!directControl && children}
      </label>
      {directControl &&
        cloneElement(children as ReactElement<{ id?: string; "aria-describedby"?: string }>, {
          id,
          "aria-describedby": hint ? `${id}-hint` : undefined,
        })}
      {hint && (
        <span
          id={`${id}-hint`}
          className={`mt-2 block text-xs font-normal leading-5 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
        >
          {tr(hint)}
        </span>
      )}
    </div>
  );
}

function CohortSetupForm({
  initial,
  ownerId,
  students,
  teachers,
  timezone,
  teacherId,
  onFindStudents,
  onClose,
  onSave,
  onAccountCreated,
  onReview = reviewCourses,
  createAccount = async (person) =>
    createManagedAccount({
      role: "student",
      fullName: person.name,
      email: person.email,
      password: person.password,
    }),
}: {
  initial?: SavedSetupDraft;
  ownerId?: string;
  students: SetupPerson[];
  teachers: SetupPerson[];
  timezone: string;
  teacherId?: string;
  onFindStudents?: (query: string) => Promise<SetupPerson[]>;
  onClose: () => void;
  onSave: (
    commands: Command[],
    review: Review,
    acknowledged: boolean,
    draft: CohortSetupDraft,
  ) => Promise<void>;
  onAccountCreated?: (person: SetupPerson) => void;
  onReview?: (commands: Command[]) => Promise<Review>;
  createAccount?: (person: {
    name: string;
    email: string;
    password: string;
  }) => Promise<{ id: string }>;
}) {
  const { tr, count, intlLocale, recurrenceLabel, number } = usePortalI18n();
  const glass = useStudentGlass();
  const panelClass = glass ? "portal-card rounded-[22px] p-5 sm:p-6" : panel;
  const date = (value: string) => formatDisplayDate(value, intlLocale);
  const [draft, setDraft] = useState(() => {
    if (initial) return initial.payload.draft;
    const fresh = newCohortSetup(timezone);
    if (teacherId) fresh.timetables[0].teachers = [teacherId];
    return fresh;
  });
  const visibleSteps = steps.map((item, index) => ({ ...item, index }));
  const [step, setStep] = useState(initial?.step ?? 0);
  const [reviewedAt, setReviewedAt] = useState<string | null>(initial?.payload.reviewedAt ?? null);
  const stepPosition = visibleSteps.findIndex((item) => item.index === step);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [commands, setCommands] = useState<Command[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [search, setSearch] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [account, setAccount] = useState({
    name: initial?.payload.studentAccount.name ?? "",
    email: initial?.payload.studentAccount.email ?? "",
    password: "",
  });
  const persistence = useCohortSetupSave(
    ownerId,
    initial?.version ?? 0,
    setupSnapshot(draft, step, reviewedAt, account),
  );
  const [accountError, setAccountError] = useState("");
  const [created, setCreated] = useState<SetupPerson[]>([]);
  // Credentials are kept only for this setup session, never in the saved cohort draft.
  const [credentials, setCredentials] = useState<Record<string, StudentCredentials>>({});
  const [loginLinks, setLoginLinks] = useState<Record<string, CreatedLoginLink>>({});
  const rememberLoginLink = useCallback((studentId: string, link: CreatedLoginLink) => {
    setLoginLinks((current) => ({ ...current, [studentId]: link }));
  }, []);
  const [sharingOpen, setSharingOpen] = useState(false);
  const [sharingConfirmed, setSharingConfirmed] = useState(false);
  const saving = useRef(false);
  const [foundStudents, setFoundStudents] = useState<SetupPerson[]>([]);
  const [findingStudents, setFindingStudents] = useState(false);
  const [studentSearchError, setStudentSearchError] = useState("");
  useEffect(() => {
    if (!onFindStudents || step !== 2) return;
    let alive = true;
    setFindingStudents(true);
    setStudentSearchError("");
    const timer = window.setTimeout(() => {
      onFindStudents(search)
        .then((people) => {
          if (alive) setFoundStudents(people);
        })
        .catch((failure) => {
          if (alive)
            setStudentSearchError(
              failure instanceof Error ? failure.message : "Could not find students",
            );
        })
        .finally(() => {
          if (alive) setFindingStudents(false);
        });
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [onFindStudents, search, step]);
  const [discardOpen, setDiscardOpen] = useState(false);
  usePortalDetail(tr("Create a cohort"), () => setDiscardOpen(true));
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const accountForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);
  const update = (values: Partial<CohortSetupDraft>) => {
    setDraft((current) => updateCohortSetup(current, values));
    setReviewedAt(null);
    setReview(null);
    setCommands([]);
    setAcknowledged(false);
    setError("");
  };
  const updateStudent = (id: string, values: Partial<SetupStudent>) =>
    update({ students: draft.students.map((s) => (s.id === id ? { ...s, ...values } : s)) });
  const directory = [
    ...new Map([...students, ...created, ...foundStudents].map((s) => [s.id, s])).values(),
  ];
  const available = directory.filter(
    (s) =>
      !isInactiveStudent(s.status) &&
      !draft.students.some((selected) => selected.id === s.id) &&
      `${s.name} ${s.email ?? ""}`.toLowerCase().includes(search.toLowerCase()),
  );
  const teacherIds = [...new Set(draft.timetables.flatMap((t) => t.teachers))];
  const personName = (id: string) =>
    [...draft.students, ...teachers].find((p) => p.id === id)?.name ?? id;
  const reviewIssues = review
    ? [
        ...(commands.some((command) => command.data.historical === true)
          ? [
              "This cohort includes past dates. Review the historical scheduled lessons and tuition charges shown in this preview before saving.",
            ]
          : []),
        ...review.issues,
      ]
    : [];
  const prepare = async () => {
    setBusy(true);
    setError("");
    setReview(null);
    setAcknowledged(false);
    try {
      // Reuse the exact reviewed request for retries, including across midnight.
      const timestamp = reviewedAt ?? new Date().toISOString();
      const next = commands.length
        ? commands
        : buildCohortSetupCommands(draft, timestamp, teacherId);
      await persistence.persist(setupSnapshot(draft, 4, timestamp, account));
      setReviewedAt(timestamp);
      setCommands(next);
      setStep(4);
      setReview(await onReview(next));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not prepare the review");
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (saving.current || busy || !review || (reviewIssues.length > 0 && !acknowledged)) return;
    saving.current = true;
    setSharingOpen(false);
    setBusy(true);
    setError("");
    try {
      await persistence.persist();
      await onSave(commands, review, acknowledged, draft);
      persistence.stop();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the cohort");
      setReview(null);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const next = async () => {
    try {
      validateSetupStep(draft, step, undefined, teacherId);
      if (step === 3) {
        await prepare();
        return;
      }
      setBusy(true);
      await persistence.persist(setupSnapshot(draft, step + 1, reviewedAt, account));
      setError("");
      setStep(step + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check the required fields before continuing.");
    } finally {
      setBusy(false);
    }
  };
  const edit = (index: number) => {
    setStep(index);
    setReview(null);
    setError("");
  };
  const moneyStep = (currency: string) => {
    try {
      return String(
        1 /
          10 **
            new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
              .maximumFractionDigits!,
      );
    } catch {
      return "0.01";
    }
  };
  const activeTeachers = teachers.filter((t) => t.status !== "paused");

  return (
    <div className="space-y-6 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {glass ? (
          <GlassButton
            type="button"
            icon={<ArrowLeft size={16} />}
            disabled={busy}
            onClick={() => setDiscardOpen(true)}
          >
            {tr("Back to cohorts")}
          </GlassButton>
        ) : (
          <button className={secondary} disabled={busy} onClick={() => setDiscardOpen(true)}>
            <ArrowLeft size={16} />
            {tr("Back to cohorts")}
          </button>
        )}
        <span
          className={
            glass
              ? "rounded-full border border-[var(--lg-separator)] bg-[var(--lg-within)] px-3 py-1 text-xs font-medium text-[var(--lg-foreground)] backdrop-blur-sm"
              : "text-sm text-slate-600"
          }
        >
          {tr("New cohort · Step {value0} of {value1}", {
            value0: stepPosition + 1,
            value1: visibleSteps.length,
          })}
        </span>
      </div>
      <div className="portal-page-heading">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-sky-700">
          {tr("Cohort setup")}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
          {tr("Create a cohort")}
        </h1>
        {teacherId && (
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {tr(
              "Set your timetable, choose students, and set up payments. You are assigned automatically.",
            )}
          </p>
        )}
      </div>
      <div
        className={
          glass
            ? "portal-card flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm"
            : "flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
        }
      >
        <p
          role="status"
          className={persistence.status === "error" ? "text-red-700" : "text-slate-600"}
        >
          {tr(
            !ownerId
              ? "Preview mode: setup is not saved to the server."
              : persistence.status === "saving"
                ? "Saving setup…"
                : persistence.status === "error"
                  ? "Setup could not be saved. Keep this page open and retry."
                  : persistence.status === "saved"
                    ? "Setup saved to your account."
                    : "Your edits will be saved to your account automatically.",
          )}
        </p>
        {persistence.status === "error" && (
          <>
            {glass ? (
              <GlassButton
                type="button"
                size="sm"
                onClick={() => void persistence.persist().catch(() => {})}
              >
                {tr("Retry saving")}
              </GlassButton>
            ) : (
              <button
                className={secondary}
                onClick={() => void persistence.persist().catch(() => {})}
              >
                {tr("Retry saving")}
              </button>
            )}
            <div className="w-full text-xs text-red-700">
              <PortalErrorMessage
                error={persistence.saveError}
                fallback="Setup could not be saved. Keep this page open and retry."
              />
            </div>
          </>
        )}
      </div>
      {initial && (
        <p
          className={
            glass
              ? "portal-card rounded-2xl px-4 py-3 text-sm text-slate-700"
              : "text-sm text-slate-600"
          }
        >
          {tr(
            "Recovered your saved setup. Review it before creating the cohort. Student passwords and sign-in links must be shared again if needed.",
          )}
        </p>
      )}
      <nav aria-label="Cohort setup progress" className="grid grid-cols-5 gap-1 sm:gap-3">
        {visibleSteps.map(({ title, icon: Icon, index }) => (
          <button
            key={title}
            disabled={busy || index > step}
            onClick={() => edit(index)}
            aria-current={index === step ? "step" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-sky-600 sm:flex-row sm:gap-2 sm:text-sm ${
              index === step
                ? glass
                  ? "border-[var(--lg-fill)] bg-[var(--lg-highlight)] text-[var(--lg-fill)] shadow-sm"
                  : "border-sky-200 bg-sky-50 text-sky-900 shadow-sm"
                : glass
                  ? "portal-card text-[var(--lg-muted)] disabled:opacity-60"
                  : "border-slate-200 bg-white text-slate-600 disabled:opacity-60"
            }`}
          >
            {index < step ? (
              <Check size={17} aria-hidden="true" />
            ) : (
              <Icon size={17} aria-hidden="true" />
            )}
            <span>{tr(title)}</span>
          </button>
        ))}
      </nav>
      <p
        className={
          glass
            ? "portal-card rounded-xl px-3 py-2 text-sm text-slate-700 xl:hidden"
            : "text-sm text-slate-600 xl:hidden"
        }
        aria-label={tr("Setup summary")}
      >
        {tr("Timetables: {count} · Students: {students} · Teachers: {teachers}", {
          count: number(draft.timetables.length),
          students: number(draft.students.length),
          teachers: number(teacherIds.length),
        })}
      </p>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <div className={glass ? "portal-card rounded-2xl px-4 py-3" : undefined}>
            <h2
              ref={heading}
              tabIndex={-1}
              className="text-xl font-semibold text-slate-900 outline-none"
            >
              {tr(steps[step].title === "Details" ? "Cohort details" : steps[step].title)}
            </h2>
          </div>
          {error && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 outline-none"
            >
              <PortalErrorMessage
                error={error}
                fallback="Check your setup details before continuing."
              />
            </div>
          )}
          <fieldset disabled={busy} className="min-w-0 space-y-5">
            {step === 0 && (
              <div className={`${panelClass} grid gap-5 sm:grid-cols-2`}>
                <div className="sm:col-span-2">
                  <Field label="Cohort name">
                    {glass ? (
                      <GlassInput
                        size="lg"
                        autoComplete="off"
                        className="mt-2"
                        value={draft.name}
                        onValueChange={(value) => update({ name: value })}
                        placeholder="English B1 · Autumn"
                        required
                      />
                    ) : (
                      <input
                        autoComplete="off"
                        className={input}
                        value={draft.name}
                        onChange={(e) => update({ name: e.target.value })}
                        placeholder="English B1 · Autumn"
                        required
                      />
                    )}
                  </Field>
                </div>
                <Field label="Course language" hint="Shown in course progress and certificates.">
                  {glass ? (
                    <GlassClassSelect
                      label={tr("Course language")}
                      className="mt-2 w-full"
                      value={draft.languageCode}
                      onValueChange={(value) => update({ languageCode: value })}
                      required
                      options={[
                        { value: "", label: tr("Choose a language") },
                        ...courseLanguages.map(({ code, name }) => ({ value: code, label: name })),
                      ]}
                    />
                  ) : (
                    <select
                      className={input}
                      value={draft.languageCode}
                      onChange={(e) => update({ languageCode: e.target.value })}
                      required
                    >
                      <option value="" disabled>
                        {tr("Choose a language")}
                      </option>
                      {courseLanguages.map(({ code, name }) => (
                        <option key={code} value={code}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field
                  label="Start date"
                  hint={
                    draft.start < localTime(new Date().toISOString(), draft.timezone).slice(0, 10)
                      ? "Past dates are allowed. Historical lessons and tuition will be included in the review."
                      : undefined
                  }
                >
                  {glass ? (
                    <GlassInput
                      size="lg"
                      className="mt-2"
                      type="date"
                      value={draft.start}
                      onValueChange={(value) => update({ start: value })}
                      required
                    />
                  ) : (
                    <input
                      className={input}
                      type="date"
                      value={draft.start}
                      onChange={(e) => update({ start: e.target.value })}
                      required
                    />
                  )}
                </Field>
                <Field
                  label="Regular teaching ends (optional)"
                  hint="Leave blank for an ongoing cohort or lesson/minute target."
                >
                  {glass ? (
                    <GlassInput
                      size="lg"
                      className="mt-2"
                      type="date"
                      min={draft.start}
                      value={draft.end}
                      onValueChange={(value) => update({ end: value })}
                    />
                  ) : (
                    <input
                      className={input}
                      type="date"
                      min={draft.start}
                      value={draft.end}
                      onChange={(e) => update({ end: e.target.value })}
                    />
                  )}
                </Field>
                <Field label="Course finishes by">
                  {glass ? (
                    <GlassClassSelect
                      label={tr("Course finishes by")}
                      className="mt-2 w-full"
                      value={draft.endRule}
                      onValueChange={(value) =>
                        update({ endRule: value as CohortSetupDraft["endRule"] })
                      }
                      options={[
                        { value: "date", label: tr("Date or ongoing") },
                        { value: "sessions", label: tr("Number of lessons") },
                        { value: "minutes", label: tr("Teaching minutes") },
                      ]}
                    />
                  ) : (
                    <select
                      className={input}
                      value={draft.endRule}
                      onChange={(e) =>
                        update({ endRule: e.target.value as CohortSetupDraft["endRule"] })
                      }
                    >
                      <option value="date">{tr("Date or ongoing")}</option>
                      <option value="sessions">{tr("Number of lessons")}</option>
                      <option value="minutes">{tr("Teaching minutes")}</option>
                    </select>
                  )}
                </Field>
                {draft.endRule !== "date" && (
                  <Field
                    label={
                      draft.endRule === "sessions" ? "Target lessons" : "Target teaching minutes"
                    }
                  >
                    {glass ? (
                      <GlassInput
                        size="lg"
                        className="mt-2"
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={draft.target}
                        onValueChange={(value) => update({ target: value })}
                      />
                    ) : (
                      <input
                        className={input}
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={draft.target}
                        onChange={(e) => update({ target: e.target.value })}
                      />
                    )}
                  </Field>
                )}
                {
                  <label className="flex min-h-11 items-center gap-3 text-sm font-medium sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={draft.payExcusedStudents}
                      onChange={(e) => update({ payExcusedStudents: e.target.checked })}
                    />
                    {tr("Keep full teacher pay for excused students")}
                  </label>
                }
                <Field
                  label="Timezone"
                  hint="All timetables, lessons, and dates use this timezone."
                >
                  <div className="mt-2">
                    <TimezoneSelect
                      value={draft.timezone}
                      onChange={(value) => update({ timezone: value })}
                      localZone={timezone}
                      label="Cohort timezone"
                    />
                  </div>
                </Field>
                <Field label="Level (optional)">
                  {glass ? (
                    <GlassInput
                      size="lg"
                      className="mt-2"
                      value={draft.level}
                      onValueChange={(value) => update({ level: value })}
                      placeholder="B1"
                    />
                  ) : (
                    <input
                      className={input}
                      value={draft.level}
                      onChange={(e) => update({ level: e.target.value })}
                      placeholder="B1"
                    />
                  )}
                </Field>
                <Field label="Cohort color">
                  <input
                    className={`${input} max-w-36 p-1`}
                    type="color"
                    value={draft.color}
                    onChange={(e) => update({ color: e.target.value })}
                  />
                </Field>
                <fieldset
                  className={
                    glass
                      ? "space-y-3 rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4 sm:col-span-2"
                      : "space-y-3 rounded-xl border border-slate-200 p-4 sm:col-span-2"
                  }
                >
                  <legend className="px-2 text-sm font-semibold">{tr("Scores and exams")}</legend>
                  <p
                    className={`text-sm leading-6 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
                  >
                    {tr(
                      "Only enabled items count toward overall performance. Cannot be changed after creation.",
                    )}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {learningFeatureKeys.map((key) => (
                      <label
                        key={key}
                        className={
                          glass
                            ? "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-[var(--lg-separator)] bg-[var(--lg-surface)] px-3 py-2 text-sm"
                            : "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm"
                        }
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-sky-700"
                          checked={draft.learningFeatures[key]}
                          onChange={(event) =>
                            update({
                              learningFeatures: {
                                ...draft.learningFeatures,
                                [key]: event.target.checked,
                              },
                            })
                          }
                        />
                        {tr(learningFeatureLabels[key])}
                      </label>
                    ))}
                  </div>
                  <p
                    className={`text-xs leading-5 ${glass ? "text-[var(--lg-muted)]" : "text-slate-500"}`}
                  >
                    {tr(
                      "Attendance tracking and homework activities remain available when their scores are disabled.",
                    )}
                  </p>
                </fieldset>
                {!teacherId && (
                  <Field label="After creation">
                    {glass ? (
                      <GlassClassSelect
                        label={tr("After creation")}
                        className="mt-2 w-full"
                        value={draft.status}
                        onValueChange={(value) => update({ status: value as "draft" | "active" })}
                        options={[
                          { value: "active", label: tr("Activate cohort") },
                          { value: "draft", label: tr("Keep as draft — finish later") },
                        ]}
                      />
                    ) : (
                      <select
                        className={input}
                        value={draft.status}
                        onChange={(e) => update({ status: e.target.value as "draft" | "active" })}
                      >
                        <option value="active">{tr("Activate cohort")}</option>
                        <option value="draft">{tr("Keep as draft — finish later")}</option>
                      </select>
                    )}
                  </Field>
                )}
              </div>
            )}
            {step === 1 && (
              <>
                {draft.timetables.map((timetable, index) => {
                  const change = (values: Partial<typeof timetable>) =>
                    update({
                      timetables: draft.timetables.map((t) =>
                        t.id === timetable.id ? { ...t, ...values } : t,
                      ),
                    });
                  return (
                    <section
                      key={timetable.id}
                      className={`${panelClass} space-y-5`}
                      aria-label={tr("Timetable {value0}", { value0: index + 1 })}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold text-slate-900">
                          {tr("Timetable {value0}", { value0: index + 1 })}
                        </h3>
                        {glass ? (
                          <GlassButton
                            type="button"
                            className="min-h-11"
                            icon={<Trash2 size={16} />}
                            aria-label={tr("Remove timetable {number}", { number: index + 1 })}
                            disabled={!!teacherId && draft.timetables.length === 1}
                            onClick={() =>
                              update({
                                timetables: draft.timetables.filter((t) => t.id !== timetable.id),
                              })
                            }
                          >
                            {tr("Remove")}
                          </GlassButton>
                        ) : (
                          <button
                            className={secondary}
                            aria-label={tr("Remove timetable {number}", { number: index + 1 })}
                            disabled={!!teacherId && draft.timetables.length === 1}
                            onClick={() =>
                              update({
                                timetables: draft.timetables.filter((t) => t.id !== timetable.id),
                              })
                            }
                          >
                            <Trash2 size={16} />
                            {tr("Remove")}
                          </button>
                        )}
                      </div>
                      <Field
                        label="Subject"
                        hint="Use the same subject name in several timetables to group its lessons."
                      >
                        {glass ? (
                          <GlassInput
                            size="lg"
                            className="mt-2"
                            value={timetable.subject}
                            onValueChange={(value) => change({ subject: value })}
                            placeholder="Speaking & pronunciation"
                            autoComplete="off"
                            list={`cohort-setup-subjects-${timetable.id}`}
                            required
                          />
                        ) : (
                          <input
                            className={input}
                            value={timetable.subject}
                            onChange={(e) => change({ subject: e.target.value })}
                            placeholder="Speaking & pronunciation"
                            autoComplete="off"
                            list={`cohort-setup-subjects-${timetable.id}`}
                            required
                          />
                        )}
                      </Field>
                      <datalist id={`cohort-setup-subjects-${timetable.id}`}>
                        {[
                          ...new Set(
                            draft.timetables
                              .filter((t) => t.id !== timetable.id)
                              .map((t) => t.subject.trim())
                              .filter(Boolean),
                          ),
                        ].map((subject) => (
                          <option key={subject} value={subject} />
                        ))}
                      </datalist>
                      <fieldset>
                        <legend className="text-sm font-medium text-slate-800">
                          {tr("Teaching days")}
                        </legend>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {weekdays.map((day) => (
                            <button
                              key={day}
                              type="button"
                              aria-label={tr(dayNames[day])}
                              aria-pressed={timetable.days.includes(day)}
                              className={`min-h-11 min-w-11 rounded-xl border px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-sky-600 ${
                                timetable.days.includes(day)
                                  ? glass
                                    ? "border-[var(--lg-fill)] bg-[var(--lg-fill)] text-white"
                                    : "border-[#173c5a] bg-[#173c5a] text-white"
                                  : glass
                                    ? "border-[var(--lg-separator)] bg-[var(--lg-within)] text-[var(--lg-foreground)]"
                                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                              }`}
                              onClick={() =>
                                change({
                                  days: timetable.days.includes(day)
                                    ? timetable.days.filter((d) => d !== day)
                                    : [...timetable.days, day],
                                })
                              }
                            >
                              {tr(dayNames[day]).slice(0, 3)}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <Field label={tr("Lesson time ({timezone})", { timezone: draft.timezone })}>
                          {glass ? (
                            <GlassInput
                              type="time"
                              size="lg"
                              className="mt-2"
                              value={timetable.time}
                              onValueChange={(value) => change({ time: value })}
                            />
                          ) : (
                            <input
                              type="time"
                              className={input}
                              value={timetable.time}
                              onChange={(e) => change({ time: e.target.value })}
                            />
                          )}
                        </Field>
                        <Field label="Duration (minutes)">
                          {glass ? (
                            <GlassInput
                              type="number"
                              size="lg"
                              min={15}
                              max={1440}
                              className="mt-2"
                              value={String(timetable.minutes)}
                              onValueChange={(value) => change({ minutes: value })}
                            />
                          ) : (
                            <input
                              type="number"
                              min={15}
                              max={1440}
                              className={input}
                              value={timetable.minutes}
                              onChange={(e) => change({ minutes: e.target.value })}
                            />
                          )}
                        </Field>
                        <Field label="Repeat every (weeks)">
                          {glass ? (
                            <GlassInput
                              type="number"
                              size="lg"
                              min={1}
                              max={52}
                              className="mt-2"
                              value={String(timetable.every)}
                              onValueChange={(value) => change({ every: value })}
                            />
                          ) : (
                            <input
                              type="number"
                              min={1}
                              max={52}
                              className={input}
                              value={timetable.every}
                              onChange={(e) => change({ every: e.target.value })}
                            />
                          )}
                        </Field>
                      </div>
                      {!teacherId ? (
                        <fieldset>
                          <legend className="text-sm font-medium text-slate-800">
                            {tr("Teachers (optional)")}
                          </legend>
                          {activeTeachers.length ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {activeTeachers.map((teacher) => (
                                <label
                                  key={teacher.id}
                                  className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${
                                    glass
                                      ? "border-[var(--lg-separator)] bg-[var(--lg-within)]"
                                      : "border-slate-200"
                                  }`}
                                >
                                  <input
                                    className="h-4 w-4 accent-[#173c5a]"
                                    type="checkbox"
                                    checked={timetable.teachers.includes(teacher.id)}
                                    onChange={(e) =>
                                      change({
                                        teachers: e.target.checked
                                          ? [...timetable.teachers, teacher.id]
                                          : timetable.teachers.filter((id) => id !== teacher.id),
                                      })
                                    }
                                  />
                                  {teacher.name}
                                </label>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-2 text-sm text-slate-600">
                              {tr("No available teachers yet. You can assign them later.")}
                            </p>
                          )}
                        </fieldset>
                      ) : (
                        <p className="text-sm text-slate-600">
                          {tr(
                            "You teach this timetable. Admins manage teaching and cohort-management assignments.",
                          )}
                        </p>
                      )}
                      <details
                        className={
                          glass
                            ? "rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
                            : "rounded-xl bg-slate-50 p-4"
                        }
                      >
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-slate-700">
                          {tr("Different dates")}
                        </summary>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                          <Field label="Timetable begins" hint={`Default: ${date(draft.start)}`}>
                            {glass ? (
                              <GlassInput
                                size="lg"
                                className="mt-2"
                                type="date"
                                min={draft.start}
                                max={draft.end || undefined}
                                value={timetable.from}
                                onValueChange={(value) => change({ from: value })}
                              />
                            ) : (
                              <input
                                className={input}
                                type="date"
                                min={draft.start}
                                max={draft.end || undefined}
                                value={timetable.from}
                                onChange={(e) => change({ from: e.target.value })}
                              />
                            )}
                          </Field>
                          <Field
                            label="Timetable ends"
                            hint={`Default: ${draft.end ? date(draft.end) : tr("Ongoing")}`}
                          >
                            {glass ? (
                              <GlassInput
                                size="lg"
                                className="mt-2"
                                type="date"
                                min={timetable.from || draft.start}
                                max={draft.end || undefined}
                                value={timetable.end}
                                onValueChange={(value) => change({ end: value })}
                              />
                            ) : (
                              <input
                                className={input}
                                type="date"
                                min={timetable.from || draft.start}
                                max={draft.end || undefined}
                                value={timetable.end}
                                onChange={(e) => change({ end: e.target.value })}
                              />
                            )}
                          </Field>
                        </div>
                      </details>
                    </section>
                  );
                })}
                {!draft.timetables.length && (
                  <p className={`${panelClass} text-sm text-slate-600`}>
                    {tr(
                      "Add a timetable, or continue and save the cohort as a draft to finish later.",
                    )}
                  </p>
                )}
                {glass ? (
                  <GlassButton
                    type="button"
                    className="min-h-11"
                    icon={<Plus size={16} />}
                    onClick={() =>
                      update({
                        timetables: [
                          ...draft.timetables,
                          { ...newSetupTimetable(), teachers: teacherId ? [teacherId] : [] },
                        ],
                      })
                    }
                  >
                    {tr("Add timetable")}
                  </GlassButton>
                ) : (
                  <button
                    className={secondary}
                    onClick={() =>
                      update({
                        timetables: [
                          ...draft.timetables,
                          { ...newSetupTimetable(), teachers: teacherId ? [teacherId] : [] },
                        ],
                      })
                    }
                  >
                    <Plus size={16} />
                    {tr("Add timetable")}
                  </button>
                )}
              </>
            )}
            {step === 2 && (
              <>
                {findingStudents &&
                  (glass ? (
                    <div
                      role="status"
                      className="flex items-center gap-2 text-sm text-[var(--lg-muted)]"
                    >
                      <GlassSpinner size="sm" aria-hidden="true" />
                      <span>{tr("Finding students…")}</span>
                    </div>
                  ) : (
                    <p role="status" className="text-sm text-slate-600">
                      {tr("Finding students…")}
                    </p>
                  ))}
                {studentSearchError && (
                  <div role="alert" className="text-sm text-red-700">
                    <PortalErrorMessage
                      error={studentSearchError}
                      fallback="Could not find students"
                    />
                  </div>
                )}
                <div className={`${panelClass} space-y-4`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-semibold">{tr("Add students")}</h3>
                    {glass ? (
                      <GlassButton
                        type="button"
                        className="min-h-11"
                        icon={<UserPlus size={16} />}
                        disabled={busy}
                        onClick={() => {
                          setAccountOpen(!accountOpen);
                          setAccountError("");
                          setAccount({
                            name: "",
                            email: "",
                            password: accountOpen ? "" : generateStudentPassword(),
                          });
                        }}
                      >
                        {accountOpen ? "Cancel new account" : "Create new student"}
                      </GlassButton>
                    ) : (
                      <button
                        className={secondary}
                        disabled={busy}
                        onClick={() => {
                          setAccountOpen(!accountOpen);
                          setAccountError("");
                          setAccount({
                            name: "",
                            email: "",
                            password: accountOpen ? "" : generateStudentPassword(),
                          });
                        }}
                      >
                        <UserPlus size={16} />{" "}
                        {accountOpen ? "Cancel new account" : "Create new student"}
                      </button>
                    )}
                  </div>
                  {accountOpen && (
                    <form
                      ref={accountForm}
                      className={
                        glass
                          ? "space-y-4 rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
                          : "space-y-4 rounded-xl border border-sky-200 bg-sky-50 p-4"
                      }
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (busy || !studentAccountReady(account)) return;
                        setAccountError("");
                        const email = account.email.trim().toLowerCase();
                        if (!account.name.trim()) {
                          setAccountError("Enter the student’s full name");
                          return;
                        }
                        if (directory.some((s) => s.email?.trim().toLowerCase() === email)) {
                          setAccountError(
                            "This email already belongs to a student. Add the existing student below.",
                          );
                          return;
                        }
                        setBusy(true);
                        try {
                          const result = await createAccount({
                            ...account,
                            name: account.name.trim(),
                            email,
                          });
                          const person = {
                            id: result.id,
                            name: account.name.trim(),
                            email,
                            status: "active",
                          };
                          setCreated((current) => [...current, person]);
                          setCredentials((current) => ({
                            ...current,
                            [person.id]: { email, password: account.password },
                          }));
                          setDraft((current) => ({
                            ...current,
                            students: [...current.students, setupStudent(person)],
                          }));
                          setAccount({ name: "", email: "", password: "" });
                          setAccountOpen(false);
                          setReview(null);
                          setCommands([]);
                          onAccountCreated?.(person);
                        } catch (failure) {
                          setAccountError(
                            failure instanceof Error
                              ? failure.message
                              : "Could not create the student account",
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <h4
                        className={`font-semibold ${glass ? "text-[var(--lg-foreground)]" : "text-sky-950"}`}
                      >
                        {tr("New student account")}
                      </h4>
                      <p
                        className={`text-sm leading-6 ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
                      >
                        {tr(
                          "Saved immediately (enrollment and payments save with the cohort). Copy the login details after creating.",
                        )}
                      </p>
                      {accountError && (
                        <div role="alert" className="text-sm text-red-800">
                          <PortalErrorMessage
                            error={accountError}
                            fallback="Could not save account"
                          />
                        </div>
                      )}
                      <Field label="Full name">
                        {glass ? (
                          <GlassInput
                            size="lg"
                            className="mt-2"
                            autoComplete="name"
                            required
                            disabled={busy}
                            value={account.name}
                            onValueChange={(value) => setAccount({ ...account, name: value })}
                          />
                        ) : (
                          <input
                            className={input}
                            autoComplete="name"
                            required
                            disabled={busy}
                            value={account.name}
                            onChange={(e) => setAccount({ ...account, name: e.target.value })}
                          />
                        )}
                      </Field>
                      <Field label="Email">
                        {glass ? (
                          <GlassInput
                            size="lg"
                            className="mt-2"
                            type="email"
                            autoComplete="off"
                            required
                            disabled={busy}
                            value={account.email}
                            onValueChange={(value) => setAccount({ ...account, email: value })}
                          />
                        ) : (
                          <input
                            className={input}
                            type="email"
                            autoComplete="off"
                            required
                            disabled={busy}
                            value={account.email}
                            onChange={(e) => setAccount({ ...account, email: e.target.value })}
                          />
                        )}
                      </Field>
                      <StudentPasswordField
                        value={account.password}
                        disabled={busy}
                        onChange={(password) => setAccount({ ...account, password })}
                      />
                      {glass ? (
                        <GlassButton
                          type="submit"
                          variant="filled"
                          className="min-h-11"
                          loading={busy}
                          disabled={busy || !studentAccountReady(account)}
                        >
                          {busy ? "Creating account…" : "Create account & add"}
                        </GlassButton>
                      ) : (
                        <button
                          type="submit"
                          className={primary}
                          disabled={busy || !studentAccountReady(account)}
                        >
                          {busy ? "Creating account…" : "Create account & add"}
                        </button>
                      )}
                    </form>
                  )}
                  <Field label="Find an existing student">
                    {glass ? (
                      <GlassSearchField
                        size="lg"
                        clearable
                        className="mt-2 w-full"
                        value={search}
                        onValueChange={setSearch}
                        placeholder={tr(teacherId ? "Search by name" : "Search by name or email")}
                      />
                    ) : (
                      <div className="relative">
                        <Search size={16} className="absolute left-3 top-5 text-slate-500" />
                        <input
                          className={`${input} pl-9`}
                          type="search"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder={tr(teacherId ? "Search by name" : "Search by name or email")}
                        />
                      </div>
                    )}
                  </Field>
                  {available.length > 1 &&
                    (glass ? (
                      <GlassButton
                        type="button"
                        className="min-h-11"
                        icon={<Plus size={16} />}
                        onClick={() =>
                          update({
                            students: [
                              ...draft.students,
                              ...available.map((student) => setupStudent(student)),
                            ],
                          })
                        }
                      >
                        {tr("Add all {count} matching students", {
                          count: number(available.length),
                        })}
                      </GlassButton>
                    ) : (
                      <button
                        className={secondary}
                        onClick={() =>
                          update({
                            students: [
                              ...draft.students,
                              ...available.map((student) => setupStudent(student)),
                            ],
                          })
                        }
                      >
                        <Plus size={16} />{" "}
                        {tr("Add all {count} matching students", {
                          count: number(available.length),
                        })}
                      </button>
                    ))}
                  <div
                    className={
                      glass
                        ? "max-h-72 divide-y divide-[var(--lg-separator)] overflow-y-auto rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)]"
                        : "max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200"
                    }
                  >
                    {available.map((student) => (
                      <div key={student.id} className="flex items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{student.name}</p>
                          <p
                            className={`break-all text-xs ${glass ? "text-[var(--lg-muted)]" : "text-slate-600"}`}
                          >
                            {student.email}
                          </p>
                        </div>
                        {glass ? (
                          <GlassButton
                            type="button"
                            size="sm"
                            className="min-h-11"
                            icon={<Plus size={16} />}
                            aria-label={tr("Add {value0}", { value0: student.name })}
                            onClick={() =>
                              update({ students: [...draft.students, setupStudent(student)] })
                            }
                          >
                            {tr("Add")}
                          </GlassButton>
                        ) : (
                          <button
                            className={secondary}
                            aria-label={tr("Add {value0}", { value0: student.name })}
                            onClick={() =>
                              update({ students: [...draft.students, setupStudent(student)] })
                            }
                          >
                            <Plus size={16} />
                            {tr("Add")}
                          </button>
                        )}
                      </div>
                    ))}
                    {!available.length && (
                      <p className="p-4 text-sm text-slate-600">
                        {search
                          ? "No matching students. Try another search or create an account."
                          : "All available students are added. You can create another account above."}
                      </p>
                    )}
                  </div>
                </div>
                <section className={`${panelClass} space-y-4`}>
                  <h3 className="font-semibold">
                    {tr("Selected students ({value0})", { value0: draft.students.length })}
                  </h3>
                  {!draft.students.length && (
                    <p className="text-sm text-slate-600">
                      {tr("Choose students now, or add them after creating the cohort.")}
                    </p>
                  )}
                  {draft.students.map((student) => (
                    <div
                      key={student.id}
                      className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4"
                    >
                      <div className="min-w-36 flex-1">
                        <p className="text-sm font-semibold">{student.name}</p>
                        <p className="mt-1 break-all text-xs text-slate-600">{student.email}</p>
                        {created.some((s) => s.id === student.id) && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-emerald-800">
                            <Check size={13} />
                            {tr("Account created")}
                          </p>
                        )}
                        {credentials[student.id] && (
                          <StudentLoginLinkDialog
                            student={{ id: student.id, name: student.name, status: "active" }}
                            credentials={credentials[student.id]}
                            sharedLink={loginLinks[student.id] ?? null}
                            onLinkChange={rememberLoginLink}
                          />
                        )}
                      </div>
                      <div className="w-full min-w-0 sm:w-44">
                        <Field
                          label={`Joining date for ${student.name}`}
                          hint={`Default: ${date(draft.start)}`}
                        >
                          {glass ? (
                            <GlassInput
                              size="lg"
                              className="mt-2"
                              type="date"
                              min={draft.start}
                              max={draft.end || undefined}
                              value={student.from}
                              onValueChange={(value) => updateStudent(student.id, { from: value })}
                            />
                          ) : (
                            <input
                              className={input}
                              type="date"
                              min={draft.start}
                              max={draft.end || undefined}
                              value={student.from}
                              onChange={(e) => updateStudent(student.id, { from: e.target.value })}
                            />
                          )}
                        </Field>
                      </div>
                      {glass ? (
                        <GlassButton
                          type="button"
                          size="md"
                          className="aura-glass-icon min-h-11"
                          icon={<Trash2 size={16} />}
                          aria-label={`Remove ${student.name} from cohort`}
                          onClick={() =>
                            update({ students: draft.students.filter((s) => s.id !== student.id) })
                          }
                        />
                      ) : (
                        <button
                          className={secondary}
                          aria-label={`Remove ${student.name} from cohort`}
                          onClick={() =>
                            update({ students: draft.students.filter((s) => s.id !== student.id) })
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </section>
              </>
            )}
            {step === 3 && (
              <>
                <section className={`${panelClass} space-y-5`}>
                  <h3 className="font-semibold">{tr("Shared tuition")}</h3>
                  <p className="text-sm text-slate-600">
                    {tr(
                      "Applies to every student unless you set an individual price below. Enter 0 for free tuition.",
                    )}
                  </p>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Full cohort price">
                      {glass ? (
                        <GlassInput
                          size="lg"
                          className="mt-2"
                          type="number"
                          min={0}
                          step={moneyStep(draft.currency)}
                          value={draft.amount}
                          onValueChange={(value) => update({ amount: value })}
                          placeholder="0.00"
                        />
                      ) : (
                        <input
                          className={input}
                          type="number"
                          min={0}
                          step={moneyStep(draft.currency)}
                          value={draft.amount}
                          onChange={(e) => update({ amount: e.target.value })}
                          placeholder="0.00"
                        />
                      )}
                    </Field>
                    <Field label="Currency">
                      <CurrencySelect
                        className={input}
                        label="Currency"
                        value={draft.currency}
                        onChange={(currency) => update({ currency })}
                      />
                    </Field>
                    <Field label="Price applies">
                      {glass ? (
                        <GlassClassSelect
                          label={tr("Price applies")}
                          className="mt-2 w-full"
                          value={draft.basis}
                          onValueChange={(value) =>
                            update({ basis: value as CohortSetupDraft["basis"] })
                          }
                          options={Object.entries(basisLabels).map(([value, label]) => ({
                            value,
                            label: tr(label),
                          }))}
                        />
                      ) : (
                        <select
                          className={input}
                          value={draft.basis}
                          onChange={(e) =>
                            update({ basis: e.target.value as CohortSetupDraft["basis"] })
                          }
                        >
                          {Object.entries(basisLabels).map(([value, label]) => (
                            <option key={value} value={value}>
                              {tr(label)}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                    {draft.basis === "package" && (
                      <Field label="Lessons per package">
                        {glass ? (
                          <GlassInput
                            size="lg"
                            className="mt-2"
                            type="number"
                            min={1}
                            step={1}
                            value={draft.units}
                            onValueChange={(value) => update({ units: value })}
                          />
                        ) : (
                          <input
                            className={input}
                            type="number"
                            min={1}
                            step={1}
                            value={draft.units}
                            onChange={(e) => update({ units: e.target.value })}
                          />
                        )}
                      </Field>
                    )}
                    <Field
                      label="Payment due (days in advance)"
                      hint="0 means payment is due on the lesson or charge date."
                    >
                      {glass ? (
                        <GlassInput
                          size="lg"
                          className="mt-2"
                          type="number"
                          min={0}
                          max={365}
                          value={draft.dueDays}
                          onValueChange={(value) => update({ dueDays: value })}
                        />
                      ) : (
                        <input
                          className={input}
                          type="number"
                          min={0}
                          max={365}
                          value={draft.dueDays}
                          onChange={(e) => update({ dueDays: e.target.value })}
                        />
                      )}
                    </Field>
                  </div>
                  {draft.basis === "month" && (
                    <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-950">
                      {tr(
                        "Monthly tuition covers the whole cohort. Partial months follow the existing subscription rules.",
                      )}
                    </p>
                  )}
                </section>
                <section className={`${panelClass} space-y-5`}>
                  <h3 className="font-semibold">{tr("Student prices & payments")}</h3>
                  <p className="text-sm leading-6 text-slate-600">
                    {tr(
                      "Leave blank to use the full cohort price. Only record money already received — this does not charge the student.",
                    )}
                  </p>
                  {!draft.students.length && (
                    <p className="text-sm text-slate-600">
                      {tr("Add students in the previous step to set their prices and payments.")}
                    </p>
                  )}
                  {draft.students.map((student) => (
                    <section
                      key={student.id}
                      aria-label={tr("{student} payment settings", { student: student.name })}
                      className={
                        glass
                          ? "space-y-4 rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
                          : "space-y-4 rounded-xl border border-slate-200 p-4"
                      }
                    >
                      <h4 className="text-sm font-semibold">{student.name}</h4>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <Field
                          label={tr("Discounted price for {student} ({currency})", {
                            student: student.name,
                            currency: draft.currency,
                          })}
                        >
                          {glass ? (
                            <GlassInput
                              size="lg"
                              className="mt-2"
                              type="number"
                              min={0}
                              step={moneyStep(draft.currency)}
                              max={draft.amount || undefined}
                              placeholder={draft.amount || "Full cohort price"}
                              value={student.amount}
                              onValueChange={(value) =>
                                updateStudent(student.id, { amount: value })
                              }
                            />
                          ) : (
                            <input
                              className={input}
                              type="number"
                              min={0}
                              step={moneyStep(draft.currency)}
                              max={draft.amount || undefined}
                              placeholder={draft.amount || "Full cohort price"}
                              value={student.amount}
                              onChange={(e) =>
                                updateStudent(student.id, { amount: e.target.value })
                              }
                            />
                          )}
                        </Field>
                        <div className="space-y-2">
                          <p className="text-sm font-medium">{tr("Calculated discount")}</p>
                          <output
                            className="block py-2 text-sm font-semibold"
                            aria-label={tr("Calculated discount for {student}", {
                              student: student.name,
                            })}
                          >
                            {discountFromPrices(
                              Number(draft.amount),
                              Number(student.amount.trim() || draft.amount),
                            )}
                            %
                          </output>
                        </div>
                        <Field
                          label={tr("Already paid by {student} ({currency})", {
                            student: student.name,
                            currency: draft.currency,
                          })}
                        >
                          {glass ? (
                            <GlassInput
                              size="lg"
                              className="mt-2"
                              type="number"
                              min={0}
                              step={moneyStep(draft.currency)}
                              value={student.paid}
                              onValueChange={(value) => updateStudent(student.id, { paid: value })}
                            />
                          ) : (
                            <input
                              className={input}
                              type="number"
                              min={0}
                              step={moneyStep(draft.currency)}
                              value={student.paid}
                              onChange={(e) => updateStudent(student.id, { paid: e.target.value })}
                            />
                          )}
                        </Field>
                        {Number(student.paid) > 0 && (
                          <>
                            <Field
                              label={tr("Payment date for {student}", { student: student.name })}
                              hint="Dates are recorded in UTC."
                            >
                              {glass ? (
                                <GlassInput
                                  size="lg"
                                  className="mt-2"
                                  type="date"
                                  max={new Date().toISOString().slice(0, 10)}
                                  value={student.paymentDate}
                                  onValueChange={(value) =>
                                    updateStudent(student.id, { paymentDate: value })
                                  }
                                />
                              ) : (
                                <input
                                  className={input}
                                  type="date"
                                  max={new Date().toISOString().slice(0, 10)}
                                  value={student.paymentDate}
                                  onChange={(e) =>
                                    updateStudent(student.id, { paymentDate: e.target.value })
                                  }
                                />
                              )}
                            </Field>
                            <div className="sm:col-span-2">
                              <Field
                                label={tr("Receipt reference for {student}", {
                                  student: student.name,
                                })}
                              >
                                {glass ? (
                                  <GlassInput
                                    size="lg"
                                    className="mt-2"
                                    value={student.reference}
                                    onValueChange={(value) =>
                                      updateStudent(student.id, { reference: value })
                                    }
                                    placeholder={tr("Bank transfer or receipt number")}
                                  />
                                ) : (
                                  <input
                                    className={input}
                                    value={student.reference}
                                    onChange={(e) =>
                                      updateStudent(student.id, { reference: e.target.value })
                                    }
                                    placeholder={tr("Bank transfer or receipt number")}
                                  />
                                )}
                              </Field>
                            </div>
                          </>
                        )}
                      </div>
                    </section>
                  ))}
                </section>
                {!teacherId && teacherIds.length > 0 && (
                  <section className={`${panelClass} space-y-5`}>
                    <h3 className="font-semibold">{tr("Teacher compensation")}</h3>
                    <p className="text-sm text-slate-600">
                      {tr(
                        "One rate per teacher for this cohort. Leave blank to agree on compensation later; enter 0 for unpaid teaching.",
                      )}
                    </p>
                    {teacherIds.map((id) => {
                      const rate = draft.rates[id] ?? {
                        amount: "",
                        currency: draft.currency,
                        basis: "lesson" as const,
                      };
                      const change = (values: Partial<typeof rate>) =>
                        update({ rates: { ...draft.rates, [id]: { ...rate, ...values } } });
                      return (
                        <div
                          key={id}
                          className={`space-y-3 border-t pt-4 ${glass ? "border-[var(--lg-separator)]" : "border-slate-100"}`}
                        >
                          <h4 className="text-sm font-semibold">{personName(id)}</h4>
                          <div className="grid gap-4 sm:grid-cols-3">
                            <Field label={tr("Rate for {teacher}", { teacher: personName(id) })}>
                              {glass ? (
                                <GlassInput
                                  size="lg"
                                  className="mt-2"
                                  type="number"
                                  min={0}
                                  step={moneyStep(rate.currency)}
                                  value={rate.amount}
                                  onValueChange={(value) => change({ amount: value })}
                                  placeholder="Set later"
                                />
                              ) : (
                                <input
                                  className={input}
                                  type="number"
                                  min={0}
                                  step={moneyStep(rate.currency)}
                                  value={rate.amount}
                                  onChange={(e) => change({ amount: e.target.value })}
                                  placeholder="Set later"
                                />
                              )}
                            </Field>
                            <Field
                              label={tr("Currency for {teacher}", { teacher: personName(id) })}
                            >
                              <CurrencySelect
                                className={input}
                                label={tr("Currency for {teacher}", { teacher: personName(id) })}
                                value={rate.currency}
                                onChange={(currency) => change({ currency })}
                              />
                            </Field>
                            <Field
                              label={tr("Rate basis for {teacher}", { teacher: personName(id) })}
                            >
                              {glass ? (
                                <GlassClassSelect
                                  label={tr("Rate basis for {teacher}", {
                                    teacher: personName(id),
                                  })}
                                  className="mt-2 w-full"
                                  value={rate.basis}
                                  onValueChange={(value) =>
                                    change({ basis: value as "hour" | "lesson" })
                                  }
                                  options={[
                                    { value: "hour", label: tr("Per hour") },
                                    { value: "lesson", label: tr("Per lesson") },
                                  ]}
                                />
                              ) : (
                                <select
                                  className={input}
                                  value={rate.basis}
                                  onChange={(e) =>
                                    change({ basis: e.target.value as "hour" | "lesson" })
                                  }
                                >
                                  <option value="hour">{tr("Per hour")}</option>
                                  <option value="lesson">{tr("Per lesson")}</option>
                                </select>
                              )}
                            </Field>
                          </div>
                        </div>
                      );
                    })}
                  </section>
                )}
              </>
            )}
            {step === 4 && (
              <>
                <section className={`${panelClass} space-y-4`}>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-lg font-semibold">{draft.name}</h3>
                    {glass ? (
                      <GlassButton type="button" className="min-h-11" onClick={() => edit(0)}>
                        {tr("Edit details")}
                      </GlassButton>
                    ) : (
                      <button className={secondary} onClick={() => edit(0)}>
                        {tr("Edit details")}
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-slate-600">
                    {date(draft.start)} → {draft.end ? date(draft.end) : tr("Ongoing")} ·{" "}
                    {draft.timezone}
                    {draft.level ? ` · ${draft.level}` : ""}
                    {` · ${tr(courseLanguageName(draft.languageCode))}`}
                  </p>
                  {!teacherId && (
                    <p className="text-sm text-slate-600">
                      {draft.endRule === "date"
                        ? "Date or ongoing"
                        : `${draft.target} ${draft.endRule === "sessions" ? "lessons" : "teaching minutes"}`}
                      {!teacherId &&
                        (draft.payExcusedStudents
                          ? " · Full teacher pay for excused students"
                          : " · Teacher pay adjusts for excused students")}
                    </p>
                  )}
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    {learningFeatureKeys.map((key) => (
                      <div
                        key={key}
                        className="flex justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2"
                      >
                        <dt>{tr(learningFeatureLabels[key])}</dt>
                        <dd className="font-medium">
                          {tr(draft.learningFeatures[key] ? "Enabled" : "Disabled")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <div className="space-y-3 border-t border-slate-100 pt-4">
                    {draft.timetables.map((t) => (
                      <div key={t.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                        <p className="font-semibold">{t.subject}</p>
                        <p className="mt-1 text-slate-600">
                          {t.days
                            .map((d) =>
                              new Intl.DateTimeFormat(intlLocale, {
                                weekday: "short",
                                timeZone: "UTC",
                              }).format(new Date(Date.UTC(2026, 0, 4 + d))),
                            )
                            .join(", ")}{" "}
                          · {t.time} · {t.minutes} {tr("min")} · {recurrenceLabel(Number(t.every))}
                        </p>
                        <p className="mt-1 text-slate-600">
                          {date(t.from || draft.start)} →{" "}
                          {t.end || draft.end ? date(t.end || draft.end) : tr("Ongoing")} ·{" "}
                          {t.teachers.map(personName).join(", ") || tr("Teacher to be assigned")}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {glass ? (
                      <>
                        <GlassButton type="button" className="min-h-11" onClick={() => edit(1)}>
                          {tr("Edit timetables")}
                        </GlassButton>
                        <GlassButton type="button" className="min-h-11" onClick={() => edit(2)}>
                          {tr("Edit students")}
                        </GlassButton>
                        <GlassButton type="button" className="min-h-11" onClick={() => edit(3)}>
                          {tr("Edit payments")}
                        </GlassButton>
                      </>
                    ) : (
                      <>
                        <button className={secondary} onClick={() => edit(1)}>
                          {tr("Edit timetables")}
                        </button>
                        <button className={secondary} onClick={() => edit(2)}>
                          {tr("Edit students")}
                        </button>
                        <button className={secondary} onClick={() => edit(3)}>
                          {tr("Edit payments")}
                        </button>
                      </>
                    )}
                  </div>
                </section>
                <section className={`${panelClass} space-y-4`}>
                  <h3 className="font-semibold">{tr("Ready to create")}</h3>
                  <p className="text-sm text-slate-600">
                    {teacherId ? (
                      `${count("students", draft.students.length)} · ${tr("You are the teacher")}`
                    ) : (
                      <>
                        {countLabel(draft.students.length, "student")} ·{" "}
                        {setupPrice(setupMoney(draft.amount, draft.currency), draft.currency)} ·{" "}
                        {basisLabels[draft.basis]}
                        {draft.basis === "package" ? ` (${draft.units} lessons)` : ""}
                      </>
                    )}
                  </p>
                  <Field label="After creation">
                    {glass ? (
                      <GlassClassSelect
                        label={tr("After creation")}
                        className="mt-2 w-full"
                        value={draft.status}
                        onValueChange={(value) => update({ status: value as "draft" | "active" })}
                        options={[
                          {
                            value: "active",
                            label: tr("Activate cohort — publish its teaching plan"),
                          },
                          {
                            value: "draft",
                            label: tr("Keep as draft — finish setup later"),
                          },
                        ]}
                      />
                    ) : (
                      <select
                        className={input}
                        value={draft.status}
                        onChange={(e) => {
                          update({ status: e.target.value as "draft" | "active" });
                        }}
                      >
                        <option value="active">
                          {tr("Activate cohort — publish its teaching plan")}
                        </option>
                        <option value="draft">{tr("Keep as draft — finish setup later")}</option>
                      </select>
                    )}
                  </Field>
                  {!draft.students.length && (
                    <p className="text-sm text-amber-900">
                      {tr(
                        teacherId
                          ? "No students selected. You can add them after creating the cohort."
                          : "No students selected. Enrollment and student charges will begin when you add students.",
                      )}
                    </p>
                  )}
                  {!teacherId && teacherIds.some((id) => !draft.rates[id]?.amount.trim()) && (
                    <p className="text-sm text-amber-900">
                      {tr(
                        "Some teacher rates are still to be agreed. Set them before approving earnings.",
                      )}
                    </p>
                  )}
                  {created.length > 0 && (
                    <p className="text-sm text-slate-600">
                      {tr("New student accounts already saved: {count}.", {
                        count: number(created.length),
                      })}
                    </p>
                  )}
                </section>
                {busy &&
                  !review &&
                  (glass ? (
                    <div
                      role="status"
                      className="flex items-center gap-2 text-sm text-[var(--lg-muted)]"
                    >
                      <GlassSpinner size="sm" aria-hidden="true" />
                      <span>{tr("Checking lessons, conflicts, and payment balances…")}</span>
                    </div>
                  ) : (
                    <p role="status" className="text-sm text-slate-600">
                      {tr("Checking lessons, conflicts, and payment balances…")}
                    </p>
                  ))}
                {review && (
                  <section className={`${panelClass} space-y-5`}>
                    <h3 className="font-semibold">{tr("Lesson & payment preview")}</h3>
                    <p className="text-sm text-slate-600">
                      {tr("Lessons in the current forecast: {count}.", {
                        count: number(
                          review.lessons.filter((l) => l.after.courseId === draft.id).length,
                        ),
                      })}{" "}
                      {tr(
                        draft.end
                          ? "Lessons follow your teaching dates."
                          : "Ongoing cohorts use a rolling forecast, so these totals cover the current forecast only.",
                      )}
                    </p>
                    <details>
                      <summary className="cursor-pointer text-sm font-semibold text-sky-900">
                        {tr("View generated lessons")}
                      </summary>
                      <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-slate-100">
                        {review.lessons
                          .filter((l) => l.after.courseId === draft.id)
                          .map((l) => (
                            <p key={l.id} className="py-3 text-sm">
                              {draft.timetables.find((t) => t.id === l.after.subjectId)?.subject} ·{" "}
                              {localTime(l.after.startsAt, draft.timezone)} {draft.timezone} ·{" "}
                              {l.after.minutes} {tr("min")}
                            </p>
                          ))}
                      </div>
                    </details>
                    {draft.students.map((student) => (
                      <div key={student.id} className="rounded-xl bg-slate-50 p-4 text-sm">
                        <p className="font-semibold">{student.name}</p>
                        <p className="mt-1 text-slate-600">
                          {tr("Joins {date} · {price} · {basis} · {discount}% discount", {
                            date: date(student.from || draft.start),
                            price: `${student.amount.trim() || draft.amount} ${draft.currency}`,
                            basis: tr(basisLabels[draft.basis]),
                            discount: number(
                              discountFromPrices(
                                Number(draft.amount),
                                Number(student.amount.trim() || draft.amount),
                              ),
                            ),
                          })}
                        </p>
                        {Number(student.paid) > 0 && (
                          <p className="mt-1 text-slate-600">
                            {tr("Payment received: {amount} · {date} · {reference}", {
                              amount: `${student.paid} ${draft.currency}`,
                              date: date(student.paymentDate),
                              reference: student.reference,
                            })}
                          </p>
                        )}
                        {review.after
                          .filter((a) => a.courseId === draft.id && a.studentId === student.id)
                          .map((a) => (
                            <p key={a.currency} className="mt-2">
                              {tr("Outstanding: {outstanding} · Credit: {credit}", {
                                outstanding: setupPrice(a.outstanding, a.currency),
                                credit: setupPrice(a.credit, a.currency),
                              })}
                            </p>
                          ))}
                      </div>
                    ))}

                    {!teacherId &&
                      teacherIds.map((id) => {
                        const rate = draft.rates[id];
                        return (
                          <p key={id} className="text-sm">
                            <span className="font-semibold">{personName(id)}</span> ·{" "}
                            {rate?.amount.trim()
                              ? `${rate.amount} ${rate.currency} per ${rate.basis}`
                              : "Rate to be agreed"}
                          </p>
                        );
                      })}
                    {reviewIssues.length > 0 && (
                      <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                        <h4 className="font-semibold">{tr("Review these warnings")}</h4>
                        <ul className="list-disc space-y-2 pl-5">
                          {reviewIssues.map((issue, i) => (
                            <li key={i}>{issue}</li>
                          ))}
                        </ul>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3">
                          <input
                            className="h-4 w-4"
                            type="checkbox"
                            checked={acknowledged}
                            onChange={(e) => setAcknowledged(e.target.checked)}
                          />
                          {tr("I have reviewed these warnings.")}
                        </label>
                      </div>
                    )}
                  </section>
                )}
                {!review &&
                  !busy &&
                  (glass ? (
                    <GlassButton
                      type="button"
                      variant="filled"
                      className="min-h-11"
                      onClick={() => void prepare()}
                    >
                      {tr("Update preview")}
                      <ArrowRight size={16} />
                    </GlassButton>
                  ) : (
                    <button className={primary} onClick={() => void prepare()}>
                      {tr("Update preview")}
                      <ArrowRight size={16} />
                    </button>
                  ))}
              </>
            )}
          </fieldset>
        </div>
        <aside
          className={`${panelClass} hidden space-y-5 xl:sticky xl:top-6 xl:block`}
          aria-label={tr("Setup summary")}
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            {tr("Your cohort at a glance")}
          </p>
          <h3 className="break-words font-serif text-xl text-slate-900">
            {draft.name || tr("New cohort")}
          </h3>
          <p className="text-sm text-slate-600">
            {date(draft.start)} → {draft.end ? date(draft.end) : tr("Ongoing")}
            <br />
            {draft.timezone}
          </p>
          <dl className="space-y-3 text-sm">
            {[
              ["Timetables", draft.timetables.length],
              ["Students", draft.students.length],
              ["Teachers", teacherIds.length],
            ].map(([label, count]) => (
              <div key={label} className="flex justify-between">
                <dt className="text-slate-600">{tr(String(label))}</dt>
                <dd className="font-semibold text-slate-900">{count}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-slate-100 pt-4 text-xs leading-5 text-slate-600">
            {tr(
              teacherId
                ? "Saved together on creation. Afterward, only admins can change payments."
                : "Cohort settings save after review; new student accounts save immediately.",
            )}
          </p>
        </aside>
      </div>
      <div
        className={
          glass
            ? "portal-card sticky bottom-0 z-10 flex flex-wrap justify-between gap-3 rounded-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            : "sticky bottom-0 z-10 flex flex-wrap justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        }
      >
        {glass ? (
          <>
            <GlassButton
              type="button"
              className="min-h-11"
              icon={<ArrowLeft size={16} />}
              disabled={busy || step === 0}
              onClick={() => edit(visibleSteps[stepPosition - 1].index)}
            >
              {tr("Back")}
            </GlassButton>
            {step < 4 ? (
              <GlassButton
                type="button"
                variant="filled"
                className="min-h-11"
                loading={busy}
                disabled={busy}
                onClick={() => {
                  if (step === 2 && Object.values(account).some(Boolean)) {
                    setAccountOpen(true);
                    setAccountError(
                      "Finish creating the student account or cancel it before continuing.",
                    );
                    accountForm.current?.scrollIntoView({ block: "center" });
                    return;
                  }
                  void next();
                }}
              >
                {busy
                  ? tr(step === 3 ? "Preparing review…" : "Saving…")
                  : step === 3
                    ? tr("Review cohort")
                    : tr(`Continue to ${visibleSteps[stepPosition + 1].title.toLowerCase()}`)}
                <ArrowRight size={16} />
              </GlassButton>
            ) : (
              <GlassButton
                type="button"
                variant="filled"
                className="min-h-11"
                loading={busy}
                icon={<Check size={16} />}
                disabled={busy || !review || (reviewIssues.length > 0 && !acknowledged)}
                onClick={() => {
                  if (teacherId && draft.students.length > 0) {
                    setSharingConfirmed(false);
                    setSharingOpen(true);
                  } else {
                    void save();
                  }
                }}
              >
                {busy
                  ? tr("Creating cohort…")
                  : draft.status === "active"
                    ? tr("Create & activate")
                    : tr("Create draft")}
              </GlassButton>
            )}
          </>
        ) : (
          <>
            <button
              className={secondary}
              disabled={busy || step === 0}
              onClick={() => edit(visibleSteps[stepPosition - 1].index)}
            >
              <ArrowLeft size={16} />
              {tr("Back")}
            </button>
            {step < 4 ? (
              <button
                className={primary}
                disabled={busy}
                onClick={() => {
                  if (step === 2 && Object.values(account).some(Boolean)) {
                    setAccountOpen(true);
                    setAccountError(
                      "Finish creating the student account or cancel it before continuing.",
                    );
                    accountForm.current?.scrollIntoView({ block: "center" });
                    return;
                  }
                  void next();
                }}
              >
                {busy
                  ? tr(step === 3 ? "Preparing review…" : "Saving…")
                  : step === 3
                    ? tr("Review cohort")
                    : tr(`Continue to ${visibleSteps[stepPosition + 1].title.toLowerCase()}`)}
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                className={primary}
                disabled={busy || !review || (reviewIssues.length > 0 && !acknowledged)}
                onClick={() => {
                  if (teacherId && draft.students.length > 0) {
                    setSharingConfirmed(false);
                    setSharingOpen(true);
                  } else {
                    void save();
                  }
                }}
              >
                <Check size={16} />
                {busy
                  ? tr("Creating cohort…")
                  : draft.status === "active"
                    ? tr("Create & activate")
                    : tr("Create draft")}
              </button>
            )}
          </>
        )}
      </div>
      {glass ? (
        <GlassModal
          open={sharingOpen}
          onOpenChange={(open) => {
            setSharingOpen(open);
            if (!open) setSharingConfirmed(false);
          }}
          role="dialog"
          size="lg"
          className="aura-glass-overlay-modal aura-evaluation-modal"
        >
          <GlassModal.Header>
            <GlassModal.Title>
              {tr("Have you shared the students’ login details?")}
            </GlassModal.Title>
            <GlassModal.Close aria-label={tr("Close")} data-side="far" />
          </GlassModal.Header>
          <GlassModal.Body className="aura-overlay-body">
            <p className="aura-overlay-description">
              {tr(
                "Copy and send each new student their login details now — passwords are only shown during this session.",
              )}
            </p>
            <div className="min-w-0 space-y-4">
              {[...draft.students]
                .sort((a, b) => Number(!!credentials[b.id]) - Number(!!credentials[a.id]))
                .map((student) => (
                  <StudentLoginDetails
                    key={student.id}
                    student={student}
                    credentials={credentials[student.id]}
                    sharedLink={loginLinks[student.id] ?? null}
                    onLinkChange={rememberLoginLink}
                  />
                ))}
            </div>
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0"
                  checked={sharingConfirmed}
                  onChange={(event) => setSharingConfirmed(event.target.checked)}
                />
                {tr("I have shared the login details with all students who need them.")}
              </label>
              <div className="flex flex-wrap justify-end gap-3">
                <GlassButton
                  type="button"
                  onClick={() => {
                    setSharingOpen(false);
                    setSharingConfirmed(false);
                  }}
                >
                  {tr("Back to review")}
                </GlassButton>
                <GlassButton
                  type="button"
                  variant="filled"
                  disabled={busy || !sharingConfirmed}
                  onClick={() => void save()}
                >
                  {tr(
                    draft.status === "active"
                      ? "Confirm & create cohort"
                      : "Confirm & create draft",
                  )}
                </GlassButton>
              </div>
            </div>
          </GlassModal.Body>
        </GlassModal>
      ) : (
        <Dialog
          open={sharingOpen}
          onOpenChange={(open) => {
            setSharingOpen(open);
            if (!open) setSharingConfirmed(false);
          }}
        >
          <DialogContent
            closeLabel={tr("Close")}
            className="max-h-[85dvh] max-w-2xl overflow-y-auto"
          >
            <DialogHeader>
              <DialogTitle>{tr("Have you shared the students’ login details?")}</DialogTitle>
              <DialogDescription>
                {tr(
                  "Copy and send each new student their login details now — passwords are only shown during this session.",
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="min-w-0 space-y-4">
              {[...draft.students]
                .sort((a, b) => Number(!!credentials[b.id]) - Number(!!credentials[a.id]))
                .map((student) => (
                  <StudentLoginDetails
                    key={student.id}
                    student={student}
                    credentials={credentials[student.id]}
                    sharedLink={loginLinks[student.id] ?? null}
                    onLinkChange={rememberLoginLink}
                  />
                ))}
            </div>
            <div className="sticky -bottom-6 -mx-6 space-y-3 border-t border-slate-200 bg-white px-6 py-4">
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0"
                  checked={sharingConfirmed}
                  onChange={(event) => setSharingConfirmed(event.target.checked)}
                />
                {tr("I have shared the login details with all students who need them.")}
              </label>
              <div className="flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  className={secondary}
                  onClick={() => {
                    setSharingOpen(false);
                    setSharingConfirmed(false);
                  }}
                >
                  {tr("Back to review")}
                </button>
                <button
                  type="button"
                  className={primary}
                  disabled={busy || !sharingConfirmed}
                  onClick={() => void save()}
                >
                  {tr(
                    draft.status === "active"
                      ? "Confirm & create cohort"
                      : "Confirm & create draft",
                  )}
                </button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {glass ? (
        <GlassDialog
          open={discardOpen}
          onOpenChange={setDiscardOpen}
          role="alertdialog"
          title={tr("Leave cohort setup?")}
          description={
            <>
              {tr(
                ownerId
                  ? "Your progress will be saved. Open New cohort anytime to resume."
                  : "Your unsaved cohort plan will be discarded.",
              )}
              {created.length > 0 && (
                <> {tr("Student accounts you created will remain in the directory.")}</>
              )}
            </>
          }
          actions={
            <>
              <GlassButton type="button" className="min-h-11" onClick={() => setDiscardOpen(false)}>
                {tr("Continue setup")}
              </GlassButton>
              <GlassButton
                type="button"
                destructive
                className="min-h-11"
                loading={busy}
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void persistence
                    .persist()
                    .then(() => {
                      persistence.stop();
                      onClose();
                    })
                    .catch((failure) => {
                      setDiscardOpen(false);
                      setError(failure instanceof Error ? failure.message : "Could not save setup");
                    })
                    .finally(() => setBusy(false));
                }}
              >
                {tr(ownerId ? "Save & leave setup" : "Leave setup")}
              </GlassButton>
            </>
          }
        />
      ) : (
        <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{tr("Leave cohort setup?")}</AlertDialogTitle>
              <AlertDialogDescription>
                {tr(
                  ownerId
                    ? "Your progress will be saved. Open New cohort anytime to resume."
                    : "Your unsaved cohort plan will be discarded.",
                )}
                {created.length > 0 && (
                  <> {tr("Student accounts you created will remain in the directory.")}</>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{tr("Continue setup")}</AlertDialogCancel>
              <AlertDialogAction
                disabled={busy}
                onClick={(event) => {
                  event.preventDefault();
                  setBusy(true);
                  void persistence
                    .persist()
                    .then(() => {
                      persistence.stop();
                      onClose();
                    })
                    .catch((failure) => {
                      setDiscardOpen(false);
                      setError(failure instanceof Error ? failure.message : "Could not save setup");
                    })
                    .finally(() => setBusy(false));
                }}
              >
                {tr(ownerId ? "Save & leave setup" : "Leave setup")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

type CohortSetupProps = Omit<Parameters<typeof CohortSetupForm>[0], "initial" | "ownerId">;
export function CohortSetup(props: CohortSetupProps) {
  const { user, demoMode } = useAuth();
  const ownerId = !demoMode && canUseSupabase() ? user?.id : undefined;
  return <CohortSetupRecovery key={`${user?.id}:${demoMode}`} {...props} ownerId={ownerId} />;
}
function CohortSetupRecovery({ ownerId, ...props }: CohortSetupProps & { ownerId?: string }) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const panelClass = glass ? "portal-card rounded-[22px] p-5 sm:p-6" : panel;
  const [saved, setSaved] = useState<SavedSetupDraft[] | null>(ownerId ? null : []);
  const [chosen, setChosen] = useState<SavedSetupDraft | "new" | null>(null);
  const [discardTarget, setDiscardTarget] = useState<SavedSetupDraft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  usePortalDetail(chosen || saved?.length === 0 ? undefined : tr("Create a cohort"), props.onClose);
  useEffect(() => {
    if (!ownerId) return;
    let alive = true;
    setError("");
    listSetupDrafts(ownerId)
      .then((rows) => {
        if (alive) setSaved(rows);
      })
      .catch((failure) => {
        if (alive)
          setError(failure instanceof Error ? failure.message : "Could not load saved setups");
      });
    return () => {
      alive = false;
    };
  }, [ownerId, attempt]);
  if (chosen || saved?.length === 0)
    return (
      <CohortSetupForm
        key={chosen && chosen !== "new" ? chosen.id : "new"}
        {...props}
        ownerId={ownerId}
        initial={chosen && chosen !== "new" ? chosen : undefined}
      />
    );
  return (
    <div className="space-y-5">
      {glass ? (
        <GlassButton type="button" onClick={props.onClose}>
          {tr("Back to cohorts")}
        </GlassButton>
      ) : (
        <button className={secondary} onClick={props.onClose}>
          {tr("Back to cohorts")}
        </button>
      )}
      <div className="portal-page-heading">
        <h1 className="text-2xl font-semibold">{tr("Saved cohort setups")}</h1>
      </div>
      {error ? (
        <div role="alert" className="space-y-3 text-sm text-red-700">
          <div>
            <PortalErrorMessage error={error} fallback="Could not load saved setups. Try again." />
          </div>
          {glass ? (
            <GlassButton type="button" onClick={() => setAttempt((value) => value + 1)}>
              {tr("Try again")}
            </GlassButton>
          ) : (
            <button className={secondary} onClick={() => setAttempt((value) => value + 1)}>
              {tr("Try again")}
            </button>
          )}
        </div>
      ) : saved === null ? (
        glass ? (
          <div role="status" className="flex items-center gap-2 text-sm text-[var(--lg-muted)]">
            <GlassSpinner size="sm" aria-hidden="true" />
            <span>{tr("Loading saved setups…")}</span>
          </div>
        ) : (
          <p role="status">{tr("Loading saved setups…")}</p>
        )
      ) : (
        <>
          {saved.map((row) => (
            <div key={row.id} className={`${panelClass} space-y-3`}>
              <h2 className="font-semibold">{row.payload.draft.name || tr("Untitled cohort")}</h2>
              <p className="text-sm text-slate-600">
                {tr(steps[row.step].title)} · {new Date(row.updated_at).toLocaleString(intlLocale)}
              </p>
              <div className="flex flex-wrap gap-3">
                {glass ? (
                  <>
                    <GlassButton
                      type="button"
                      variant="glass"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() => setChosen(row)}
                    >
                      {tr("Resume setup")}
                    </GlassButton>
                    <GlassButton
                      type="button"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() => setDiscardTarget(row)}
                    >
                      {tr("Discard saved setup")}
                    </GlassButton>
                  </>
                ) : (
                  <>
                    <button className={primary} disabled={busy} onClick={() => setChosen(row)}>
                      {tr("Resume setup")}
                    </button>
                    <button
                      className={secondary}
                      disabled={busy}
                      onClick={() => setDiscardTarget(row)}
                    >
                      {tr("Discard saved setup")}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {glass ? (
            <GlassButton type="button" disabled={busy} onClick={() => setChosen("new")}>
              {tr("Start a new cohort")}
            </GlassButton>
          ) : (
            <button className={secondary} disabled={busy} onClick={() => setChosen("new")}>
              {tr("Start a new cohort")}
            </button>
          )}
          {glass ? (
            <GlassDialog
              open={Boolean(discardTarget)}
              onOpenChange={(open) => {
                if (!open && !busy) setDiscardTarget(null);
              }}
              role="alertdialog"
              title={tr("Discard saved setup?")}
              description={tr(
                "This permanently deletes the saved setup. Any student accounts you created stay in the directory.",
              )}
              actions={
                <>
                  <GlassButton
                    type="button"
                    className="min-h-11"
                    disabled={busy}
                    onClick={() => setDiscardTarget(null)}
                  >
                    {tr("Keep setup")}
                  </GlassButton>
                  <GlassButton
                    type="button"
                    destructive
                    className="min-h-11"
                    loading={busy}
                    disabled={busy}
                    onClick={() => {
                      if (!discardTarget) return;
                      const target = discardTarget;
                      setBusy(true);
                      void discardSetupDraft(ownerId!, target.id)
                        .then(() => {
                          setSaved((current) => current!.filter((item) => item.id !== target.id));
                          setDiscardTarget(null);
                        })
                        .catch((failure) => {
                          setDiscardTarget(null);
                          setError(
                            failure instanceof Error
                              ? failure.message
                              : "Could not discard saved setup. Try again.",
                          );
                        })
                        .finally(() => setBusy(false));
                    }}
                  >
                    {tr("Discard setup")}
                  </GlassButton>
                </>
              }
            />
          ) : (
            <AlertDialog
              open={Boolean(discardTarget)}
              onOpenChange={(open) => {
                if (!open && !busy) setDiscardTarget(null);
              }}
            >
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{tr("Discard saved setup?")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {tr(
                      "This permanently deletes the saved setup. Any student accounts you created stay in the directory.",
                    )}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={busy}>{tr("Keep setup")}</AlertDialogCancel>
                  <AlertDialogAction
                    disabled={busy}
                    onClick={(event) => {
                      event.preventDefault();
                      if (!discardTarget) return;
                      const target = discardTarget;
                      setBusy(true);
                      void discardSetupDraft(ownerId!, target.id)
                        .then(() => {
                          setSaved((current) => current!.filter((item) => item.id !== target.id));
                          setDiscardTarget(null);
                        })
                        .catch((failure) => {
                          setDiscardTarget(null);
                          setError(
                            failure instanceof Error
                              ? failure.message
                              : "Could not discard saved setup. Try again.",
                          );
                        })
                        .finally(() => setBusy(false));
                    }}
                  >
                    {tr("Discard setup")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </>
      )}
    </div>
  );
}
