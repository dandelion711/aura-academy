import { currencyDigits, formatCurrencyAmount } from "@/lib/course-platform/currencies";
import { discountFromPrices } from "@/lib/billing";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  GlassButton,
  GlassDialog,
  GlassInput,
  GlassModal,
  GlassSpinner,
  GlassSwitch,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { AdminCohortWorkspace } from "./cohort-admin/AdminCohortWorkspace";
import { ShowInactiveToggle } from "./ShowInactiveToggle";
import { isInactiveStudent } from "@/lib/student-status";
import { RecordPaymentDialog } from "./RecordPaymentDialog";
import { usePortalDetailInfo } from "@/hooks/use-portal-detail";
import { portalPrimaryAction, portalSecondaryAction } from "./action-styles";
import { useStudentGlass } from "./StudentPortalShared";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { formatDisplayDate } from "@/lib/date-time";
import { SearchPicker } from "./cohort-admin/SearchPicker";
import { courseLanguages, courseLanguageName } from "@/lib/course-platform/languages";
import {
  Plus,
  RefreshCw,
  Save,
  ArrowRight,
  X,
  CalendarDays,
  Wallet,
  BookOpen,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import {
  loadCourses,
  reviewCourses,
  applyCourses,
  saveCourseDraft,
  deleteCourseDraft,
  eraseCourse,
  type Review,
} from "@/lib/course-platform/api";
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
import {
  addDays,
  cohortTuition,
  tuitionUnitPrice,
  localTime,
  type State,
  type Command,
  type Leg,
  type AccountSummary,
} from "@/lib/course-platform/domain";
import { sharedPaymentDefaults } from "@/lib/course-platform/payment";
import { operations, validateChangeFields, type Field } from "@/lib/course-platform/forms";
import { browserTimezone, lessonInputs, timedActions } from "@/lib/course-platform/timezones";
import { TimezoneSelect } from "./TimezoneSelect";
import { CurrencySelect } from "./CurrencySelect";
import { CohortSetup } from "./CohortSetup";
import {
  isHistoricalCorrectionError,
  prepareDraftCommands,
  removeHistoricalCorrections,
} from "@/lib/course-platform/drafts";
import { commandsAfterErasure } from "@/lib/course-platform/erasure";
import { accountReviewFields, reviewAccountChanges } from "@/lib/course-platform/review-impact";
const box = "rounded-2xl border border-slate-200 bg-white p-5";
const input =
  "w-full rounded-xl border border-slate-300 bg-white/80 px-3 py-2 text-sm text-slate-900";
const button = portalPrimaryAction;
const secondary = portalSecondaryAction;
const minor = (currency: string) => 10 ** currencyDigits(currency);
const price = (amount: number, currency: string) =>
  formatCurrencyAmount(amount / minor(currency), currency, "en");
type AllocationInput = { studentId: string; courseId: string; amount: string | number };
type Person = { id: string; name: string; role?: string; email?: string; status?: string };
function EditorSurface({
  modal,
  open,
  title,
  onClose,
  children,
}: {
  modal: boolean;
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const glass = useStudentGlass();
  const { tr } = usePortalI18n();
  if (!modal) return <>{children}</>;
  if (glass) {
    return (
      <GlassModal
        open={open}
        onOpenChange={(value) => {
          if (!value) onClose();
        }}
        size="lg"
        className="aura-glass-overlay-modal"
        style={{ "--lg-modal-width": "896px" } as CSSProperties}
      >
        <GlassModal.Header>
          <GlassModal.Title>{title}</GlassModal.Title>
          <GlassModal.Close aria-label={tr("Close")} data-side="far" />
        </GlassModal.Header>
        <GlassModal.Body className="aura-overlay-body">{children}</GlassModal.Body>
      </GlassModal>
    );
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function CoursePlatform({
  view,
  students = [],
  teachers = [],
}: {
  view: string;
  students?: Person[];
  teachers?: Person[];
}) {
  const { user } = useAuth();
  const detail = usePortalDetailInfo();
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const admin = user?.role === "admin";
  const cardBox = glass ? "portal-card rounded-[22px] p-5" : box;
  const insetBox = glass
    ? admin
      ? "rounded-2xl border border-[var(--lg-separator)] bg-[var(--lg-within)] p-4"
      : cardBox
    : box;
  const glassSelectClass =
    "mt-1 min-h-11 w-full rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-field-glass)] px-3 py-2 text-sm text-[var(--lg-foreground)]";
  const glassTextareaClass =
    "mt-1 min-h-24 w-full rounded-xl border border-[var(--lg-separator)] bg-[var(--lg-field-glass)] px-3 py-2 text-sm text-[var(--lg-foreground)]";
  const [deviceZone, setDeviceZone] = useState("UTC");
  const [displayZone, setDisplayZone] = useState("UTC");
  useEffect(() => {
    const zone = browserTimezone();
    setDeviceZone(zone);
    setDisplayZone(zone);
  }, []);
  const [state, setState] = useState<State | null>(null),
    [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [courseId, setCourseId] = useState(""),
    [operation, setOperation] = useState(""),
    [values, setValues] = useState<Command["data"]>({});
  const [commands, setCommands] = useState<Command[]>([]),
    [draftId, setDraftId] = useState<string>(() => crypto.randomUUID());
  const [reason, setReason] = useState("");
  const [historicalPrompt, setHistoricalPrompt] = useState(false),
    [historicalApproved, setHistoricalApproved] = useState(false);
  const [deleteDraftTarget, setDeleteDraftTarget] = useState<State["drafts"][number] | null>(null);
  const [review, setReview] = useState<Review | null>(null),
    [acknowledged, setAcknowledged] = useState(false);
  const accountChanges = useMemo(
    () => (review ? reviewAccountChanges(review.before, review.after) : []),
    [review],
  );
  const changedAccountFields = accountReviewFields.filter((field) =>
    accountChanges.some((change) => change.fields.some((changed) => changed.key === field.key)),
  );
  const teacherChanges = useMemo(() => {
    if (!review) return [];
    const before = new Map(review.teacherBefore.map((earning) => [earning.id, earning]));
    const after = new Map(review.teacherAfter.map((earning) => [earning.id, earning]));
    return [...new Set([...before.keys(), ...after.keys()])].flatMap((id) => {
      const previous = before.get(id),
        next = after.get(id);
      return JSON.stringify(previous) === JSON.stringify(next)
        ? []
        : [next ?? { ...previous!, amount: 0, adjustment: 0 }];
    });
  }, [review]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [directory, setDirectory] = useState<Person[]>([]);
  const [showInactiveStudents, setShowInactiveStudents] = useState(false);
  const [unpricedIds, setUnpricedIds] = useState<string[]>([]);
  const [creatingCohort, setCreatingCohort] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<{
    courseId: string;
    studentId?: string;
    currency?: string;
  } | null>(null);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [eraseTarget, setEraseTarget] = useState<{
    id: string;
    name: string;
    revision: number;
  } | null>(null);
  const [eraseConfirmation, setEraseConfirmation] = useState("");
  const [eraseError, setEraseError] = useState("");
  const refresh = async () => {
    const loaded = await loadCourses("history");
    setState(loaded.state);
    setUnpricedIds(loaded.unpricedCourseIds ?? []);
    setAccounts(loaded.balances);
    setDirectory(loaded.people ?? []);
    setCourseId((id) =>
      id === "" || loaded.state.courses.some((c) => c.id === id)
        ? id
        : (loaded.state.courses[0]?.id ?? ""),
    );
  };
  useEffect(() => {
    let alive = true;
    loadCourses("history")
      .then((result) => {
        if (alive) {
          setState(result.state);
          setUnpricedIds(result.unpricedCourseIds ?? []);
          setAccounts(result.balances);
          setDirectory(result.people ?? []);
          setCourseId((id) => id || (admin ? "" : result.state.courses[0]?.id || ""));
        }
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [user?.id, view, admin]);
  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  };
  const reviewDraft = async (allowHistoricalCorrections = false) => {
    try {
      const nextReview = await reviewCourses(
        prepareDraftCommands(commands, allowHistoricalCorrections),
      );
      setReview(nextReview);
      setHistoricalApproved(allowHistoricalCorrections);
      setHistoricalPrompt(false);
      setAcknowledged(false);
    } catch (e) {
      if (!allowHistoricalCorrections && isHistoricalCorrectionError(e)) {
        setReview(null);
        setHistoricalApproved(false);
        setHistoricalPrompt(true);
        return;
      }
      throw e;
    }
  };
  const people = useMemo(() => {
    const merged = new Map<string, Person>();
    for (const person of [
      ...students.map((person) => ({ ...person, role: "student" })),
      ...teachers.map((person) => ({ ...person, role: "teacher" })),
      ...directory,
    ])
      merged.set(person.id, { ...merged.get(person.id), ...person });
    return [...merged.values()];
  }, [directory, students, teachers]);
  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const name = (id: string) => peopleById.get(id)?.name ?? id;
  const cohort = state?.courses.find((c) => c.id === courseId);
  const inputZone = cohort?.timezone ?? deviceZone;
  const op = operations.find((o) => o.type === operation);
  const studentTuition = op?.type === "tuition.set" && !!values.studentId;
  const fullTuition = useMemo(() => {
    if (!state || !studentTuition) return undefined;
    // Include cohort prices already staged in this draft.
    const pending = commands
      .filter((c) => c.type === "tuition.set" && !c.data.studentId && c.courseId === courseId)
      .map((c) => ({
        ...c.data,
        id: c.id,
        courseId: c.courseId!,
        studentId: null,
        subjectId: c.data.subjectId || null,
        until: c.data.until || null,
        units: c.data.units ?? 1,
        basis: c.data.basis ?? "lesson",
        percentOff: 0,
        fixedOff: 0,
      })) as State["terms"];
    return cohortTuition(
      { ...state, terms: [...pending.reverse(), ...state.terms] },
      courseId,
      values.from,
      values.subjectId || null,
    );
  }, [state, commands, studentTuition, courseId, values.from, values.subjectId]);
  useEffect(() => {
    if (!studentTuition) return;
    setValues((v) => ({
      ...v,
      amount: fullTuition ? fullTuition.amount / minor(fullTuition.currency) : "",
      currency: fullTuition?.currency ?? "AED",
      basis: fullTuition?.basis ?? "lesson",
      units: fullTuition?.units ?? 1,
    }));
  }, [studentTuition, fullTuition]);
  const choose = (type: string, initial: Command["data"] = {}, targetCourseId = courseId) => {
    setShowInactiveStudents(isInactiveStudent(peopleById.get(initial.studentId)?.status));
    const cohort = state?.courses.find((c) => c.id === targetCourseId);
    const inputZone = cohort?.timezone ?? deviceZone;
    setCourseId(targetCourseId);
    if (type === "receipt.record") {
      if (!cohort) {
        setError("Choose a cohort");
        return;
      }
      setOperation("");
      setPaymentTarget({
        courseId: cohort.id,
        studentId: initial.studentId,
        currency: initial.currency,
      });
      return;
    }
    if (type === "course.create") {
      setCreatingCohort(true);
      return;
    }
    const next = operations.find((o) => o.type === type);
    const defaults = Object.fromEntries(
      (next?.fields ?? []).map((f) => [
        f.key,
        f.value ?? (f.type === "check" ? false : (f.options?.[0] ?? "")),
      ]),
    );
    if (type === "course.edit" && cohort) Object.assign(defaults, cohort);
    if (type === "course.status" && cohort)
      defaults.status = cohort.status === "draft" ? "active" : cohort.status;
    if (type === "course.managers" && cohort) defaults.teacherIds = cohort.managerIds ?? [];
    if (type === "course.timezone") defaults.timezone = cohort?.timezone ?? deviceZone;
    const today = localTime(new Date().toISOString(), cohort?.timezone ?? deviceZone).slice(0, 10);
    if (state && type === "receipt.shared")
      Object.assign(defaults, sharedPaymentDefaults(state, targetCourseId, today));
    for (const f of next?.fields ?? [])
      if (f.type === "date" && !f.optional && !defaults[f.key]) defaults[f.key] = today;
    if (type === "plan.set" && cohort) {
      const effective = today > cohort.start ? today : cohort.start;
      const current = state?.plans
        .filter(
          (p) => p.courseId === cohort.id && !p.temporary && (!p.until || p.until > effective),
        )
        .sort((a, b) => b.from.localeCompare(a.from))[0];
      Object.assign(
        defaults,
        current
          ? { ...current, from: effective, until: current.until ? addDays(current.until, -1) : "" }
          : { from: effective, anchor: effective },
      );
    }

    if (type === "tuition.set" && cohort) {
      const effectiveFrom = today > cohort.start ? today : cohort.start;
      defaults.from = effectiveFrom;
      const full = state && cohortTuition(state, cohort.id, effectiveFrom);
      if (full)
        Object.assign(defaults, {
          amount: full.amount / minor(full.currency),
          discountedAmount:
            full.discountedAmount === undefined ? "" : full.discountedAmount / minor(full.currency),
          currency: full.currency,
          basis: full.basis,
          units: full.units,
        });
    }
    if (type === "enrollment.set" && cohort)
      Object.assign(defaults, {
        from: today > cohort.start ? today : cohort.start,
        until: cohort.end ? addDays(cohort.end, -0) : "",
      });
    setOperation(type);
    const nextValues = { ...defaults, ...initial };
    if (timedActions.has(type)) {
      nextValues.date = localTime(new Date().toISOString(), inputZone).slice(0, 10);
      if (type === "session.split") {
        nextValues.firstDate = nextValues.date;
        nextValues.secondDate = nextValues.date;
      }
      if (type === "session.edit" && initial.startsAt) {
        Object.assign(nextValues, lessonInputs(initial.startsAt, inputZone));
      }
      if (type === "session.edit") nextValues.timezone = inputZone;
    }
    setValues(nextValues);
    setReview(null);
    setHistoricalApproved(false);
    setHistoricalPrompt(false);
    setReason(next?.label ?? "");
  };
  const options = (f: Field): { id: string; name: string }[] => {
    if (!state) return [];
    if (f.options) return f.options.map((id) => ({ id, name: id }));
    const inCourse = <T extends { courseId: string }>(rows: T[]) =>
      rows.filter((x) => x.courseId === courseId);
    switch (f.type) {
      case "student":
      case "students":
      case "teacher":
      case "teachers": {
        const role = f.type === "student" || f.type === "students" ? "student" : "teacher";
        return people
          .filter((person) => person.role === role)
          .filter(
            (person) =>
              role !== "student" ||
              !isInactiveStudent(person.status) ||
              (operation !== "enrollment.set" && showInactiveStudents) ||
              person.id === values.studentId,
          )
          .map((person) => ({
            id: person.id,
            name: person.email ? `${person.name} · ${person.email}` : person.name,
          }));
      }
      case "subject":
        return cohort?.subjects ?? [];
      case "course":
      case "courses":
        return state.courses.map((c) => ({ id: c.id, name: c.name }));
      case "session":
      case "sessions":
        return inCourse(state.sessions).map((l) => ({
          id: l.id,
          name: `${localTime(l.startsAt, displayZone).replace("T", " ")} ${displayZone} · ${cohort?.subjects.find((x) => x.id === l.subjectId)?.name} · ${l.status}`,
        }));
      case "plan":
        return inCourse(state.plans)
          .map((p) => ({
            id: f.key === "series" ? p.series : p.id,
            name: `${p.from} → ${p.until ? addDays(p.until, -1) : "ongoing"} · ${p.time}${p.temporary ? " · temporary" : ""}`,
          }))
          .filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
      case "enrollment":
        return inCourse(state.enrollments)
          .filter(
            (e) =>
              showInactiveStudents ||
              !isInactiveStudent(peopleById.get(e.studentId)?.status) ||
              values[f.key] === e.id,
          )
          .map((e) => ({
            id: e.id,
            name: `${name(e.studentId)} · ${e.from} → ${e.until ? addDays(e.until, -1) : "ongoing"}`,
          }));
      case "obligation":
      case "obligations":
        return inCourse(state.obligations).map((o) => ({
          id: o.id,
          name: `${name(o.studentId)} · ${o.date} · ${price(o.amount + o.adjustment, o.currency)}${o.committed ? " · agreed" : ""}${o.active ? "" : " · released"}`,
        }));
      case "receipt":
        return state.events
          .filter((e) => e.kind === "receipt" && e.legs.some((l) => l.courseId === courseId))
          .map((e) => ({
            id: e.id,
            name: `${e.date} · ${e.reference} · ${price(e.amount, e.currency)} · ${e.status}`,
          }));
      case "earning":
        return inCourse(state.earnings).map((e) => ({
          id: e.id,
          name: `${name(e.teacherId)} · ${state.sessions.find((l) => l.id === e.sessionId)?.date} · ${price(e.amount + e.adjustment, e.currency)}`,
        }));
      case "resource":
        return state.resources;
      case "tuition":
        return inCourse(state.terms).map((t) => ({
          id: t.id,
          name: `${t.studentId ? name(t.studentId) : "Cohort default"} · ${t.from} · ${price(tuitionUnitPrice(t), t.currency)}`,
        }));
      default:
        return [];
    }
  };
  const update = (
    field: Field,
    value:
      | string
      | number
      | boolean
      | string[]
      | number[]
      | AllocationInput[]
      | Record<string, number>,
  ) => {
    setReview(null);
    setValues((current) => {
      let extra: Command["data"] = {};
      if (operation === "receipt.shared" && field.key === "currency" && state) {
        extra = sharedPaymentDefaults(
          state,
          courseId,
          localTime(new Date().toISOString(), cohort?.timezone ?? deviceZone).slice(0, 10),
          String(value),
        );
      }
      if (field.type === "session" && value) {
        const l = state!.sessions.find((l) => l.id === value)!;
        if (operation === "session.edit")
          extra = {
            ...l,
            ...lessonInputs(l.startsAt, inputZone),
            offsetMinutes: "",
            preserveInstant: false,
          };
      }
      if (field.type === "enrollment" && value) {
        const e = state!.enrollments.find((e) => e.id === value)!;
        if (operation === "enrollment.set")
          extra = { ...e, until: e.until ? addDays(e.until, -1) : "" };
      }
      if (field.type === "plan" && field.key === "series" && value) {
        const p = state!.plans
          .filter((p) => p.series === value)
          .sort((a, b) => b.from.localeCompare(a.from))[0];
        extra = {
          ...p,
          from: [
            p.from,
            cohort?.start ?? p.from,
            localTime(new Date().toISOString(), cohort?.timezone ?? "Asia/Dubai").slice(0, 10),
          ]
            .sort()
            .at(-1),
          until: p.until ? addDays(p.until, -1) : "",
        };
      }
      return { ...current, ...extra, [field.key]: value };
    });
  };
  const stage = () => {
    if (!op) return;
    if (studentTuition && !fullTuition)
      throw new Error("Set a full cohort price before setting a student price");
    validateChangeFields(op, values, reason);
    const data: Command["data"] = {};
    for (const f of op.fields) {
      const v = values[f.key];
      if ((v === "" || v === undefined) && f.optional) {
        if (["end", "until", "resourceId", "studentId", "subjectId"].includes(f.key))
          data[f.key] = null;
        continue;
      }
      if ((v === "" || v === undefined) && f.type !== "check")
        throw new Error(`Enter ${f.label.toLowerCase()}`);
      data[f.key] = f.type === "number" ? Number(v) : v;
    }
    if (studentTuition && data.discountedAmount === undefined) data.discountedAmount = data.amount;
    if (timedActions.has(op.type)) {
      data.timezone = inputZone;
    }
    if (op.type === "plan.set") data.timezone = inputZone;
    if (data.until) data.until = addDays(data.until, 1);
    if (data.subjectNames) {
      data.subjects = data.subjectNames
        .split("\n")
        .map((v: string) => v.trim())
        .filter(Boolean)
        .map((name: string) => ({ id: crypto.randomUUID(), name }));
      delete data.subjectNames;
    }
    if (op.type === "session.split") {
      data.parts = ["first", "second"].map((k) => ({
        date: data[`${k}Date`],
        time: data[`${k}Time`],
        minutes: data[`${k}Minutes`],
        offsetMinutes: data[`${k}Offset`],
      }));
    }
    const selectedCurrency =
      data.currency ??
      state?.events.find((e) => e.id === data.id)?.currency ??
      state?.obligations.find((o) => o.id === data.id)?.currency ??
      state?.earnings.find((e) => e.id === data.id)?.currency ??
      "AED";
    for (const key of ["amount", "minimum", "extra", "discountedAmount"])
      if (data[key] !== undefined)
        data[key] = Math.round(
          data[key] * (key === "amount" && data.basis === "share" ? 100 : minor(selectedCurrency)),
        );
    if (op.type === "course.reorganize") {
      const learners = [
        ...new Set(
          state!.enrollments
            .filter((e) => e.courseId === courseId && (!e.until || e.until > data.from))
            .map((e) => e.studentId),
        ),
      ];
      data.targets = [
        { id: crypto.randomUUID(), name: data.firstName, students: data.firstStudents },
        {
          id: crypto.randomUUID(),
          name: data.secondName,
          students: learners.filter((id) => !data.firstStudents.includes(id)),
        },
      ];
    }
    if (op.type === "course.merge") data.id = crypto.randomUUID();
    if (op.type === "course.managers") data.teacherIds ??= [];
    if (op.type === "receipt.shared" || data.allocations?.length)
      data.legs = data.allocations.map((a: AllocationInput) => ({
        ...a,
        amount: Math.round(Number(a.amount) * minor(selectedCurrency)),
        currency: selectedCurrency,
      }));
    if (data.teacherMinutes)
      data.teacherMinutes = Object.fromEntries(
        Object.entries(data.teacherMinutes).filter(([id]) => data.teachers.includes(id)),
      );
    const command: Command = {
      id: crypto.randomUUID(),
      type: op.type === "receipt.shared" ? "receipt.record" : op.type,
      courseId: op.type === "course.create" || op.type === "resource.set" ? undefined : courseId,
      reason: reason.trim(),
      data,
    };
    setCommands((list) => [...list, command]);
    setOperation("");
    setReview(null);
    setHistoricalApproved(false);
    setHistoricalPrompt(false);
    setNotice("Change added to your draft. Review the combined impact before saving.");
    if (admin) setDraftsOpen(true);
  };
  const visibleSessions =
    state?.sessions
      .filter((l) => !courseId || l.courseId === courseId)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt)) ?? [];
  const visibleAccounts = accounts.filter((a) => !courseId || a.courseId === courseId);
  const showMoney = ["payments", "billing", "overview"].includes(view);
  const detailCourse = detail ? state?.courses.find((course) => course.id === courseId) : undefined;
  if (creatingCohort && admin) {
    return (
      <CohortSetup
        students={people.filter((person) => person.role === "student")}
        teachers={people.filter((person) => person.role === "teacher")}
        timezone={deviceZone}
        onClose={() => setCreatingCohort(false)}
        onAccountCreated={(person) =>
          setDirectory((current) => [...current, { ...person, role: "student" }])
        }
        onSave={async (next, prepared, acknowledged, draft) => {
          const saved = await applyCourses(next, prepared.token, acknowledged);
          setState(saved.state);
          setAccounts(saved.balances);
          setCourseId(draft.id);
          setCreatingCohort(false);
          setOperation("");
          setReview(null);
          setNotice(
            draft.status === "active"
              ? "Cohort created and activated. Timetables, enrollment, tuition, and receipts are saved."
              : "Draft cohort created. Its teaching plan and payment settings are saved.",
          );
        }}
      />
    );
  }
  const timezoneControl = (
    <div
      className={
        glass
          ? "portal-card flex flex-wrap items-end gap-3 rounded-[22px] p-4"
          : "flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4"
      }
    >
      <label className="min-w-0 flex-1 text-sm font-medium">
        Show lesson times in
        <TimezoneSelect
          value={displayZone}
          onChange={setDisplayZone}
          localZone={deviceZone}
          label="Display timezone"
        />
      </label>
      {glass ? (
        <GlassButton type="button" onClick={() => setDisplayZone(deviceZone)}>
          Use my device timezone
        </GlassButton>
      ) : (
        <button className={secondary} onClick={() => setDisplayZone(deviceZone)}>
          Use my device timezone
        </button>
      )}
      <p className="w-full text-xs text-slate-600">
        Display only. Teaching times and billing dates use the cohort timezone.
      </p>
    </div>
  );
  return (
    <div className="min-w-0 space-y-5">
      {paymentTarget &&
        state &&
        state.courses.find((course) => course.id === paymentTarget.courseId) && (
          <RecordPaymentDialog
            key={paymentTarget.courseId}
            state={state}
            cohort={state.courses.find((course) => course.id === paymentTarget.courseId)!}
            students={people.filter((person) =>
              state.enrollments.some(
                (enrollment) =>
                  enrollment.courseId === paymentTarget.courseId &&
                  enrollment.studentId === person.id,
              ),
            )}
            studentId={paymentTarget.studentId}
            currency={paymentTarget.currency}
            onClose={() => setPaymentTarget(null)}
            onReview={reviewCourses}
            onSave={applyCourses}
            onSaved={async () => {
              await refresh();
              setNotice("Payment recorded");
            }}
          />
        )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="portal-page-heading">
          <p className="text-xs font-semibold uppercase tracking-widest text-sky-700">
            Administration
          </p>
          <h1 className="mt-2 break-words font-serif text-3xl text-slate-900">
            {admin
              ? (detail?.title ?? "Cohort management")
              : showMoney
                ? "Payments and coverage"
                : view === "attendance"
                  ? "Attendance and delivery"
                  : "Cohorts and timetable"}
          </h1>
          {admin && detailCourse && (
            <p className="mt-1 text-sm text-slate-500">
              {`${formatDisplayDate(detailCourse.start, intlLocale)} → ${detailCourse.end ? formatDisplayDate(detailCourse.end, intlLocale) : "Ongoing"}`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            className={
              glass
                ? "inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--lg-separator)] bg-[var(--lg-surface)] px-4 text-sm font-medium text-[var(--lg-foreground)] backdrop-blur-md transition-colors hover:bg-[var(--lg-highlight)]"
                : secondary
            }
            href="/guide"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="System guide (opens in a new tab)"
          >
            <BookOpen size={16} /> System guide
          </a>
          {glass ? (
            <GlassButton
              type="button"
              className="min-h-11"
              icon={<RefreshCw size={16} />}
              disabled={busy}
              onClick={() => perform(refresh)}
            >
              Refresh
            </GlassButton>
          ) : (
            <button className={secondary} disabled={busy} onClick={() => perform(refresh)}>
              <RefreshCw size={16} />
              Refresh
            </button>
          )}
        </div>
      </div>
      {!admin && (
        <div
          className={
            glass
              ? "portal-card flex flex-wrap items-end gap-3 rounded-[22px] p-4"
              : "flex flex-wrap items-end gap-3 rounded-xl border border-sky-100 bg-sky-50 p-4"
          }
        >
          <label className="min-w-64 text-sm font-semibold">
            Show lesson times in
            <TimezoneSelect
              value={displayZone}
              onChange={setDisplayZone}
              localZone={deviceZone}
              label="Display timezone"
            />
          </label>
          {glass ? (
            <GlassButton type="button" onClick={() => setDisplayZone(deviceZone)}>
              Use my device timezone
            </GlassButton>
          ) : (
            <button className={secondary} onClick={() => setDisplayZone(deviceZone)}>
              Use my device timezone
            </button>
          )}
          <p className="text-sm text-slate-600">
            Detected: {deviceZone}. Changing this view does not reschedule lessons or change billing
            dates.
          </p>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
          {notice}
        </div>
      )}
      {!state &&
        !error &&
        (glass ? (
          <div role="status" className="flex items-center gap-2 text-sm text-[var(--lg-muted)]">
            <GlassSpinner size="sm" aria-hidden="true" />
            <span>Loading cohorts…</span>
          </div>
        ) : (
          <p>Loading cohorts…</p>
        ))}
      {glass ? (
        <GlassDialog
          open={!!eraseTarget}
          onOpenChange={(open) => {
            if (!open && !busy) setEraseTarget(null);
          }}
          role="alertdialog"
          title="Delete cohort permanently?"
          description="Permanently deletes this cohort and all its lessons, attendance, homework, enrollments, billing, earnings, reports, and certificates. Student and teacher accounts, subjects, resources, and other cohorts’ payments stay intact. This cannot be undone."
          actions={
            <>
              <GlassButton
                type="button"
                className="min-h-11"
                disabled={busy}
                onClick={() => setEraseTarget(null)}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="button"
                destructive
                className="min-h-11"
                loading={busy}
                disabled={busy || !eraseTarget || eraseConfirmation !== eraseTarget.name}
                onClick={async () => {
                  if (!eraseTarget || !state || busy) return;
                  setBusy(true);
                  setEraseError("");
                  try {
                    const result = await eraseCourse(
                      eraseTarget.id,
                      eraseTarget.revision,
                      eraseConfirmation,
                    );
                    setCommands((pending) => commandsAfterErasure(pending, state, eraseTarget.id));
                    setState(result.state);
                    setAccounts(result.balances);
                    setUnpricedIds((ids) => ids.filter((id) => id !== eraseTarget.id));
                    setCourseId("");
                    setOperation("");
                    setReview(null);
                    setAcknowledged(false);
                    setHistoricalPrompt(false);
                    setHistoricalApproved(false);
                    setNotice("Cohort deleted. Shared data was kept.");
                    setError("");
                    setEraseTarget(null);
                  } catch (error) {
                    setEraseError(
                      error instanceof Error ? error.message : "Could not delete cohort",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Deleting…" : "Delete cohort"}
              </GlassButton>
            </>
          }
        >
          <div className="space-y-3">
            <p className="break-words text-sm font-semibold">{eraseTarget?.name}</p>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>Type the cohort name to confirm</span>
              <GlassInput
                size="lg"
                className="aura-overlay-input"
                value={eraseConfirmation}
                disabled={busy}
                autoComplete="off"
                onValueChange={setEraseConfirmation}
              />
            </label>
            {eraseError && (
              <p role="alert" className="aura-overlay-error">
                {eraseError}
              </p>
            )}
          </div>
        </GlassDialog>
      ) : (
        <AlertDialog
          open={!!eraseTarget}
          onOpenChange={(open) => {
            if (!open && !busy) setEraseTarget(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete cohort permanently?</AlertDialogTitle>
              <AlertDialogDescription>
                Permanently deletes this cohort and all its lessons, attendance, homework,
                enrollments, billing, earnings, reports, and certificates. Student and teacher
                accounts, subjects, resources, and other cohorts’ payments stay intact. This cannot
                be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <p className="break-words text-sm font-semibold">{eraseTarget?.name}</p>
            <label className="text-sm font-medium">
              Type the cohort name to confirm
              <input
                className={`${input} mt-2`}
                value={eraseConfirmation}
                disabled={busy}
                autoComplete="off"
                onChange={(event) => setEraseConfirmation(event.target.value)}
              />
            </label>
            {eraseError && (
              <p role="alert" className="text-sm text-red-700">
                {eraseError}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-red-700 text-white hover:bg-red-800"
                disabled={busy || !eraseTarget || eraseConfirmation !== eraseTarget.name}
                onClick={async (event) => {
                  event.preventDefault();
                  if (!eraseTarget || !state || busy) return;
                  setBusy(true);
                  setEraseError("");
                  try {
                    const result = await eraseCourse(
                      eraseTarget.id,
                      eraseTarget.revision,
                      eraseConfirmation,
                    );
                    setCommands((pending) => commandsAfterErasure(pending, state, eraseTarget.id));
                    setState(result.state);
                    setAccounts(result.balances);
                    setUnpricedIds((ids) => ids.filter((id) => id !== eraseTarget.id));
                    setCourseId("");
                    setOperation("");
                    setReview(null);
                    setAcknowledged(false);
                    setHistoricalPrompt(false);
                    setHistoricalApproved(false);
                    setNotice("Cohort deleted. Shared data was kept.");
                    setError("");
                    setEraseTarget(null);
                  } catch (error) {
                    setEraseError(
                      error instanceof Error ? error.message : "Could not delete cohort",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Deleting…" : "Delete cohort"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {state && (
        <>
          {admin ? (
            <AdminCohortWorkspace
              key={view}
              state={state}
              accounts={accounts}
              people={people}
              courseId={courseId}
              view={view}
              displayZone={displayZone}
              timezoneControl={timezoneControl}
              onSelect={(id) => {
                setCourseId(id);
                setOperation("");
              }}
              onAction={choose}
              onDrafts={() => setDraftsOpen(true)}
              onErase={(id) => {
                const target = state.courses.find((c) => c.id === id)!;
                setEraseTarget({ id, name: target.name, revision: state.revision });
                setEraseConfirmation("");
                setEraseError("");
              }}
              draftCount={commands.length}
              savedDraftCount={state.drafts.length}
              unpricedIds={unpricedIds}
              busy={busy}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <label className="min-w-64 flex-1 text-sm font-medium">
                  Cohort
                  {glass ? (
                    <GlassClassSelect
                      label="Cohort"
                      className="mt-1 w-full"
                      value={courseId}
                      onValueChange={(value) => {
                        setCourseId(value);
                        setOperation("");
                      }}
                      options={[
                        { value: "", label: "All cohorts" },
                        ...state.courses.map((c) => ({
                          value: c.id,
                          label: `${c.name} · ${c.status}`,
                        })),
                      ]}
                    />
                  ) : (
                    <select
                      className={`${input} mt-1`}
                      value={courseId}
                      onChange={(e) => {
                        setCourseId(e.target.value);
                        setOperation("");
                      }}
                    >
                      <option value="">All cohorts</option>
                      {state.courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} · {c.status}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
                {admin &&
                  (glass ? (
                    <GlassButton
                      type="button"
                      variant="filled"
                      className="min-h-11"
                      icon={<Plus size={16} />}
                      onClick={() => choose("course.create")}
                    >
                      New cohort
                    </GlassButton>
                  ) : (
                    <button className={button} onClick={() => choose("course.create")}>
                      <Plus size={16} />
                      New cohort
                    </button>
                  ))}
              </div>
              {cohort && (
                <div className={`${cardBox} flex flex-wrap items-center justify-between gap-4`}>
                  <div>
                    <h2 className="font-bold">{cohort.name}</h2>
                    {cohort.languageCode && (
                      <p className="mt-1 text-sm text-slate-600">
                        {courseLanguageName(cohort.languageCode)}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-slate-500">
                      {cohort.start} → {cohort.end ?? "Open-ended"} · {cohort.timezone} ·{" "}
                      {cohort.endRule === "date"
                        ? "Date bounded"
                        : `${cohort.target} ${cohort.endRule}`}
                    </p>
                    {!cohort.end && (
                      <p className="mt-1 text-xs text-amber-800">
                        Future lessons are a limited forecast; a credit balance does not mean the
                        entire open-ended course is paid.
                      </p>
                    )}
                  </div>
                  {admin && (
                    <div className="flex gap-2">
                      {glass ? (
                        <>
                          <GlassButton
                            type="button"
                            className="min-h-11"
                            onClick={() => choose("course.edit")}
                          >
                            Edit details
                          </GlassButton>
                          <GlassButton
                            type="button"
                            className="min-h-11"
                            onClick={() => choose("plan.set")}
                          >
                            Edit timetable
                          </GlassButton>
                          <GlassButton
                            type="button"
                            className="min-h-11"
                            onClick={() => choose("receipt.record")}
                          >
                            Record payment
                          </GlassButton>
                        </>
                      ) : (
                        <>
                          <button className={secondary} onClick={() => choose("course.edit")}>
                            Edit details
                          </button>
                          <button className={secondary} onClick={() => choose("plan.set")}>
                            Edit timetable
                          </button>
                          <button className={secondary} onClick={() => choose("receipt.record")}>
                            Record payment
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          <EditorSurface
            modal={admin}
            open={!!operation}
            title={op?.label ?? "Make a change"}
            onClose={() => setOperation("")}
          >
            {admin && error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                {error}
              </p>
            )}
            {(admin || user?.role === "teacher") && (
              <div className={admin ? "min-w-0" : insetBox}>
                <label className="text-sm font-semibold">
                  Make a change
                  <select
                    value={operation}
                    onChange={(e) => choose(e.target.value)}
                    className={glass ? glassSelectClass : `${input} mt-2`}
                  >
                    <option value="">Choose an action…</option>
                    {[...new Set(operations.map((o) => o.group))].map((group) => (
                      <optgroup key={group} label={group}>
                        {operations
                          .filter(
                            (o) => o.group === group && (admin || o.type === "session.attendance"),
                          )
                          .map((o) => (
                            <option
                              key={o.type}
                              disabled={
                                !courseId && !["course.create", "resource.set"].includes(o.type)
                              }
                              value={o.type}
                            >
                              {o.label}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                {op && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      perform(async () => stage());
                    }}
                    className="mt-5 space-y-4"
                  >
                    <p className="text-sm text-slate-500">{op.help}</p>
                    {timedActions.has(op.type) ? (
                      <div className="rounded-xl bg-sky-50 p-4 text-sm">
                        <p className="font-semibold">Cohort timezone: {inputZone}</p>
                        <p className="mt-2">
                          Enter dates and times in this timezone. Viewers see them in their local
                          time.
                        </p>
                      </div>
                    ) : (
                      <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-950">
                        {op.type === "plan.set"
                          ? `Times and dates use the cohort timezone (${inputZone}).`
                          : `Dates use the cohort timezone (${cohort?.timezone ?? values.timezone ?? deviceZone}) and aren’t converted across timezones.`}
                      </p>
                    )}
                    <a
                      href={`/guide?article=${encodeURIComponent(op.type)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 underline underline-offset-4"
                    >
                      <BookOpen size={16} /> Help for this action (opens in a new tab)
                    </a>
                    {op.type !== "enrollment.set" &&
                      op.fields.some((field) =>
                        ["student", "students", "enrollment"].includes(field.type ?? ""),
                      ) && (
                        <ShowInactiveToggle
                          records="students"
                          checked={showInactiveStudents}
                          onChange={(checked) => {
                            setShowInactiveStudents(checked);
                            if (!checked)
                              setValues((current) => {
                                const next = { ...current };
                                for (const field of op.fields) {
                                  const inactive = (id: string) =>
                                    isInactiveStudent(peopleById.get(id)?.status);
                                  if (field.type === "student" && inactive(current[field.key]))
                                    next[field.key] = "";
                                  if (
                                    field.type === "students" &&
                                    Array.isArray(current[field.key])
                                  )
                                    next[field.key] = current[field.key].filter(
                                      (id: string) => !inactive(id),
                                    );
                                  if (
                                    field.type === "enrollment" &&
                                    inactive(
                                      state.enrollments.find((e) => e.id === current[field.key])
                                        ?.studentId ?? "",
                                    )
                                  )
                                    next[field.key] = "";
                                }
                                return next;
                              });
                          }}
                        />
                      )}
                    <div className="grid gap-4 sm:grid-cols-2">
                      {op.fields.map((f) => {
                        const choices = options(f),
                          multi = [
                            "teachers",
                            "sessions",
                            "obligations",
                            "students",
                            "courses",
                          ].includes(f.type ?? "");
                        return (
                          <div key={f.key} className="text-sm font-medium">
                            {f.label}
                            {f.optional && (
                              <span className="font-normal text-slate-400"> · optional</span>
                            )}
                            {f.type === "currency" ? (
                              <CurrencySelect
                                label={f.label}
                                className={`${input} mt-1`}
                                value={values[f.key] ?? ""}
                                onChange={(currency) => update(f, currency)}
                                disabled={studentTuition}
                              />
                            ) : f.type === "language" ? (
                              glass ? (
                                <GlassClassSelect
                                  label={f.label}
                                  className="mt-1 w-full"
                                  value={values[f.key] ?? ""}
                                  onValueChange={(value) => update(f, value)}
                                  options={[
                                    { value: "", label: "Choose a language" },
                                    ...courseLanguages.map(({ code, name }) => ({
                                      value: code,
                                      label: name,
                                    })),
                                  ]}
                                />
                              ) : (
                                <select
                                  aria-label={f.label}
                                  className={input}
                                  value={values[f.key] ?? ""}
                                  onChange={(e) => update(f, e.target.value)}
                                >
                                  <option value="">Choose a language</option>
                                  {courseLanguages.map(({ code, name }) => (
                                    <option key={code} value={code}>
                                      {name}
                                    </option>
                                  ))}
                                </select>
                              )
                            ) : f.key === "timezone" ? (
                              <TimezoneSelect
                                value={values[f.key] ?? deviceZone}
                                onChange={(zone) => update(f, zone)}
                                localZone={deviceZone}
                                label={f.label}
                              />
                            ) : f.type === "participation" ? (
                              <div className="mt-2 space-y-2">
                                {(values.teachers || []).map((id: string) => (
                                  <label key={id} className="flex items-center gap-2">
                                    {name(id)}
                                    {glass ? (
                                      <GlassInput
                                        size="lg"
                                        className="aura-overlay-input"
                                        aria-label={`${name(id)} teaching minutes`}
                                        type="number"
                                        min={0}
                                        max={values.minutes}
                                        value={String(
                                          values.teacherMinutes?.[id] ?? values.minutes ?? 60,
                                        )}
                                        onValueChange={(nextValue) =>
                                          update(f, {
                                            ...(values.teacherMinutes || {}),
                                            [id]: Number(nextValue),
                                          })
                                        }
                                      />
                                    ) : (
                                      <input
                                        className={input}
                                        aria-label={`${name(id)} teaching minutes`}
                                        type="number"
                                        min={0}
                                        max={values.minutes}
                                        value={values.teacherMinutes?.[id] ?? values.minutes ?? 60}
                                        onChange={(e) =>
                                          update(f, {
                                            ...(values.teacherMinutes || {}),
                                            [id]: Number(e.target.value),
                                          })
                                        }
                                      />
                                    )}
                                  </label>
                                ))}
                              </div>
                            ) : f.type === "allocations" ? (
                              <div className="mt-2 space-y-2">
                                {(values[f.key] || []).map((leg: AllocationInput, i: number) => (
                                  <div key={i} className="grid grid-cols-3 gap-2">
                                    <SearchPicker
                                      label="Allocation student"
                                      choices={options({
                                        key: "studentId",
                                        label: "Student",
                                        type: "student",
                                      })}
                                      value={leg.studentId}
                                      onChange={(value) =>
                                        update(
                                          f,
                                          values[f.key].map((a: AllocationInput, j: number) =>
                                            j === i ? { ...a, studentId: value } : a,
                                          ),
                                        )
                                      }
                                    />
                                    <SearchPicker
                                      label="Allocation cohort"
                                      choices={state.courses.map((c) => ({
                                        id: c.id,
                                        name: c.name,
                                      }))}
                                      value={leg.courseId}
                                      onChange={(value) =>
                                        update(
                                          f,
                                          values[f.key].map((a: AllocationInput, j: number) =>
                                            j === i ? { ...a, courseId: value } : a,
                                          ),
                                        )
                                      }
                                    />
                                    {glass ? (
                                      <GlassInput
                                        size="lg"
                                        aria-label="Allocation amount"
                                        required
                                        type="number"
                                        step="any"
                                        className="aura-overlay-input"
                                        value={String(leg.amount)}
                                        onValueChange={(nextValue) =>
                                          update(
                                            f,
                                            values[f.key].map((a: AllocationInput, j: number) =>
                                              j === i ? { ...a, amount: nextValue } : a,
                                            ),
                                          )
                                        }
                                      />
                                    ) : (
                                      <input
                                        aria-label="Allocation amount"
                                        required
                                        type="number"
                                        step="any"
                                        className={input}
                                        value={leg.amount}
                                        onChange={(e) =>
                                          update(
                                            f,
                                            values[f.key].map((a: AllocationInput, j: number) =>
                                              j === i ? { ...a, amount: e.target.value } : a,
                                            ),
                                          )
                                        }
                                      />
                                    )}
                                  </div>
                                ))}
                                {glass ? (
                                  <GlassButton
                                    type="button"
                                    className="min-h-11"
                                    onClick={() =>
                                      update(f, [
                                        ...(values[f.key] || []),
                                        { studentId: "", courseId, amount: "" },
                                      ])
                                    }
                                  >
                                    Add allocation
                                  </GlassButton>
                                ) : (
                                  <button
                                    type="button"
                                    className={secondary}
                                    onClick={() =>
                                      update(f, [
                                        ...(values[f.key] || []),
                                        { studentId: "", courseId, amount: "" },
                                      ])
                                    }
                                  >
                                    Add allocation
                                  </button>
                                )}
                              </div>
                            ) : f.type === "check" ? (
                              glass ? (
                                <div className="mt-1">
                                  <GlassSwitch
                                    aria-label={f.label}
                                    checked={!!values[f.key]}
                                    onCheckedChange={(checked) => update(f, checked)}
                                  />
                                </div>
                              ) : (
                                <input
                                  aria-label={f.label}
                                  className="ml-3"
                                  type="checkbox"
                                  checked={!!values[f.key]}
                                  onChange={(e) => update(f, e.target.checked)}
                                />
                              )
                            ) : f.type === "weekdays" ? (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, i) => (
                                  <label className="flex min-h-11 items-center gap-1.5" key={day}>
                                    <input
                                      type="checkbox"
                                      checked={(values[f.key] || []).includes(i)}
                                      onChange={(e) =>
                                        update(
                                          f,
                                          e.target.checked
                                            ? [...(values[f.key] || []), i]
                                            : (values[f.key] || []).filter((x: number) => x !== i),
                                        )
                                      }
                                    />
                                    {day}
                                  </label>
                                ))}
                              </div>
                            ) : !f.options &&
                              !["text", "date", "number", "time", undefined].includes(f.type) ? (
                              <SearchPicker
                                label={f.label}
                                choices={choices}
                                multiple={multi}
                                optional={f.optional}
                                emptyLabel={
                                  op.type === "tuition.set"
                                    ? f.key === "studentId"
                                      ? "All students in this cohort"
                                      : f.key === "subjectId"
                                        ? "All subjects in this cohort"
                                        : undefined
                                    : undefined
                                }
                                value={values[f.key] || (multi ? [] : "")}
                                onChange={(value) => update(f, value)}
                              />
                            ) : f.options ||
                              !["text", "date", "number", "time", undefined].includes(f.type) ? (
                              glass && !multi ? (
                                <GlassClassSelect
                                  label={f.label}
                                  className="mt-1 w-full"
                                  disabled={studentTuition && f.key === "basis"}
                                  required={!f.optional}
                                  value={String(values[f.key] || "")}
                                  onValueChange={(value) => update(f, value)}
                                  options={[
                                    { value: "", label: f.optional ? "Default" : "Choose…" },
                                    ...choices.map((x) => ({ value: x.id, label: x.name })),
                                  ]}
                                />
                              ) : (
                                <select
                                  aria-label={f.label}
                                  className={glass ? glassSelectClass : `${input} mt-1`}
                                  multiple={multi}
                                  disabled={studentTuition && f.key === "basis"}
                                  required={!f.optional}
                                  value={values[f.key] || (multi ? [] : "")}
                                  onChange={(e) =>
                                    update(
                                      f,
                                      multi
                                        ? Array.from(e.target.selectedOptions, (x) => x.value)
                                        : e.target.value,
                                    )
                                  }
                                >
                                  {!multi && (
                                    <option value="">{f.optional ? "Default" : "Choose…"}</option>
                                  )}
                                  {choices.map((x, i) => (
                                    <option key={`${x.id}/${i}`} value={x.id}>
                                      {x.name}
                                    </option>
                                  ))}
                                </select>
                              )
                            ) : f.key === "subjectNames" ? (
                              <textarea
                                aria-label={f.label}
                                className={glass ? glassTextareaClass : `${input} mt-1`}
                                required={!f.optional}
                                value={values[f.key] ?? ""}
                                onChange={(e) => update(f, e.target.value)}
                              />
                            ) : glass ? (
                              <GlassInput
                                size="lg"
                                aria-label={f.label}
                                className="aura-overlay-input mt-1"
                                type={f.type ?? "text"}
                                required={!f.optional}
                                disabled={studentTuition && ["basis", "units"].includes(f.key)}
                                readOnly={studentTuition && f.key === "amount"}
                                min={
                                  op.type === "tuition.set" &&
                                  ["amount", "discountedAmount"].includes(f.key)
                                    ? 0
                                    : undefined
                                }
                                max={f.key === "discountedAmount" ? values.amount : undefined}
                                placeholder={
                                  f.key === "discountedAmount" ? String(values.amount) : undefined
                                }
                                step={f.type === "number" ? "any" : undefined}
                                value={String(values[f.key] ?? "")}
                                onValueChange={(nextValue) => update(f, nextValue)}
                              />
                            ) : (
                              <input
                                aria-label={f.label}
                                className={`${input} mt-1`}
                                type={f.type ?? "text"}
                                required={!f.optional}
                                disabled={studentTuition && ["basis", "units"].includes(f.key)}
                                readOnly={studentTuition && f.key === "amount"}
                                min={
                                  op.type === "tuition.set" &&
                                  ["amount", "discountedAmount"].includes(f.key)
                                    ? 0
                                    : undefined
                                }
                                max={f.key === "discountedAmount" ? values.amount : undefined}
                                placeholder={
                                  f.key === "discountedAmount" ? String(values.amount) : undefined
                                }
                                step={f.type === "number" ? "any" : undefined}
                                value={values[f.key] ?? ""}
                                onChange={(e) => update(f, e.target.value)}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {op.type === "tuition.set" && (
                      <p className="rounded-xl bg-slate-50 p-3 text-sm">
                        {!studentTuition || fullTuition ? (
                          <>
                            Calculated discount:{" "}
                            <output aria-label="Calculated discount">
                              {discountFromPrices(
                                Number(values.amount),
                                Number(
                                  values.discountedAmount === "" ||
                                    values.discountedAmount === undefined
                                    ? values.amount
                                    : values.discountedAmount,
                                ),
                              )}
                              %
                            </output>
                          </>
                        ) : (
                          "Set a full cohort price for these effective dates first."
                        )}
                      </p>
                    )}
                    {op.type === "plan.set" && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                        <p>
                          Applies from {values.from || "the effective date"} onward; earlier dates
                          keep their previous schedule. To change past lessons, set an earlier start
                          date — you’ll review all effects before saving.
                        </p>
                      </div>
                    )}
                    <label className="block text-sm font-medium">
                      Reason
                      <textarea
                        className={glass ? glassTextareaClass : `${input} mt-1`}
                        maxLength={1000}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        required
                      />
                    </label>
                    <div className="flex gap-2">
                      {glass ? (
                        <>
                          <GlassButton
                            type="submit"
                            variant="filled"
                            className="min-h-11"
                            loading={busy}
                            disabled={busy}
                          >
                            Add to draft
                            <ArrowRight size={16} />
                          </GlassButton>
                          <GlassButton
                            type="button"
                            className="min-h-11"
                            onClick={() => setOperation("")}
                          >
                            Cancel
                          </GlassButton>
                        </>
                      ) : (
                        <>
                          <button className={button} disabled={busy}>
                            Add to draft
                            <ArrowRight size={16} />
                          </button>
                          <button
                            type="button"
                            className={secondary}
                            onClick={() => setOperation("")}
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </form>
                )}
              </div>
            )}
          </EditorSurface>
          <EditorSurface
            modal={admin}
            open={draftsOpen}
            title="Drafts & review"
            onClose={() => setDraftsOpen(false)}
          >
            {admin && error && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                {error}
              </p>
            )}
            {admin && !state.drafts.length && !commands.length && (
              <p className="py-8 text-center text-sm text-slate-600">
                No pending changes. Open an action in a cohort to start a draft.
              </p>
            )}
            {admin && state.drafts.length > 0 && (
              <div className={insetBox}>
                <h2 className="font-semibold">Saved drafts</h2>
                <div className="mt-3 grid gap-2">
                  {state.drafts.map((d) => (
                    <div
                      key={d.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${glass ? "border-[var(--lg-separator)] bg-[var(--lg-surface)]" : "border-slate-200 bg-slate-50"}`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {d.commands.length} {d.commands.length === 1 ? "change" : "changes"}
                          {d.commands[0]
                            ? ` · ${operations.find((o) => o.type === d.commands[0].type)?.label ?? d.commands[0].type}`
                            : ""}
                        </p>
                        <p className="mt-1 truncate text-sm text-slate-500">
                          {d.commands[0]?.reason || "Saved draft"}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        {glass ? (
                          <GlassButton
                            type="button"
                            className="min-h-11"
                            disabled={busy || commands.length > 0}
                            onClick={() => {
                              setCommands(removeHistoricalCorrections(d.commands));
                              setDraftId(d.id);
                              setHistoricalApproved(false);
                              setHistoricalPrompt(false);
                              setReview(null);
                              setNotice(
                                d.revision === state.revision
                                  ? "Draft restored."
                                  : "Draft restored. Published data has changed; review its new impact.",
                              );
                            }}
                          >
                            Open draft
                          </GlassButton>
                        ) : (
                          <button
                            className={secondary}
                            disabled={busy || commands.length > 0}
                            onClick={() => {
                              setCommands(removeHistoricalCorrections(d.commands));
                              setDraftId(d.id);
                              setHistoricalApproved(false);
                              setHistoricalPrompt(false);
                              setReview(null);
                              setNotice(
                                d.revision === state.revision
                                  ? "Draft restored."
                                  : "Draft restored. Published data has changed; review its new impact.",
                              );
                            }}
                          >
                            Open draft
                          </button>
                        )}
                        {glass ? (
                          <GlassButton
                            type="button"
                            destructive
                            className="min-h-11"
                            disabled={busy}
                            icon={<Trash2 size={16} />}
                            aria-label={`Delete saved draft with ${d.commands.length} ${d.commands.length === 1 ? "change" : "changes"}`}
                            onClick={() => setDeleteDraftTarget(d)}
                          >
                            Delete
                          </GlassButton>
                        ) : (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <button
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40"
                                disabled={busy}
                                aria-label={`Delete saved draft with ${d.commands.length} ${d.commands.length === 1 ? "change" : "changes"}`}
                              >
                                <Trash2 size={16} /> Delete
                              </button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete this saved draft?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This permanently removes its {d.commands.length}{" "}
                                  {d.commands.length === 1 ? "change" : "changes"}. It does not undo
                                  or change anything already applied to cohorts, lessons, billing,
                                  or teacher payments.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Keep draft</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-red-700 text-white hover:bg-red-800"
                                  onClick={() =>
                                    perform(async () => {
                                      await deleteCourseDraft(d.id);
                                      if (draftId === d.id) {
                                        setCommands([]);
                                        setReview(null);
                                        setOperation("");
                                        setHistoricalApproved(false);
                                        setHistoricalPrompt(false);
                                        setDraftId(crypto.randomUUID());
                                      }
                                      setNotice(
                                        "Saved draft deleted. Published data was not changed.",
                                      );
                                      await refresh();
                                    })
                                  }
                                >
                                  Delete saved draft
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {glass && (
                  <GlassDialog
                    open={!!deleteDraftTarget}
                    onOpenChange={(open) => {
                      if (!open && !busy) setDeleteDraftTarget(null);
                    }}
                    role="alertdialog"
                    title="Delete this saved draft?"
                    description={
                      deleteDraftTarget
                        ? `This permanently removes its ${deleteDraftTarget.commands.length} ${deleteDraftTarget.commands.length === 1 ? "change" : "changes"}. It does not undo or change anything already applied to cohorts, lessons, billing, or teacher payments.`
                        : ""
                    }
                    actions={
                      <>
                        <GlassButton
                          type="button"
                          className="min-h-11"
                          disabled={busy}
                          onClick={() => setDeleteDraftTarget(null)}
                        >
                          Keep draft
                        </GlassButton>
                        <GlassButton
                          type="button"
                          destructive
                          className="min-h-11"
                          loading={busy}
                          disabled={busy || !deleteDraftTarget}
                          onClick={() => {
                            if (!deleteDraftTarget) return;
                            const target = deleteDraftTarget;
                            void perform(async () => {
                              await deleteCourseDraft(target.id);
                              if (draftId === target.id) {
                                setCommands([]);
                                setReview(null);
                                setOperation("");
                                setHistoricalApproved(false);
                                setHistoricalPrompt(false);
                                setDraftId(crypto.randomUUID());
                              }
                              setDeleteDraftTarget(null);
                              setNotice("Saved draft deleted. Published data was not changed.");
                              await refresh();
                            });
                          }}
                        >
                          Delete saved draft
                        </GlassButton>
                      </>
                    }
                  />
                )}
              </div>
            )}
            {commands.length > 0 && (
              <div className={insetBox}>
                <h2 className="font-bold">
                  Your draft · {commands.length} {commands.length === 1 ? "change" : "changes"}
                </h2>
                <ol className="my-4 space-y-2">
                  {commands.map((c, i) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm"
                    >
                      <div>
                        <span>
                          {i + 1}. {operations.find((o) => o.type === c.type)?.label} — {c.reason}
                        </span>
                        <details className="mt-2 text-xs text-slate-600">
                          <summary className="cursor-pointer">Review entered values</summary>
                          {timedActions.has(c.type) && (
                            <p className="mt-2">
                              Saved calendar times:{" "}
                              {c.data.timezone ??
                                state.courses.find((x) => x.id === c.courseId)?.timezone}
                              . The combined review shows {displayZone}.
                            </p>
                          )}
                          <dl className="mt-2 grid gap-1">
                            {operations
                              .find((o) => o.type === c.type)
                              ?.fields.filter((f) => c.data[f.key] !== undefined)
                              .map((f) => {
                                const raw = c.data[f.key];
                                const display =
                                  typeof raw === "boolean"
                                    ? raw
                                      ? "Yes"
                                      : "No"
                                    : f.key === "amount" && c.data.basis === "share"
                                      ? `${raw / 100}%`
                                      : ["amount", "minimum", "extra", "discountedAmount"].includes(
                                            f.key,
                                          )
                                        ? price(
                                            raw,
                                            c.data.currency ??
                                              state.events.find((e) => e.id === c.data.id)
                                                ?.currency ??
                                              state.obligations.find((o) => o.id === c.data.id)
                                                ?.currency ??
                                              state.earnings.find((e) => e.id === c.data.id)
                                                ?.currency ??
                                              "AED",
                                          )
                                        : f.key === "until"
                                          ? raw
                                            ? addDays(raw, -1)
                                            : "Open-ended"
                                          : Array.isArray(raw)
                                            ? raw
                                                .map((v) =>
                                                  typeof v === "string" ? name(v) : String(v),
                                                )
                                                .join(", ")
                                            : (options(f).find((o) => o.id === raw)?.name ??
                                              String(raw));
                                return (
                                  <div key={f.key}>
                                    <dt className="inline font-semibold">{f.label}: </dt>
                                    <dd className="inline">{display}</dd>
                                  </div>
                                );
                              })}
                            {c.data.legs?.map((l: Leg, index: number) => (
                              <div key={index}>
                                {name(l.studentId)} ·{" "}
                                {state.courses.find((x) => x.id === l.courseId)?.name} ·{" "}
                                {price(l.amount, l.currency)}
                              </div>
                            ))}
                          </dl>
                        </details>
                      </div>
                      {glass ? (
                        <GlassButton
                          type="button"
                          size="sm"
                          className="aura-glass-icon min-h-11 min-w-11 shrink-0"
                          aria-label="Remove draft change"
                          icon={<X size={16} />}
                          onClick={() => {
                            const remaining = commands.filter((x) => x.id !== c.id);
                            setCommands(remaining);
                            setHistoricalApproved(false);
                            setHistoricalPrompt(false);
                            setReview(null);
                          }}
                        />
                      ) : (
                        <button
                          aria-label="Remove draft change"
                          onClick={() => {
                            const remaining = commands.filter((x) => x.id !== c.id);
                            setCommands(remaining);
                            setHistoricalApproved(false);
                            setHistoricalPrompt(false);
                            setReview(null);
                          }}
                        >
                          <X size={16} />
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {glass ? (
                      <>
                        <GlassButton
                          type="button"
                          className="min-h-11"
                          icon={<Save size={16} />}
                          disabled={busy || !admin}
                          onClick={() =>
                            perform(async () => {
                              await saveCourseDraft(draftId, removeHistoricalCorrections(commands));
                              setNotice(
                                "Draft saved. Published lessons and billing are unchanged.",
                              );
                              await refresh();
                            })
                          }
                        >
                          Save draft
                        </GlassButton>
                        <GlassButton
                          type="button"
                          variant="filled"
                          className="min-h-11"
                          loading={busy}
                          disabled={busy}
                          onClick={() => perform(() => reviewDraft(false))}
                        >
                          Review combined impact
                          <ArrowRight size={16} />
                        </GlassButton>
                      </>
                    ) : (
                      <>
                        <button
                          className={secondary}
                          disabled={busy || !admin}
                          onClick={() =>
                            perform(async () => {
                              await saveCourseDraft(draftId, removeHistoricalCorrections(commands));
                              setNotice(
                                "Draft saved. Published lessons and billing are unchanged.",
                              );
                              await refresh();
                            })
                          }
                        >
                          <Save size={16} />
                          Save draft
                        </button>
                        <button
                          className={button}
                          disabled={busy}
                          onClick={() => perform(() => reviewDraft(false))}
                        >
                          Review combined impact
                          <ArrowRight size={16} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
            {review && (
              <div className={`${insetBox} space-y-4`}>
                <h2 className="text-lg font-bold">Review before applying</h2>
                {historicalApproved && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                    Historical correction approved for this review. Check the past lesson,
                    attendance, student charge, and teacher earning effects below before applying.
                  </div>
                )}
                {!!review.deprecatedLessons?.length && (
                  <section
                    aria-label={tr("Lessons to cancel")}
                    className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"
                  >
                    <h3 className="font-semibold">
                      {tr("Lessons to cancel")} · {review.deprecatedLessons.length}
                    </h3>
                    <p className="mt-2">
                      {tr(
                        "Upcoming lessons will be cancelled and removed from active schedules. Past learning and financial records stay intact.",
                      )}
                    </p>
                    <ul className="mt-3 max-h-48 list-disc overflow-auto pl-5">
                      {review.deprecatedLessons.map((lesson) => (
                        <li key={lesson.id}>
                          {state.courses.find((c) => c.id === lesson.courseId)?.name} ·{" "}
                          {localTime(lesson.startsAt, displayZone)} {displayZone} ·{" "}
                          {tr(lesson.status)}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {review.lessons.length > 0 && (
                  <>
                    <p className="text-sm text-slate-500">
                      {review.lessons.length}{" "}
                      {review.lessons.length === 1 ? "lesson change" : "lesson changes"}.
                    </p>
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr>
                            <th className="p-2">Lesson</th>
                            <th className="p-2">Before</th>
                            <th className="p-2">After</th>
                          </tr>
                        </thead>
                        <tbody>
                          {review.lessons.map((l) => (
                            <tr key={l.id} className="border-t">
                              <td className="p-2">
                                {state.courses.find((c) => c.id === l.after.courseId)?.name ??
                                  "New cohort"}
                              </td>
                              <td className="p-2">
                                {l.before
                                  ? `${localTime(l.before.startsAt, displayZone)} ${displayZone} · ${l.before.minutes}m · ${l.before.status} · ${l.before.teachers.map(name).join(", ") || "No teacher"}`
                                  : "New"}
                              </td>
                              <td className="p-2">
                                {localTime(l.after.startsAt, displayZone)} {displayZone} ·{" "}
                                {l.after.minutes}m · {l.after.status} ·{" "}
                                {l.after.teachers.map(name).join(", ") || "No teacher"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {accountChanges.length > 0 && (
                  <div className="overflow-auto">
                    <table
                      aria-label="Student financial changes"
                      className="w-full text-left text-sm"
                    >
                      <thead>
                        <tr>
                          <th className="p-2">Student / cohort / currency</th>
                          {changedAccountFields.map((field) => (
                            <th key={field.key} className="p-2">
                              {field.label} before → after
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {accountChanges.map(({ id, account: a, before, after }) => {
                          return (
                            <tr key={id} className="border-t">
                              <td className="p-2">
                                {name(a.studentId)} ·{" "}
                                {state.courses.find((c) => c.id === a.courseId)?.name ??
                                  "New cohort"}{" "}
                                · {a.currency}
                              </td>
                              {changedAccountFields.map((field) => {
                                const previous = field.value(before),
                                  next = field.value(after);
                                const display = (value: number | string | null) =>
                                  typeof value === "number"
                                    ? price(value, a.currency)
                                    : (value ?? "None");
                                return (
                                  <td key={field.key} className="p-2">
                                    {previous === next
                                      ? "—"
                                      : `${display(previous)} → ${display(next)}`}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {teacherChanges.length > 0 && (
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">
                      Teacher cost changes
                    </summary>
                    {teacherChanges.map((e) => (
                      <p key={e.id} className="mt-2 text-sm">
                        {name(e.teacherId)} ·{" "}
                        {price(
                          review.teacherBefore.find((b) => b.id === e.id)?.amount ?? 0,
                          e.currency,
                        )}{" "}
                        → {price(e.amount + e.adjustment, e.currency)}
                        {e.paid ? ` · paid ${price(e.paid, e.currency)}` : ""}
                      </p>
                    ))}
                  </details>
                )}
                {review.issues.length > 0 && (
                  <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
                    <ul className="max-h-40 list-disc space-y-1 overflow-auto pl-4">
                      {review.issues.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                    <label className="mt-3 flex gap-2">
                      <input
                        type="checkbox"
                        checked={acknowledged}
                        onChange={(e) => setAcknowledged(e.target.checked)}
                      />
                      I have reviewed these warnings.
                    </label>
                  </div>
                )}
                {glass ? (
                  <GlassButton
                    type="button"
                    variant="filled"
                    className="min-h-11"
                    loading={busy}
                    disabled={busy || (review.issues.length > 0 && !acknowledged)}
                    onClick={() =>
                      perform(async () => {
                        const reviewedCommands = prepareDraftCommands(commands, historicalApproved);
                        const result = await applyCourses(
                          reviewedCommands,
                          review.token,
                          acknowledged,
                        );
                        setState(result.state);
                        setAccounts(result.balances);
                        setCommands([]);
                        setDraftsOpen(false);
                        setReview(null);
                        setOperation("");
                        setHistoricalApproved(false);
                        setHistoricalPrompt(false);
                        const saved = draftId;
                        setDraftId(crypto.randomUUID());
                        setNotice(
                          "Changes saved. The calendar and financial accounts were updated together.",
                        );
                        try {
                          if (admin) await saveCourseDraft(saved, [], true);
                        } catch {
                          setNotice(
                            "Changes saved. The saved draft could not be cleared; retrying it will not apply changes twice.",
                          );
                        }
                        await refresh();
                      })
                    }
                  >
                    {historicalApproved
                      ? "Apply reviewed historical changes"
                      : "Apply reviewed changes"}
                  </GlassButton>
                ) : (
                  <button
                    className={button}
                    disabled={busy || (review.issues.length > 0 && !acknowledged)}
                    onClick={() =>
                      perform(async () => {
                        const reviewedCommands = prepareDraftCommands(commands, historicalApproved);
                        const result = await applyCourses(
                          reviewedCommands,
                          review.token,
                          acknowledged,
                        );
                        setState(result.state);
                        setAccounts(result.balances);
                        setCommands([]);
                        setDraftsOpen(false);
                        setReview(null);
                        setOperation("");
                        setHistoricalApproved(false);
                        setHistoricalPrompt(false);
                        const saved = draftId;
                        setDraftId(crypto.randomUUID());
                        setNotice(
                          "Changes saved. The calendar and financial accounts were updated together.",
                        );
                        try {
                          if (admin) await saveCourseDraft(saved, [], true);
                        } catch {
                          setNotice(
                            "Changes saved. The saved draft could not be cleared; retrying it will not apply changes twice.",
                          );
                        }
                        await refresh();
                      })
                    }
                  >
                    {historicalApproved
                      ? "Apply reviewed historical changes"
                      : "Apply reviewed changes"}
                  </button>
                )}
              </div>
            )}
          </EditorSurface>
          {!admin && (
            <>
              {showMoney && unpricedIds.some((id) => !courseId || id === courseId) && (
                <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                  Tuition is still being configured for some lessons. The displayed balance covers
                  only lessons with an agreed or configured price.
                </div>
              )}
              {showMoney && (
                <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {visibleAccounts.map((a) => (
                    <div key={`${a.courseId}/${a.studentId}/${a.currency}`} className={cardBox}>
                      <div className="flex justify-between">
                        <h2 className="font-semibold">{name(a.studentId)}</h2>
                        <Wallet size={18} />
                      </div>
                      <p className="text-xs text-slate-500">
                        {state.courses.find((c) => c.id === a.courseId)?.name} · {a.currency}
                      </p>
                      <p className="mt-4 text-2xl font-bold">{price(a.outstanding, a.currency)}</p>
                      <p className="text-sm text-slate-500">
                        Outstanding forecast · due now {price(a.dueNow, a.currency)}
                      </p>
                      <p className="mt-2 text-sm">
                        Shared credit {price(a.sharedCredit ?? a.credit, a.currency)} · received
                        here {price(a.received, a.currency)}
                      </p>
                      <details className="mt-3 text-sm">
                        <summary className="cursor-pointer">Charge coverage</summary>
                        {a.coverage.map((x) => (
                          <p key={x.id} className="mt-2">
                            {state.obligations.find((o) => o.id === x.id)?.basis === "month"
                              ? "Subscription " +
                                state.obligations
                                  .find((o) => o.id === x.id)
                                  ?.billingPeriod?.from.slice(0, 7)
                              : state.obligations.find((o) => o.id === x.id)?.date}
                            : {price(x.paid, a.currency)} of {price(x.amount, a.currency)}
                          </p>
                        ))}
                      </details>
                    </div>
                  ))}
                  {visibleAccounts.length === 0 && (
                    <p className="text-sm text-slate-500">No charges or payments yet.</p>
                  )}
                </section>
              )}
              <section className={cardBox}>
                <div className="flex items-center gap-2">
                  <CalendarDays size={18} />
                  <h2 className="font-bold">Lessons</h2>
                  <span className="text-sm text-slate-400">{visibleSessions.length}</span>
                </div>
                <div className="mt-4 max-h-[36rem] overflow-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr>
                        <th className="p-2">Date and time</th>
                        <th className="p-2">Subject / teacher</th>
                        <th className="p-2">Delivery</th>
                        <th className="p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleSessions.map((l) => (
                        <tr key={l.id} className="border-t border-slate-100">
                          <td className="p-2">
                            {localTime(l.startsAt, displayZone).replace("T", " ")}
                            <span className="block text-xs text-slate-400">
                              {displayZone} · {l.minutes} min
                            </span>
                            {displayZone !== l.timezone && (
                              <span className="block text-xs text-slate-500">
                                Schedule: {localTime(l.startsAt, l.timezone).replace("T", " ")}{" "}
                                {l.timezone}
                              </span>
                            )}
                          </td>
                          <td className="p-2">
                            {
                              state.courses
                                .find((c) => c.id === l.courseId)
                                ?.subjects.find((x) => x.id === l.subjectId)?.name
                            }
                            <span className="block text-xs text-slate-500">
                              {l.teachers.map(name).join(", ") || "Teacher not set"}
                            </span>
                          </td>
                          <td className="p-2">
                            {l.status === "planned" && l.startsAt < new Date().toISOString()
                              ? "Awaiting confirmation"
                              : l.status}
                            {l.attendance?.[user?.id ?? ""] && (
                              <span className="block">{l.attendance[user!.id].status}</span>
                            )}
                          </td>
                          <td className="p-2">
                            {admin && (
                              <div className="flex gap-2">
                                {glass ? (
                                  <>
                                    <GlassButton
                                      type="button"
                                      size="sm"
                                      className="min-h-11"
                                      onClick={() => {
                                        setCourseId(l.courseId);
                                        choose(
                                          "session.edit",
                                          {
                                            ...l,
                                            time: localTime(l.startsAt, l.timezone).slice(11),
                                          },
                                          l.courseId,
                                        );
                                      }}
                                    >
                                      Edit
                                    </GlassButton>
                                    <GlassButton
                                      type="button"
                                      size="sm"
                                      className="min-h-11"
                                      onClick={() => {
                                        setCourseId(l.courseId);
                                        choose("session.outcome", { id: l.id }, l.courseId);
                                      }}
                                    >
                                      Outcome
                                    </GlassButton>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      className="font-semibold text-sky-700"
                                      onClick={() => {
                                        setCourseId(l.courseId);
                                        choose(
                                          "session.edit",
                                          {
                                            ...l,
                                            time: localTime(l.startsAt, l.timezone).slice(11),
                                          },
                                          l.courseId,
                                        );
                                      }}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      className="font-semibold text-sky-700"
                                      onClick={() => {
                                        setCourseId(l.courseId);
                                        choose("session.outcome", { id: l.id }, l.courseId);
                                      }}
                                    >
                                      Outcome
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!visibleSessions.length && (
                    <p className="py-6 text-slate-500">
                      {admin
                        ? "No lessons yet. Add a timetable to this cohort."
                        : "No lessons scheduled yet."}
                    </p>
                  )}
                </div>
              </section>
              {state.earnings.length > 0 && (user?.role === "teacher" || (admin && showMoney)) && (
                <section className={cardBox}>
                  <h2 className="font-bold">{admin ? "Teacher earnings" : "Your earnings"}</h2>
                  {state.earnings
                    .filter((e) => !courseId || e.courseId === courseId)
                    .map((e) => (
                      <p className="mt-2 text-sm" key={e.id}>
                        {name(e.teacherId)} ·{" "}
                        {state.sessions.find((l) => l.id === e.sessionId)?.date} ·{" "}
                        {price(e.amount + e.adjustment, e.currency)} ·{" "}
                        {e.committed ? "Earned" : "Projected"} · net paid{" "}
                        {price(e.paid - (e.recovered ?? 0), e.currency)} ·{" "}
                        {e.amount + e.adjustment - e.paid + (e.recovered ?? 0) < 0
                          ? "Recovery due"
                          : "Remaining"}{" "}
                        {price(
                          Math.abs(e.amount + e.adjustment - e.paid + (e.recovered ?? 0)),
                          e.currency,
                        )}
                      </p>
                    ))}
                </section>
              )}
              {admin && (
                <details className={cardBox}>
                  <summary className="cursor-pointer font-semibold">Change history</summary>
                  {state.audit
                    .slice()
                    .reverse()
                    .slice(0, 50)
                    .map((a) => (
                      <p className="mt-3 text-sm" key={a.id}>
                        {a.at} · {name(a.actor)} ·{" "}
                        {operations.find((o) => o.type === a.command.type)?.label ?? a.command.type}{" "}
                        · {a.command.reason}
                      </p>
                    ))}
                </details>
              )}
            </>
          )}
        </>
      )}
      {glass ? (
        <GlassDialog
          open={historicalPrompt}
          onOpenChange={setHistoricalPrompt}
          role="alertdialog"
          title="This draft changes past records"
          description="This draft includes past dates or a lesson that has already started. Continuing may recalculate past lessons, attendance, charges, and teacher earnings (closed periods remain locked)."
          actions={
            <>
              <GlassButton
                type="button"
                className="min-h-11"
                onClick={() => setHistoricalPrompt(false)}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="button"
                variant="filled"
                className="min-h-11"
                loading={busy}
                disabled={busy}
                onClick={() => perform(() => reviewDraft(true))}
              >
                Review past changes
              </GlassButton>
            </>
          }
        />
      ) : (
        <AlertDialog open={historicalPrompt} onOpenChange={setHistoricalPrompt}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>This draft changes past records</AlertDialogTitle>
              <AlertDialogDescription>
                This draft includes past dates or a lesson that has already started. Continuing may
                recalculate past lessons, attendance, charges, and teacher earnings (closed periods
                remain locked).
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-amber-700 text-white hover:bg-amber-800"
                disabled={busy}
                onClick={() => perform(() => reviewDraft(true))}
              >
                Review past changes
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
