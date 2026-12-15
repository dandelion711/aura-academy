import { isInactiveCohort } from "@/lib/cohort-status";
import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { LearningFeaturesSummary } from "./LearningFeaturesSummary";
import { useCallback, useEffect, useId, useState } from "react";
import { ArrowLeft, CalendarDays, ChevronDown, Plus, RefreshCw, Users } from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { ShowInactiveToggle } from "./ShowInactiveToggle";
import { useStudentGlass } from "./StudentPortalShared";
import { isInactiveStudent } from "@/lib/student-status";
import {
  applyCourses,
  findCohortStudents,
  loadCourses,
  reviewCourses,
  type CoursePortalSnapshot,
  type Review,
} from "@/lib/course-platform/api";
import {
  addDays,
  localTime,
  emptyState,
  execute,
  preview,
  type Command,
  type Plan,
} from "@/lib/course-platform/domain";
import { setupPrice } from "@/lib/course-platform/cohort-setup";
import { teacherCanManage, teacherCanRecordPayment } from "@/lib/course-platform/teacher-access";
import { teacherReview } from "@/lib/course-platform/teacher-review";
import { browserTimezone, convertPlanSchedule } from "@/lib/course-platform/timezones";
import { createManagedAccount } from "@/lib/portal-api";
import { RecordPaymentDialog } from "./RecordPaymentDialog";
import { TeacherStudentBilling } from "./TeacherStudentBilling";
import { visibleTeacherStudentBilling } from "@/lib/course-platform/teacher-billing";
import { CohortSetup } from "./CohortSetup";
import { TimezoneSelect } from "./TimezoneSelect";
import { StudentLoginLinkDialog } from "./StudentLoginLinkDialog";
import { TimetablePattern, TimetablePeriod } from "./TimetableSummary";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { formatDisplayDate } from "@/lib/date-time";
import {
  portalPrimaryAction,
  portalSecondaryAction,
  portalDestructiveAction,
} from "./action-styles";
import { StudentPasswordField } from "./StudentPasswordField";
import {
  generateStudentPassword,
  studentAccountReady,
  type StudentCredentials,
} from "@/lib/student-credentials";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  GlassButton,
  GlassInput,
  GlassModal,
  GlassSearchField,
  GlassSpinner,
  GlassSwitch,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
const primary = portalPrimaryAction;
const secondary = portalSecondaryAction;
const input =
  "mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600";
type Editor = {
  kind: "details" | "timezone" | "plan" | "enroll" | "end" | "activate";
  requestId: string;
  values: Record<string, string>;
  plan?: Plan;
  enrollmentId?: string;
};
type Student = { id: string; name: string; status: string };

export function TeacherCohorts({
  onChanged,
  demoMode = false,
  demoStudents = [],
}: {
  onChanged: () => void;
  demoMode?: boolean;
  demoStudents?: { id: string; name: string }[];
}) {
  const { user } = useAuth();
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const fieldId = useId();
  const panelClass = glass ? "portal-card rounded-[22px] p-5 sm:p-6" : panel;
  const [snapshot, setSnapshot] = useState<CoursePortalSnapshot | null>(() =>
    demoMode
      ? {
          state: emptyState(),
          balances: [],
          studentBilling: [],
          now: new Date().toISOString(),
          identities: {},
          people: demoStudents.map((s) => ({ ...s, role: "student" })),
        }
      : null,
  );
  const [selectedId, setSelectedId] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [showInactiveStudents, setShowInactiveStudents] = useState(false);
  const [creating, setCreating] = useState(false);
  const [zone, setZone] = useState("UTC");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [paymentStudentId, setPaymentStudentId] = useState<string | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [commands, setCommands] = useState<Command[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Student[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [newStudentOpen, setNewStudentOpen] = useState(false);
  const [newStudent, setNewStudent] = useState({ name: "", email: "", password: "" });
  const [newStudentError, setNewStudentError] = useState("");
  const [createdStudent, setCreatedStudent] = useState<(Student & StudentCredentials) | null>(null);
  usePortalDetail(
    creating ? undefined : snapshot?.state.courses.find((c) => c.id === selectedId)?.name,
    () => setSelectedId(""),
  );
  const refresh = useCallback(async () => {
    if (demoMode) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setSnapshot(await loadCourses("history"));
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not load cohorts");
    } finally {
      setLoading(false);
    }
  }, [demoMode]);
  useEffect(() => {
    setZone(browserTimezone());
    void refresh();
  }, [refresh]);
  const findStudents = useCallback(
    async (courseId: string | undefined, search: string) =>
      demoMode
        ? demoStudents
            .filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
            .map((s) => ({ ...s, status: "active" }))
        : findCohortStudents(courseId, search),
    [demoMode, demoStudents],
  );
  const findForSetup = useCallback(
    (search: string) => findStudents(undefined, search),
    [findStudents],
  );
  useEffect(() => {
    if (editor?.kind !== "enroll") return;
    let alive = true;
    setSearching(true);
    setSearchError("");
    setFound([]);
    const timer = window.setTimeout(() => {
      findStudents(selectedId, query)
        .then((people) => {
          if (alive) setFound(people);
        })
        .catch((failure) => {
          if (alive)
            setSearchError(failure instanceof Error ? failure.message : "Could not find students");
        })
        .finally(() => {
          if (alive) setSearching(false);
        });
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [editor?.kind, selectedId, query, findStudents]);
  if (!user || user.role !== "teacher") return null;
  const state = snapshot?.state;
  const courses =
    state?.courses.filter(
      (c) =>
        c.createdBy === user.id ||
        teacherCanManage(state, user.id, c.id) ||
        teacherCanRecordPayment(state, user.id, c.id),
    ) ?? [];
  const cohort = courses.find((c) => c.id === selectedId);
  const visibleCourses = courses.filter((c) => showInactive || !isInactiveCohort(c.status));
  const canManage = !!state && !!cohort && teacherCanManage(state, user.id, cohort.id);
  const today = localTime(new Date().toISOString(), cohort?.timezone ?? zone).slice(0, 10);
  const todayInZone = localTime(new Date().toISOString(), zone).slice(0, 10);
  const enrollments =
    state?.enrollments.filter(
      (e) =>
        e.courseId === cohort?.id && (cohort?.status === "finished" || !e.until || e.until > today),
    ) ?? [];
  const plans =
    state?.plans.filter(
      (p) =>
        p.courseId === cohort?.id && (cohort?.status === "finished" || !p.until || p.until > today),
    ) ?? [];
  const name = (id: string) => snapshot?.people?.find((p) => p.id === id)?.name ?? tr("Student");
  const studentStatus = (id: string) => snapshot?.people?.find((p) => p.id === id)?.status;
  const visibleEnrollments = enrollments.filter(
    (e) => showInactiveStudents || !isInactiveStudent(studentStatus(e.studentId)),
  );
  const date = (value: string) => formatDisplayDate(value, intlLocale);
  const openEditor = (value: Omit<Editor, "requestId">) => {
    if (!canManage) return;
    setEditor({ ...value, requestId: crypto.randomUUID() });
    setReview(null);
    setCommands([]);
    setAcknowledged(false);
    setError("");
    setNotice("");
    setQuery("");
    setCreatedStudent(null);
    setNewStudentOpen(false);
  };
  const change = (key: string, value: string) => {
    setEditor((current) =>
      current ? { ...current, values: { ...current.values, [key]: value } } : current,
    );
    setReview(null);
    setCommands([]);
    setAcknowledged(false);
  };
  const createStudent = async () => {
    if (busy || !canManage || !studentAccountReady(newStudent)) return;
    setBusy(true);
    setNewStudentError("");
    try {
      const result = await createManagedAccount({
        role: "student",
        fullName: newStudent.name.trim(),
        email: newStudent.email.trim().toLowerCase(),
        password: newStudent.password,
      });
      const student = { id: result.id, name: newStudent.name.trim(), status: "active" };
      setCreatedStudent({
        ...student,
        email: newStudent.email.trim().toLowerCase(),
        password: newStudent.password,
      });
      setFound((current) => [student, ...current]);
      change("studentId", student.id);
      setNewStudentOpen(false);
      setNewStudent({ name: "", email: "", password: "" });
    } catch (failure) {
      setNewStudentError(
        failure instanceof Error ? failure.message : "Could not create the student account",
      );
    } finally {
      setBusy(false);
    }
  };
  const reviewChanges = async (next: Command[]): Promise<Review> => {
    if (!demoMode) return reviewCourses(next);
    const checked = preview(
      snapshot!.state,
      next,
      { id: user.id, role: "teacher", active: true },
      new Date().toISOString(),
    );
    return { ...teacherReview(checked, next, user.id), token: "demo" };
  };
  const applyChanges = async (next: Command[], token: string, accepted: boolean) => {
    if (!demoMode) {
      await applyCourses(next, token, accepted);
      return;
    }
    const state = execute(
      snapshot!.state,
      next,
      { id: user.id, role: "teacher", active: true },
      new Date().toISOString(),
      snapshot!.state.revision,
    );
    setSnapshot({
      ...snapshot!,
      state,
      studentBilling: visibleTeacherStudentBilling(
        state,
        user.id,
        "teacher",
        new Date().toISOString(),
      ),
    });
  };
  const saved = async () => {
    await refresh();
    onChanged();
    setNotice(tr(commands[0]?.type === "receipt.record" ? "Payment recorded" : "Cohort updated"));
  };
  const prepare = async () => {
    if (!editor || !cohort) return;
    setBusy(true);
    setError("");
    setAcknowledged(false);
    try {
      const v = editor.values;
      let type: string, data: Command["data"];
      if (editor.kind === "details") {
        if (!v.name.trim()) throw new Error(tr("Enter a cohort name"));
        type = "course.edit";
        data = { name: v.name.trim(), level: v.level.trim(), color: v.color };
      } else if (editor.kind === "timezone") {
        if (!v.timezone || v.timezone === cohort.timezone)
          throw new Error(tr("Choose a different timezone"));
        if (!v.from || v.from < today) throw new Error(tr("Choose today or a future date"));
        const convertTimes = v.convertTimes !== "false";
        type = "course.timezone";
        data = {
          from: v.from,
          timezone: v.timezone,
          preserveInstant: convertTimes,
          followNewTimezone: convertTimes,
        };
      } else if (editor.kind === "plan") {
        const days = v.days.split(",").filter(Boolean).map(Number);
        if (!days.length) throw new Error(tr("Choose weekdays"));
        if (!v.subjectId) throw new Error(tr("Choose a subject"));
        const converted = convertPlanSchedule(
          {
            days,
            time: v.time,
            from: v.from,
            until: v.end ? addDays(v.end, 1) : null,
            anchor: v.from,
            every: Number(v.every),
            timezone: zone,
          },
          cohort.timezone,
        );
        if (
          converted.from < today ||
          converted.from < cohort.start ||
          (cohort.end && converted.from > cohort.end)
        )
          throw new Error(tr("Choose a future date within the cohort dates"));
        type = "plan.set";
        data = {
          series: editor.plan?.series ?? editor.requestId,
          subjectId: v.subjectId,
          from: converted.from,
          until: converted.until,
          days: converted.days,
          time: converted.time,
          minutes: Number(v.minutes),
          every: Number(v.every),
          anchor: converted.anchor,
          timezone: cohort.timezone,
          teachers: editor.plan?.teachers ?? [user.id],
          resourceId: editor.plan?.resourceId ?? null,
        };
      } else if (editor.kind === "enroll") {
        if (!v.studentId) throw new Error(tr("Choose a student"));
        if (v.from < today || v.from < cohort.start || (cohort.end && v.from > cohort.end))
          throw new Error(tr("Choose a future date within the cohort dates"));
        type = "enrollment.set";
        data = {
          studentId: v.studentId,
          from: v.from,
          until: cohort.end ? addDays(cohort.end, 1) : null,
        };
      } else if (editor.kind === "activate") {
        type = "course.status";
        data = { status: "active" };
      } else {
        type = "enrollment.end";
        data = { id: editor.enrollmentId, until: v.until };
      }
      const next = commands.length
        ? commands
        : [
            {
              id: editor.requestId,
              courseId: cohort.id,
              type,
              data,
              reason: `${type}: ${cohort.name}`,
            },
          ];
      setCommands(next);
      setReview(await reviewChanges(next));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not review changes");
    } finally {
      setBusy(false);
    }
  };
  if (creating)
    return (
      <CohortSetup
        teacherId={user.id}
        timezone={zone}
        students={[]}
        teachers={[{ id: user.id, name: user.name }]}
        onReview={reviewChanges}
        onFindStudents={findForSetup}
        onClose={() => setCreating(false)}
        onSave={async (next, checked, accepted, draft) => {
          await applyChanges(next, checked.token, accepted);
          await saved();
          setCreating(false);
          setSelectedId(draft.id);
        }}
      />
    );
  const title =
    editor?.kind === "activate"
      ? tr("Activate cohort")
      : editor?.kind === "details"
        ? tr("Edit details")
        : editor?.kind === "timezone"
          ? tr("Change timezone")
          : editor?.kind === "plan"
            ? tr("Edit timetable")
            : editor?.kind === "enroll"
              ? tr("Add student")
              : tr("End enrollment");
  const field = (label: string, key: string, type = "text", min?: string) =>
    glass ? (
      <div className="space-y-1.5">
        <label htmlFor={`${fieldId}-${key}`} className="aura-overlay-label">
          {tr(label)}
        </label>
        {type === "color" ? (
          <input
            id={`${fieldId}-${key}`}
            type="color"
            value={editor?.values[key] ?? ""}
            onChange={(e) => change(key, e.target.value)}
            className="h-11 w-full cursor-pointer rounded-xl border border-[var(--lg-field-outline)] bg-[var(--lg-field-glass)] p-1.5"
          />
        ) : (
          <GlassInput
            id={`${fieldId}-${key}`}
            type={type}
            min={min}
            size="lg"
            inputMode={key === "amount" ? "decimal" : undefined}
            value={editor?.values[key] ?? ""}
            onValueChange={(value) => change(key, value)}
            required={key !== "level" && key !== "end"}
            className="aura-overlay-input"
          />
        )}
      </div>
    ) : (
      <label className="block text-sm font-medium text-slate-800">
        {tr(label)}
        <input
          className={input}
          type={type}
          min={min}
          inputMode={key === "amount" ? "decimal" : undefined}
          value={editor?.values[key] ?? ""}
          onChange={(e) => change(key, e.target.value)}
          required={type !== "color" && key !== "level" && key !== "end"}
        />
      </label>
    );
  const editorBody = editor && (
    <>
      {error && (
        <div
          role="alert"
          className={
            glass
              ? "aura-overlay-error rounded-xl border border-red-500/25 bg-red-500/12 p-3"
              : "rounded-xl bg-red-50 p-3 text-sm text-red-800"
          }
        >
          <PortalErrorMessage error={error} fallback="Could not complete this action. Try again." />
        </div>
      )}
      <fieldset disabled={busy} className="space-y-4">
        {!review && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void prepare();
            }}
          >
            {editor.kind === "details" && (
              <>
                {field("Cohort name", "name")}
                {field("Level (optional)", "level")}
                {field("Cohort color", "color", "color")}
              </>
            )}
            {editor.kind === "timezone" && (
              <>
                <p className={glass ? "aura-overlay-description" : "text-sm text-slate-600"}>
                  {tr(
                    "Changes the cohort timezone from the chosen date. Past lessons and manual reschedules keep their current times.",
                  )}
                </p>
                {field("Effective from", "from", "date", todayInZone)}
                {glass ? (
                  <div className="space-y-1.5">
                    <span className="aura-overlay-label">{tr("New timezone")}</span>
                    <TimezoneSelect
                      value={editor.values.timezone || cohort?.timezone || zone}
                      onChange={(value) => change("timezone", value)}
                      localZone={zone}
                      label="New timezone"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <span className="block text-sm font-medium text-slate-800">
                      {tr("New timezone")}
                    </span>
                    <TimezoneSelect
                      value={editor.values.timezone || cohort?.timezone || zone}
                      onChange={(value) => change("timezone", value)}
                      localZone={zone}
                      label="New timezone"
                    />
                  </div>
                )}
                {glass ? (
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
                    <GlassSwitch
                      checked={editor.values.convertTimes !== "false"}
                      onCheckedChange={(checked) =>
                        change("convertTimes", checked ? "true" : "false")
                      }
                    />
                    <span>
                      <span className="font-medium">
                        {tr("Convert current lesson times to the new timezone")}
                      </span>
                      <span className="mt-1 block text-xs text-[var(--lg-muted)]">
                        {tr(
                          editor.values.convertTimes !== "false"
                            ? "Keeps today's actual meeting times and updates future regular lessons to follow the new timezone's daylight saving rules."
                            : "Keeps the same clock hours (for example, 18:00 stays 18:00) in the new timezone from the effective date forward.",
                        )}
                      </span>
                    </span>
                  </label>
                ) : (
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={editor.values.convertTimes !== "false"}
                      onChange={(e) => change("convertTimes", e.target.checked ? "true" : "false")}
                    />
                    <span>
                      <span className="font-medium">
                        {tr("Convert current lesson times to the new timezone")}
                      </span>
                      <span className="mt-1 block text-xs text-slate-600">
                        {tr(
                          editor.values.convertTimes !== "false"
                            ? "Keeps today's actual meeting times and updates future regular lessons to follow the new timezone's daylight saving rules."
                            : "Keeps the same clock hours (for example, 18:00 stays 18:00) in the new timezone from the effective date forward.",
                        )}
                      </span>
                    </span>
                  </label>
                )}
              </>
            )}
            {editor.kind === "plan" && (
              <>
                <p className={glass ? "aura-overlay-description" : "text-sm text-slate-600"}>
                  {tr("Changes apply from the chosen date. Earlier lessons keep their history.")} ·{" "}
                  {zone}
                  <span
                    className={
                      glass
                        ? "mt-0.5 block text-xs text-[var(--lg-muted)]"
                        : "mt-0.5 block text-xs text-slate-500"
                    }
                  >
                    {tr("Cohort timezone:")} {cohort?.timezone}
                  </span>
                </p>
                {glass ? (
                  <div className="space-y-1.5">
                    <span className="aura-overlay-label">{tr("Subject")}</span>
                    <GlassClassSelect
                      label={tr("Subject")}
                      size="lg"
                      disabled={!!editor.plan}
                      value={editor.values.subjectId}
                      onValueChange={(value) => change("subjectId", value)}
                      placeholder={tr("Choose a subject")}
                      options={(cohort?.subjects ?? []).map((s) => ({
                        value: s.id,
                        label: s.name,
                      }))}
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="teacher-timetable-subject"
                      className="block text-sm font-medium"
                    >
                      {tr("Subject")}
                    </label>
                    <select
                      id="teacher-timetable-subject"
                      className={input}
                      required
                      disabled={!!editor.plan}
                      value={editor.values.subjectId}
                      onChange={(e) => change("subjectId", e.target.value)}
                    >
                      <option value="">{tr("Choose a subject")}</option>
                      {cohort?.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {field("Effective from", "from", "date", todayInZone)}
                {field("Timetable ends (optional)", "end", "date", editor.values.from)}
                <fieldset>
                  <legend className={glass ? "aura-overlay-label" : "text-sm font-medium"}>
                    {tr("Weekdays")}
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                      <label
                        key={d}
                        className={
                          glass
                            ? "flex min-h-11 items-center gap-2 rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-within)] px-3 text-sm text-[var(--lg-foreground)]"
                            : "flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm"
                        }
                      >
                        <input
                          type="checkbox"
                          checked={editor.values.days.split(",").includes(String(d))}
                          onChange={(e) => {
                            const days = editor.values.days.split(",").filter(Boolean);
                            change(
                              "days",
                              (e.target.checked
                                ? [...days, String(d)]
                                : days.filter((v) => v !== String(d))
                              ).join(","),
                            );
                          }}
                        />
                        {new Intl.DateTimeFormat(intlLocale, {
                          weekday: "short",
                          timeZone: "UTC",
                        }).format(new Date(Date.UTC(2026, 0, 4 + d)))}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="grid gap-4 sm:grid-cols-2">
                  {field("Lesson time", "time", "time")}
                  {field("Duration (minutes)", "minutes", "number", "15")}
                  {field("Repeat every (weeks)", "every", "number", "1")}
                </div>
              </>
            )}
            {editor.kind === "enroll" && (
              <>
                <div
                  className={
                    glass
                      ? "rounded-xl border border-sky-500/25 bg-sky-500/10 p-4"
                      : "rounded-xl border border-sky-200 bg-sky-50 p-4"
                  }
                >
                  {glass ? (
                    <GlassButton
                      type="button"
                      size="md"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() => {
                        setNewStudentOpen(!newStudentOpen);
                        setNewStudentError("");
                        setNewStudent({
                          name: "",
                          email: "",
                          password: newStudentOpen ? "" : generateStudentPassword(),
                        });
                      }}
                    >
                      {tr(newStudentOpen ? "Cancel new account" : "Create new student")}
                    </GlassButton>
                  ) : (
                    <button
                      type="button"
                      className={secondary}
                      disabled={busy}
                      onClick={() => {
                        setNewStudentOpen(!newStudentOpen);
                        setNewStudentError("");
                        setNewStudent({
                          name: "",
                          email: "",
                          password: newStudentOpen ? "" : generateStudentPassword(),
                        });
                      }}
                    >
                      {tr(newStudentOpen ? "Cancel new account" : "Create new student")}
                    </button>
                  )}
                  {newStudentOpen && (
                    <div className="mt-4 space-y-3">
                      <p className={glass ? "aura-overlay-description" : "text-sm text-slate-600"}>
                        {tr(
                          "After creating the account, copy the login details and sign-in link to share privately.",
                        )}
                      </p>
                      {glass ? (
                        <>
                          <div className="space-y-1.5">
                            <label htmlFor={`${fieldId}-new-name`} className="aura-overlay-label">
                              {tr("Full name")}
                            </label>
                            <GlassInput
                              id={`${fieldId}-new-name`}
                              size="lg"
                              disabled={busy}
                              value={newStudent.name}
                              onValueChange={(value) =>
                                setNewStudent({ ...newStudent, name: value })
                              }
                              className="aura-overlay-input"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label htmlFor={`${fieldId}-new-email`} className="aura-overlay-label">
                              {tr("Email")}
                            </label>
                            <GlassInput
                              id={`${fieldId}-new-email`}
                              type="email"
                              size="lg"
                              disabled={busy}
                              value={newStudent.email}
                              onValueChange={(value) =>
                                setNewStudent({ ...newStudent, email: value })
                              }
                              className="aura-overlay-input"
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          <label className="block text-sm font-medium">
                            {tr("Full name")}
                            <input
                              className={input}
                              disabled={busy}
                              value={newStudent.name}
                              onChange={(e) =>
                                setNewStudent({ ...newStudent, name: e.target.value })
                              }
                            />
                          </label>
                          <label className="block text-sm font-medium">
                            {tr("Email")}
                            <input
                              className={input}
                              type="email"
                              disabled={busy}
                              value={newStudent.email}
                              onChange={(e) =>
                                setNewStudent({ ...newStudent, email: e.target.value })
                              }
                            />
                          </label>
                        </>
                      )}
                      <StudentPasswordField
                        value={newStudent.password}
                        disabled={busy}
                        onChange={(password) => setNewStudent({ ...newStudent, password })}
                      />
                      {newStudentError && (
                        <p
                          role="alert"
                          className={glass ? "aura-overlay-error" : "text-sm text-red-800"}
                        >
                          {newStudentError}
                        </p>
                      )}
                      {glass ? (
                        <GlassButton
                          type="button"
                          variant="filled"
                          size="lg"
                          className="min-h-11"
                          loading={busy}
                          disabled={busy || !studentAccountReady(newStudent)}
                          onClick={() => void createStudent()}
                        >
                          {tr(busy ? "Creating account…" : "Create student account")}
                        </GlassButton>
                      ) : (
                        <button
                          type="button"
                          className={primary}
                          disabled={busy || !studentAccountReady(newStudent)}
                          onClick={() => void createStudent()}
                        >
                          {tr(busy ? "Creating account…" : "Create student account")}
                        </button>
                      )}
                    </div>
                  )}
                  {createdStudent && (
                    <div
                      className={
                        glass
                          ? "mt-3 flex flex-wrap items-center gap-2 text-sm text-[var(--lg-foreground)]"
                          : "mt-3 flex flex-wrap items-center gap-2 text-sm text-sky-950"
                      }
                    >
                      {tr("Account created")}: {createdStudent.name}
                      <StudentLoginLinkDialog
                        student={createdStudent}
                        credentials={createdStudent}
                      />
                    </div>
                  )}
                </div>
                {glass ? (
                  <div className="space-y-1.5">
                    <label htmlFor={`${fieldId}-find-student`} className="aura-overlay-label">
                      {tr("Find an existing student")}
                    </label>
                    <GlassSearchField
                      id={`${fieldId}-find-student`}
                      role="textbox"
                      clearable
                      size="lg"
                      value={query}
                      onValueChange={setQuery}
                      placeholder={tr("Search by name")}
                      className="aura-overlay-input"
                    />
                  </div>
                ) : (
                  <label className="block text-sm font-medium">
                    {tr("Find an existing student")}
                    <input
                      className={input}
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={tr("Search by name")}
                    />
                  </label>
                )}
                {searching &&
                  (glass ? (
                    <div role="status" className="aura-overlay-loading">
                      <GlassSpinner size="sm" aria-hidden="true" />
                      <span>{tr("Finding students…")}</span>
                    </div>
                  ) : (
                    <p role="status" className="text-sm text-slate-600">
                      {tr("Finding students…")}
                    </p>
                  ))}
                {searchError && (
                  <p role="alert" className={glass ? "aura-overlay-error" : "text-sm text-red-800"}>
                    {tr(searchError)}
                  </p>
                )}
                {glass ? (
                  <div className="space-y-1.5">
                    <span className="aura-overlay-label">{tr("Student")}</span>
                    <GlassClassSelect
                      label={tr("Student")}
                      size="lg"
                      value={editor.values.studentId}
                      onValueChange={(value) => change("studentId", value)}
                      placeholder={tr("Choose a student")}
                      options={found
                        .filter(
                          (s) =>
                            !isInactiveStudent(s.status) &&
                            !enrollments.some((e) => e.studentId === s.id),
                        )
                        .map((s) => ({
                          value: s.id,
                          label: s.name,
                        }))}
                    />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="teacher-enrollment-student"
                      className="block text-sm font-medium"
                    >
                      {tr("Student")}
                    </label>
                    <select
                      id="teacher-enrollment-student"
                      className={input}
                      required
                      value={editor.values.studentId}
                      onChange={(e) => change("studentId", e.target.value)}
                    >
                      <option value="">{tr("Choose a student")}</option>
                      {found
                        .filter(
                          (s) =>
                            !isInactiveStudent(s.status) &&
                            !enrollments.some((e) => e.studentId === s.id),
                        )
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                {!searching && !searchError && !found.length && (
                  <p className={glass ? "aura-overlay-muted text-sm" : "text-sm text-slate-600"}>
                    {tr("No matching students. Try another name.")}
                  </p>
                )}
                {field("Joining date", "from", "date", today)}
              </>
            )}
            {editor.kind === "end" && (
              <>
                <p className={glass ? "aura-overlay-description" : "text-sm text-slate-600"}>
                  {tr(
                    "The student will stop attending from this date. Previous lessons and payments stay in their history.",
                  )}
                </p>
                {field("Leaving date", "until", "date", today)}
              </>
            )}
            {glass ? (
              <GlassButton
                type="submit"
                variant="filled"
                size="lg"
                loading={busy}
                className="min-h-11"
              >
                {busy ? tr("Preparing review…") : tr("Review changes")}
              </GlassButton>
            ) : (
              <button className={primary} type="submit">
                {busy ? tr("Preparing review…") : tr("Review changes")}
              </button>
            )}
          </form>
        )}
        {review && (
          <div className="space-y-4">
            <p className="text-sm font-medium">
              {commands[0]?.type === "course.status" ? tr("Activate cohort") : title} ·{" "}
              {cohort?.name}
            </p>
            {editor.kind === "details" && commands[0]?.type !== "course.status" && (
              <p className="text-sm">
                {editor.values.name} · {editor.values.level}
              </p>
            )}
            {editor.kind === "timezone" && (
              <p className="text-sm">
                {tr("Effective from")}: {editor.values.from} · {cohort?.timezone} →{" "}
                {editor.values.timezone}
              </p>
            )}
            {editor.kind === "enroll" && (
              <p className="text-sm">
                {found.find((s) => s.id === editor.values.studentId)?.name} · {tr("Joining date")}:{" "}
                {editor.values.from}
              </p>
            )}
            {editor.kind === "end" && (
              <p className="text-sm">
                {name(enrollments.find((e) => e.id === editor.enrollmentId)?.studentId ?? "")} ·{" "}
                {tr("Leaving date")}: {editor.values.until}
              </p>
            )}
            {editor.kind === "plan" && (
              <div className="space-y-0.5 text-sm">
                <p>
                  {tr("Effective from")}: {editor.values.from} · {editor.values.time} · {zone}
                </p>
                <p className={glass ? "text-xs text-[var(--lg-muted)]" : "text-xs text-slate-500"}>
                  {tr("Cohort timezone:")} {cohort?.timezone}
                </p>
              </div>
            )}
            <p className={glass ? "aura-overlay-muted text-sm" : "text-sm text-slate-600"}>
              {tr("{value0} lessons affected", { value0: review.lessons.length })}
            </p>
            <ul className="max-h-48 space-y-2 overflow-y-auto text-sm">
              {review.lessons.slice(0, 10).map((l) => (
                <li
                  key={l.id}
                  className={
                    glass
                      ? "rounded-xl border border-sky-500/25 bg-sky-500/10 p-3"
                      : "rounded-xl bg-sky-50 p-3"
                  }
                >
                  <p>
                    {localTime(l.after.startsAt, zone)} · {l.after.minutes} {tr("min")}
                  </p>
                  <p
                    className={
                      glass
                        ? "mt-0.5 text-xs text-[var(--lg-muted)]"
                        : "mt-0.5 text-xs text-slate-500"
                    }
                  >
                    {tr("Cohort timezone:")} {l.after.timezone} (
                    {localTime(l.after.startsAt, l.after.timezone)})
                  </p>
                </li>
              ))}
            </ul>
            {review.issues.length > 0 && (
              <label
                className={
                  glass
                    ? "block rounded-xl border border-amber-500/30 bg-amber-500/12 p-3 text-sm"
                    : "block rounded-xl bg-amber-50 p-3 text-sm"
                }
              >
                <ul className="mb-3 list-disc pl-5">
                  {review.issues.map((issue) => (
                    <li key={issue}>{tr(issue)}</li>
                  ))}
                </ul>
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                />{" "}
                {tr("I have reviewed these warnings.")}
              </label>
            )}
            <div className="flex flex-wrap gap-3">
              {glass ? (
                <>
                  <GlassButton
                    type="button"
                    variant="filled"
                    size="lg"
                    className="min-h-11"
                    loading={busy}
                    disabled={review.issues.length > 0 && !acknowledged}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        await applyChanges(commands, review.token, acknowledged);
                        setEditor(null);
                        setReview(null);
                        await saved();
                      } catch (failure) {
                        setError(
                          failure instanceof Error ? failure.message : "Could not save changes",
                        );
                        setReview(null);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {busy ? tr("Saving…") : tr("Save changes")}
                  </GlassButton>
                  <GlassButton
                    type="button"
                    size="lg"
                    className="min-h-11"
                    onClick={() => {
                      setReview(null);
                      setCommands([]);
                    }}
                  >
                    {tr("Back")}
                  </GlassButton>
                </>
              ) : (
                <>
                  <button
                    className={primary}
                    disabled={review.issues.length > 0 && !acknowledged}
                    onClick={async () => {
                      setBusy(true);
                      setError("");
                      try {
                        await applyChanges(commands, review.token, acknowledged);
                        setEditor(null);
                        setReview(null);
                        await saved();
                      } catch (failure) {
                        setError(
                          failure instanceof Error ? failure.message : "Could not save changes",
                        );
                        setReview(null);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {busy ? tr("Saving…") : tr("Save changes")}
                  </button>
                  <button
                    className={secondary}
                    onClick={() => {
                      setReview(null);
                      setCommands([]);
                    }}
                  >
                    {tr("Back")}
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        {!glass && (
          <button
            className={secondary}
            onClick={() => {
              setEditor(null);
              setError("");
            }}
          >
            {tr("Cancel")}
          </button>
        )}
      </fieldset>
    </>
  );

  return (
    <div className="space-y-6">
      {paymentStudentId && state && cohort && (
        <RecordPaymentDialog
          key={`${cohort.id}/${paymentStudentId}`}
          state={state}
          cohort={cohort}
          students={(snapshot?.people ?? []).filter((person) =>
            state.enrollments.some(
              (enrollment) =>
                enrollment.courseId === cohort.id && enrollment.studentId === person.id,
            ),
          )}
          studentId={paymentStudentId}
          onClose={() => setPaymentStudentId(null)}
          onReview={reviewChanges}
          onSave={applyChanges}
          onSaved={async () => {
            await refresh();
            onChanged();
            setNotice(tr("Payment recorded"));
          }}
        />
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="portal-page-heading">
          <h1 className="break-words font-serif text-3xl text-slate-900">
            {cohort?.name ?? tr("My cohorts")}
          </h1>
          {cohort && (
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
              {[
                cohort.level,
                tr(cohort.status),
                `${date(cohort.start)} → ${cohort.end ? date(cohort.end) : tr("Ongoing")}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {glass ? (
            <>
              <GlassButton
                type="button"
                size="md"
                className="min-h-11 min-w-11"
                disabled={loading || busy}
                onClick={() => void refresh()}
                aria-label={tr("Refresh cohorts")}
                icon={<RefreshCw size={17} aria-hidden="true" />}
              />
              {!cohort && (
                <GlassButton
                  type="button"
                  variant="filled"
                  size="lg"
                  className="min-h-11"
                  disabled={!snapshot || loading}
                  onClick={() => {
                    setError("");
                    setCreating(true);
                  }}
                  icon={<Plus size={17} aria-hidden="true" />}
                >
                  {tr("New cohort")}
                </GlassButton>
              )}
            </>
          ) : (
            <>
              <button
                className={secondary}
                disabled={loading || busy}
                onClick={() => void refresh()}
                aria-label={tr("Refresh cohorts")}
              >
                <RefreshCw size={17} />
              </button>
              {!cohort && (
                <button
                  className={primary}
                  disabled={!snapshot || loading}
                  onClick={() => {
                    setError("");
                    setCreating(true);
                  }}
                >
                  <Plus size={17} />
                  {tr("New cohort")}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {!editor && error && (
        <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
          <PortalErrorMessage error={error} fallback="Could not load cohorts" />
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-sky-50 p-4 text-sm text-sky-900">
          {notice}
        </p>
      )}
      {loading && !snapshot ? (
        glass ? (
          <div
            role="status"
            className={`${panelClass} flex items-center gap-3 text-sm text-[var(--lg-muted)]`}
          >
            <GlassSpinner size="sm" aria-hidden="true" />
            <span>{tr("Loading cohorts…")}</span>
          </div>
        ) : (
          <p role="status" className={panelClass}>
            {tr("Loading cohorts…")}
          </p>
        )
      ) : cohort ? (
        <>
          {glass ? (
            <GlassButton
              type="button"
              size="md"
              className="min-h-11"
              icon={<ArrowLeft size={16} aria-hidden="true" />}
              onClick={() => setSelectedId("")}
            >
              {tr("Back to cohorts")}
            </GlassButton>
          ) : (
            <button className={secondary} onClick={() => setSelectedId("")}>
              <ArrowLeft size={16} />
              {tr("Back to cohorts")}
            </button>
          )}
          <section className={panelClass}>
            {cohort.status === "finished" && (
              <p
                className={
                  glass
                    ? "mb-4 rounded-xl border border-sky-500/25 bg-sky-500/12 p-3 text-sm text-[var(--lg-foreground)]"
                    : "mb-4 rounded-xl bg-sky-50 p-3 text-sm text-sky-900"
                }
              >
                {tr(
                  "Teaching has finished. History and final payments remain available. Reopen the cohort to resume teaching.",
                )}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <Users size={19} />
                {tr("Students")} · {visibleEnrollments.length}
              </h2>
              <ShowInactiveToggle
                records="students"
                checked={showInactiveStudents}
                onChange={setShowInactiveStudents}
              />
              {canManage &&
                !isInactiveCohort(cohort.status) &&
                (glass ? (
                  <GlassButton
                    type="button"
                    size="md"
                    className="min-h-11"
                    icon={<Plus size={16} aria-hidden="true" />}
                    onClick={() =>
                      openEditor({
                        kind: "enroll",
                        values: {
                          studentId: "",
                          from: today > cohort.start ? today : cohort.start,
                        },
                      })
                    }
                  >
                    {tr("Add student")}
                  </GlassButton>
                ) : (
                  <button
                    className={secondary}
                    onClick={() =>
                      openEditor({
                        kind: "enroll",
                        values: {
                          studentId: "",
                          from: today > cohort.start ? today : cohort.start,
                        },
                      })
                    }
                  >
                    <Plus size={16} />
                    {tr("Add student")}
                  </button>
                ))}
            </div>
            {!!visibleEnrollments.length && (
              <p
                className={
                  glass
                    ? "mt-3 max-w-3xl text-sm leading-6 text-[var(--lg-muted)]"
                    : "mt-3 max-w-3xl text-sm leading-6 text-slate-600"
                }
              >
                {tr(
                  "Due now and unpaid amounts are for this cohort. Current balance includes prepaid tuition across all cohorts in the same currency (priced tuition only).",
                )}
              </p>
            )}
            {visibleEnrollments.map((e) => (
              <div
                key={e.id}
                className={
                  glass
                    ? "mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--lg-separator)] pt-4"
                    : "mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"
                }
              >
                <div>
                  <p className="text-sm font-medium">{name(e.studentId)}</p>
                  {state?.events
                    .filter((payment) =>
                      payment.legs.some(
                        (leg) => leg.courseId === cohort.id && leg.studentId === e.studentId,
                      ),
                    )
                    .map((payment) => (
                      <p
                        key={payment.id}
                        className={
                          glass
                            ? "mt-1 text-sm text-[var(--lg-muted)]"
                            : "mt-1 text-sm text-slate-600"
                        }
                      >
                        {tr("Payment recorded")}: {setupPrice(payment.amount, payment.currency)} ·{" "}
                        {date(payment.date)} · {payment.reference}
                      </p>
                    ))}
                  <p
                    className={
                      glass ? "mt-1 text-sm text-[var(--lg-muted)]" : "mt-1 text-sm text-slate-600"
                    }
                  >
                    {tr("Joining date")}: {date(e.from)}
                    {e.until ? ` · ${tr("Leaving date")}: ${date(e.until)}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                  {state &&
                    teacherCanRecordPayment(state, user.id, cohort.id) &&
                    (glass ? (
                      <GlassButton
                        type="button"
                        size="md"
                        className="min-h-11"
                        onClick={() => setPaymentStudentId(e.studentId)}
                      >
                        {tr("Record payment")}
                      </GlassButton>
                    ) : (
                      <button
                        className={secondary}
                        onClick={() => setPaymentStudentId(e.studentId)}
                      >
                        {tr("Record payment")}
                      </button>
                    ))}
                  {canManage && (
                    <StudentLoginLinkDialog
                      student={{
                        id: e.studentId,
                        name: name(e.studentId),
                        status: studentStatus(e.studentId) ?? "active",
                      }}
                    />
                  )}
                  {canManage &&
                    !isInactiveCohort(cohort.status) &&
                    (glass ? (
                      <GlassButton
                        type="button"
                        destructive
                        size="md"
                        className="min-h-11"
                        onClick={() =>
                          openEditor({
                            kind: "end",
                            enrollmentId: e.id,
                            values: { until: addDays(today > e.from ? today : e.from, 1) },
                          })
                        }
                      >
                        {tr("End enrollment")}
                      </GlassButton>
                    ) : (
                      <button
                        className={portalDestructiveAction}
                        onClick={() =>
                          openEditor({
                            kind: "end",
                            enrollmentId: e.id,
                            values: { until: addDays(today > e.from ? today : e.from, 1) },
                          })
                        }
                      >
                        {tr("End enrollment")}
                      </button>
                    ))}
                </div>
                <div className="w-full">
                  <TeacherStudentBilling
                    accounts={snapshot?.studentBilling?.filter(
                      (account) =>
                        account.courseId === cohort.id && account.studentId === e.studentId,
                    )}
                  />
                </div>
              </div>
            ))}
            {!visibleEnrollments.length && (
              <p
                className={
                  glass ? "mt-4 text-sm text-[var(--lg-muted)]" : "mt-4 text-sm text-slate-600"
                }
              >
                {tr(
                  enrollments.length
                    ? "No active students in this cohort. Turn on Show inactive students to see them."
                    : canManage && !isInactiveCohort(cohort.status)
                      ? "No students in this cohort yet. Add a student to get started."
                      : "No students in this cohort yet.",
                )}
              </p>
            )}
          </section>
          <section aria-label={tr("Cohort details")} className={panelClass}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-semibold">{tr("Cohort details")}</h2>
                <p
                  className={
                    glass ? "mt-2 text-sm text-[var(--lg-muted)]" : "mt-2 text-sm text-slate-600"
                  }
                >
                  {tr("Timezone")}: {cohort.timezone}
                </p>
              </div>
              {canManage && (
                <div className="flex flex-wrap gap-2">
                  {!isInactiveCohort(cohort.status) &&
                    (glass ? (
                      <GlassButton
                        type="button"
                        size="md"
                        className="min-h-11"
                        onClick={() =>
                          openEditor({
                            kind: "timezone",
                            values: {
                              from: today,
                              timezone: cohort.timezone,
                              convertTimes: "true",
                            },
                          })
                        }
                      >
                        {tr("Change timezone")}
                      </GlassButton>
                    ) : (
                      <button
                        className={secondary}
                        onClick={() =>
                          openEditor({
                            kind: "timezone",
                            values: {
                              from: today,
                              timezone: cohort.timezone,
                              convertTimes: "true",
                            },
                          })
                        }
                      >
                        {tr("Change timezone")}
                      </button>
                    ))}
                  {glass ? (
                    <GlassButton
                      type="button"
                      size="md"
                      className="min-h-11"
                      onClick={() =>
                        openEditor({
                          kind: "details",
                          values: {
                            name: cohort.name,
                            level: cohort.level ?? "",
                            color: cohort.color ?? "#74a9d8",
                          },
                        })
                      }
                    >
                      {tr("Edit details")}
                    </GlassButton>
                  ) : (
                    <button
                      className={secondary}
                      onClick={() =>
                        openEditor({
                          kind: "details",
                          values: {
                            name: cohort.name,
                            level: cohort.level ?? "",
                            color: cohort.color ?? "#74a9d8",
                          },
                        })
                      }
                    >
                      {tr("Edit details")}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="mt-4">
              <LearningFeaturesSummary value={cohort.learningFeatures} />
            </div>
            {canManage ? (
              <details
                className={
                  glass
                    ? "group mt-3 text-sm text-[var(--lg-muted)]"
                    : "group mt-3 text-sm text-slate-600"
                }
              >
                <summary
                  className={
                    glass
                      ? "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 font-medium text-[var(--lg-foreground)]"
                      : "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 font-medium text-slate-700"
                  }
                >
                  {tr("Management permissions")}
                  <ChevronDown size={16} aria-hidden="true" className="group-open:rotate-180" />
                </summary>
                <p className="mt-1 max-w-2xl leading-6">
                  {tr(
                    "Admins manage pricing, teacher assignments, refunds, and cohort deletion. Teachers can record payments received directly.",
                  )}
                </p>
              </details>
            ) : (
              <p
                className={
                  glass ? "mt-4 text-sm text-[var(--lg-muted)]" : "mt-4 text-sm text-slate-600"
                }
              >
                {tr("An admin must assign you as a cohort manager to edit this cohort.")}
              </p>
            )}
            {cohort.status === "draft" &&
              canManage &&
              (glass ? (
                <GlassButton
                  type="button"
                  size="md"
                  className="mt-4 min-h-11"
                  disabled={busy}
                  onClick={() => openEditor({ kind: "activate", values: {} })}
                >
                  {tr("Activate cohort")}
                </GlassButton>
              ) : (
                <button
                  className={`${secondary} mt-4`}
                  disabled={busy}
                  onClick={() => openEditor({ kind: "activate", values: {} })}
                >
                  {tr("Activate cohort")}
                </button>
              ))}
          </section>
          <section className={panelClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <CalendarDays size={19} />
                {tr("Cohort timetables")}
              </h2>
              {canManage &&
                !isInactiveCohort(cohort.status) &&
                (glass ? (
                  <GlassButton
                    type="button"
                    variant="filled"
                    size="md"
                    className="min-h-11"
                    icon={<Plus size={16} aria-hidden="true" />}
                    onClick={() =>
                      openEditor({
                        kind: "plan",
                        values: {
                          subjectId: cohort.subjects[0]?.id ?? "",
                          from: todayInZone > cohort.start ? todayInZone : cohort.start,
                          end: cohort.end ?? "",
                          days: "",
                          time: "17:00",
                          minutes: "60",
                          every: "1",
                        },
                      })
                    }
                  >
                    {tr("Add timetable")}
                  </GlassButton>
                ) : (
                  <button
                    className={primary}
                    onClick={() =>
                      openEditor({
                        kind: "plan",
                        values: {
                          subjectId: cohort.subjects[0]?.id ?? "",
                          from: todayInZone > cohort.start ? todayInZone : cohort.start,
                          end: cohort.end ?? "",
                          days: "",
                          time: "17:00",
                          minutes: "60",
                          every: "1",
                        },
                      })
                    }
                  >
                    <Plus size={16} />
                    {tr("Add timetable")}
                  </button>
                ))}
            </div>
            {!!plans.length && (
              <table role="table" className="cohort-timetable-table mt-5 w-full text-left">
                <caption className="sr-only">{tr("Cohort timetables")}</caption>
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col">{tr("Subject")}</th>
                    <th scope="col">{tr("Schedule")}</th>
                    <th scope="col">{tr("Effective dates")}</th>
                    <th scope="col" className="text-right">
                      <span className="sr-only">{tr("Actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {plans.map((p) => {
                    const displayPlan = convertPlanSchedule(p, zone);
                    return (
                      <tr role="row" key={p.id}>
                        <td role="cell" className="cohort-timetable-subject">
                          <p
                            className={
                              glass
                                ? "break-words text-sm font-semibold text-[var(--lg-foreground)]"
                                : "break-words text-sm font-semibold text-slate-900"
                            }
                          >
                            {cohort.subjects.find((s) => s.id === p.subjectId)?.name}
                          </p>
                        </td>
                        <td role="cell" className="cohort-timetable-pattern">
                          <TimetablePattern
                            days={displayPlan.days}
                            time={displayPlan.time}
                            minutes={p.minutes}
                            every={p.every}
                          />
                          <p
                            className={
                              glass
                                ? "mt-1 text-xs text-[var(--lg-muted)]"
                                : "mt-1 text-xs text-slate-500"
                            }
                          >
                            {tr("Cohort timezone:")} {p.timezone} · {p.time}
                          </p>
                        </td>
                        <td role="cell" className="cohort-timetable-period">
                          <span
                            className={
                              glass
                                ? "cohort-timetable-label mb-1 text-xs font-medium text-[var(--lg-muted)]"
                                : "cohort-timetable-label mb-1 text-xs font-medium text-slate-600"
                            }
                          >
                            {tr("Effective dates")}
                          </span>
                          <TimetablePeriod from={displayPlan.from} until={displayPlan.until} />
                        </td>
                        <td role="cell" className="cohort-timetable-actions">
                          {canManage &&
                            !isInactiveCohort(cohort.status) &&
                            !p.temporary &&
                            !p.paused &&
                            (glass ? (
                              <GlassButton
                                type="button"
                                size="md"
                                className="min-h-11"
                                onClick={() =>
                                  openEditor({
                                    kind: "plan",
                                    plan: p,
                                    values: {
                                      subjectId: p.subjectId,
                                      from:
                                        displayPlan.from > todayInZone
                                          ? displayPlan.from
                                          : todayInZone,
                                      end: displayPlan.until ? addDays(displayPlan.until, -1) : "",
                                      days: displayPlan.days.join(","),
                                      time: displayPlan.time,
                                      minutes: String(p.minutes),
                                      every: String(p.every),
                                    },
                                  })
                                }
                              >
                                {tr("Edit timetable")}
                              </GlassButton>
                            ) : (
                              <button
                                className={secondary}
                                onClick={() =>
                                  openEditor({
                                    kind: "plan",
                                    plan: p,
                                    values: {
                                      subjectId: p.subjectId,
                                      from:
                                        displayPlan.from > todayInZone
                                          ? displayPlan.from
                                          : todayInZone,
                                      end: displayPlan.until ? addDays(displayPlan.until, -1) : "",
                                      days: displayPlan.days.join(","),
                                      time: displayPlan.time,
                                      minutes: String(p.minutes),
                                      every: String(p.every),
                                    },
                                  })
                                }
                              >
                                {tr("Edit timetable")}
                              </button>
                            ))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {!plans.length && (
              <p
                className={
                  glass ? "mt-4 text-sm text-[var(--lg-muted)]" : "mt-4 text-sm text-slate-600"
                }
              >
                {tr("No timetables yet. Add your first recurring lesson.")}
              </p>
            )}
          </section>
        </>
      ) : (
        <div className="space-y-8">
          <div className="flex justify-end">
            <ShowInactiveToggle
              records="cohorts"
              checked={showInactive}
              onChange={setShowInactive}
            />
          </div>
          {[
            {
              title: "Cohorts you manage",
              description: "Edit cohort details, timetables, and enrollments.",
              managed: true,
            },
            {
              title: "Cohorts you can view",
              description:
                "View details and record direct payments. Ask an admin for manager access to edit.",
              managed: false,
            },
          ].map((group) => {
            const groupedCourses = visibleCourses.filter(
              (c) => teacherCanManage(state!, user.id, c.id) === group.managed,
            );
            if (!groupedCourses.length) return null;
            return (
              <section
                key={group.title}
                aria-label={tr(group.title)}
                className={glass ? panelClass : undefined}
              >
                <h2
                  className={
                    glass
                      ? "text-lg font-semibold text-[var(--lg-foreground)]"
                      : "text-lg font-semibold text-slate-900"
                  }
                >
                  {tr(group.title)}
                </h2>
                <p
                  className={
                    glass
                      ? "mt-1 mb-4 max-w-2xl text-sm leading-6 text-[var(--lg-muted)]"
                      : "mt-1 mb-4 max-w-2xl text-sm leading-6 text-slate-600"
                  }
                >
                  {tr(group.description)}
                </p>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {groupedCourses.map((c) => (
                    <button
                      key={c.id}
                      className={
                        glass
                          ? "surface-hover rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-5 text-left hover:bg-[var(--lg-within-active)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lg-ring)]"
                          : `${panel} surface-hover text-left hover:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-600`
                      }
                      onClick={() => {
                        setSelectedId(c.id);
                        setNotice("");
                      }}
                    >
                      <span className="text-xs font-semibold text-sky-700">
                        {c.createdBy === user.id
                          ? tr("Created by you")
                          : teacherCanManage(state!, user.id, c.id)
                            ? tr("Assigned to manage by an admin")
                            : tr("Assigned to teach")}{" "}
                        · {tr(c.status)}
                      </span>
                      <h3
                        className={
                          glass
                            ? "mt-2 text-lg font-semibold text-[var(--lg-foreground)]"
                            : "mt-2 text-lg font-semibold text-slate-900"
                        }
                      >
                        {c.name}
                      </h3>
                      <p
                        className={
                          glass
                            ? "mt-2 text-sm text-[var(--lg-muted)]"
                            : "mt-2 text-sm text-slate-600"
                        }
                      >
                        {c.level || c.timezone}
                      </p>
                      <span className="mt-4 block text-sm font-semibold text-sky-700">
                        {tr(
                          teacherCanManage(state!, user.id, c.id) ? "Manage cohort" : "View cohort",
                        )}{" "}
                        →
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          {!courses.length && snapshot && (
            <div className={`${panelClass} sm:col-span-2`}>
              <h2 className="font-semibold">{tr("Your cohorts start here")}</h2>
              <p
                className={
                  glass ? "mt-2 text-sm text-[var(--lg-muted)]" : "mt-2 text-sm text-slate-600"
                }
              >
                {tr("Create your first cohort, or ask an admin to assign you to one.")}
              </p>
            </div>
          )}
          {!!courses.length && !visibleCourses.length && (
            <div className={panelClass}>
              <h2 className="font-semibold">{tr("No active cohorts.")}</h2>
              <p
                className={
                  glass ? "mt-2 text-sm text-[var(--lg-muted)]" : "mt-2 text-sm text-slate-600"
                }
              >
                {tr("Turn on Show inactive cohorts to see finished and archived cohorts.")}
              </p>
            </div>
          )}
        </div>
      )}
      {glass ? (
        editor && (
          <GlassModal
            open
            onOpenChange={(open) => {
              if (!open && !busy) {
                setEditor(null);
                setError("");
              }
            }}
            role="dialog"
            size="lg"
            dismissible={!busy}
            className="aura-glass-overlay-modal"
          >
            <GlassModal.Header>
              <GlassModal.Title>{review ? tr("Review cohort changes") : title}</GlassModal.Title>
              <GlassModal.Close aria-label={tr("Close")} data-side="far" disabled={busy} />
            </GlassModal.Header>
            <GlassModal.Body className="aura-overlay-body">
              {review && (
                <p className="aura-overlay-description">
                  {tr("Review these changes before saving.")}
                </p>
              )}
              {editorBody}
            </GlassModal.Body>
          </GlassModal>
        )
      ) : (
        <Dialog
          open={!!editor}
          onOpenChange={(open) => {
            if (!open && !busy) {
              setEditor(null);
              setError("");
            }
          }}
        >
          <DialogContent
            className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"
            closeLabel={tr("Close")}
          >
            <DialogHeader>
              <DialogTitle>{review ? tr("Review cohort changes") : title}</DialogTitle>
              {review && (
                <DialogDescription>{tr("Review these changes before saving.")}</DialogDescription>
              )}
            </DialogHeader>
            {editorBody}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
