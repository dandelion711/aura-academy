import { isInactiveCohort } from "@/lib/cohort-status";
import { currencyDigits, formatCurrencyAmount } from "@/lib/course-platform/currencies";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  History,
  Plus,
  Settings2,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import {
  addDays,
  tuitionUnitPrice,
  tuitionDiscount,
  localTime,
  type AccountSummary,
  type State,
} from "@/lib/course-platform/domain";
import {
  cohortDirectory,
  enrollmentStatus,
  periodStatus,
} from "@/lib/course-platform/admin-directory";
import { courseLanguageName } from "@/lib/course-platform/languages";
import { operations } from "@/lib/course-platform/forms";
import { cn } from "@/lib/utils";
import { DataTable } from "./DataTable";
import { action, primaryAction } from "./styles";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { StudentLoginLinkDialog } from "../StudentLoginLinkDialog";
import { TimetablePattern, TimetablePeriod } from "../TimetableSummary";
import { formatDisplayDate } from "@/lib/date-time";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { ShowInactiveToggle } from "../ShowInactiveToggle";
import { isInactiveStudent } from "@/lib/student-status";
import { LearningFeaturesSummary } from "../LearningFeaturesSummary";
import { GlassButton, GlassSegmentedControl } from "@/components/ui/portal-glass";
import { PortalActionMenu } from "@/components/ui/portal-action-menu";
import { useStudentGlass } from "../StudentPortalShared";

const money = (amount: number, currency: string) =>
  formatCurrencyAmount(amount / 10 ** currencyDigits(currency), currency, "en");
const filterOptions = (values: string[]) =>
  [...new Set(values)].sort().map((value) => ({ value, label: value }));
const muted = "mt-1 block text-xs font-normal leading-5 text-slate-600";
const link =
  "min-h-11 whitespace-nowrap rounded px-2 text-left text-sm font-semibold text-sky-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600";
function Badge({ value }: { value: string }) {
  const tone = ["active", "delivered", "settled", "Active", "Current"].includes(value)
    ? "bg-emerald-50 text-emerald-800 ring-emerald-600/20"
    : ["draft", "Paused", "Awaiting confirmation", "Upcoming", "pending"].includes(value)
      ? "bg-amber-50 text-amber-900 ring-amber-600/20"
      : "bg-slate-100 text-slate-700 ring-slate-400/20";
  const label = value ? `${value[0].toUpperCase()}${value.slice(1).replaceAll("_", " ")}` : value;
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${tone}`}
    >
      {label}
    </span>
  );
}
export function AdminCohortWorkspace({
  state,
  accounts,
  people,
  courseId,
  view,
  displayZone,
  timezoneControl,
  onSelect,
  onAction,
  onDrafts,
  onErase,
  draftCount,
  savedDraftCount,
  unpricedIds,
  busy,
}: {
  state: State;
  accounts: AccountSummary[];
  people: { id: string; name: string; email?: string; role?: string; status?: string }[];
  courseId: string;
  view: string;
  displayZone: string;
  timezoneControl: ReactNode;
  onSelect: (id: string) => void;
  onAction: (type: string, values?: Record<string, unknown>, courseId?: string) => void;
  onDrafts: () => void;
  onErase: (id: string) => void;
  draftCount: number;
  savedDraftCount: number;
  unpricedIds: string[];
  busy: boolean;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const panelCard = glass
    ? "portal-card rounded-[22px] p-5"
    : "rounded-2xl border border-slate-200 bg-white p-5";
  const date = (value: string) => formatDisplayDate(value, intlLocale);
  const dateRange = (from: string, until: string | null) =>
    `${date(from)} → ${until ? date(addDays(until, -1)) : "Ongoing"}`;
  const dateTime = (value: string, timezone: string) => {
    const local = localTime(value, timezone);
    return `${date(local.slice(0, 10))} · ${local.slice(11)}`;
  };
  const workspaceRef = useRef<HTMLDivElement>(null);
  const revealWorkspace = () =>
    requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ block: "start" });
      workspaceRef.current?.focus({ preventScroll: true });
    });
  const [browsing, setBrowsing] = useState(!["payments", "billing"].includes(view));
  const [tab, setTab] = useState(["payments", "billing"].includes(view) ? "billing" : "overview");
  const [billingTab, setBillingTab] = useState("balances");
  const [showInactive, setShowInactive] = useState(false);
  const [showInactiveStudents, setShowInactiveStudents] = useState(false);
  const now = new Date().toISOString();
  // A revision/reload refreshes time-dependent counts. Search never rebuilds these indexes.
  const directory = useMemo(() => cohortDirectory(state, new Date().toISOString()), [state]);
  const personMap = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
  const courseMap = useMemo(() => new Map(state.courses.map((c) => [c.id, c])), [state.courses]);
  const previousCourseId = useRef(courseId);
  useEffect(() => {
    if (previousCourseId.current && !courseMap.has(previousCourseId.current)) {
      setBrowsing(true);
      setTab("overview");
      revealWorkspace();
    }
    previousCourseId.current = courseId;
  }, [courseId, courseMap]);
  const sessionMap = useMemo(() => new Map(state.sessions.map((s) => [s.id, s])), [state.sessions]);
  const name = (id: string) => personMap.get(id)?.name ?? id;
  const email = (id: string) => personMap.get(id)?.email ?? "";
  const courseName = (id: string) => courseMap.get(id)?.name ?? id;
  const subject = (course: string, id: string) =>
    courseMap.get(course)?.subjects.find((s) => s.id === id)?.name ?? "No subject";
  const selected = directory.find((c) => c.id === courseId);
  usePortalDetail(browsing ? undefined : (selected?.name ?? "All cohorts"), () => {
    setBrowsing(true);
    revealWorkspace();
  });
  const scoped = <T extends { courseId: string }>(rows: T[]) =>
    courseId ? rows.filter((r) => r.courseId === courseId) : rows;
  const today = selected?.today ?? localTime(now, displayZone).slice(0, 10);
  const directoryMap = useMemo(() => new Map(directory.map((c) => [c.id, c])), [directory]);
  const enrollmentDay = (id: string) => directoryMap.get(id)?.today ?? today;
  const accountsByStudent = useMemo(() => {
    const result = new Map<string, AccountSummary[]>();
    for (const account of accounts) {
      const key = `${account.courseId}/${account.studentId}`;
      const current = result.get(key);
      if (current) current.push(account);
      else result.set(key, [account]);
    }
    return result;
  }, [accounts]);
  const courseFilter = <T extends { courseId: string }>() =>
    courseId
      ? []
      : [
          {
            id: "cohort",
            label: "Cohorts",
            options: state.courses
              .filter((c) => showInactive || !isInactiveCohort(c.status))
              .map((c) => ({ value: c.id, label: c.name })),
            matches: (r: T, v: string) => r.courseId === v,
          },
        ];
  const openCourse = (id: string) => {
    onSelect(id);
    setBrowsing(false);
    setTab("overview");
    revealWorkspace();
  };
  const edit = (type: string, values: Record<string, unknown> = {}, id = courseId) =>
    onAction(type, values, id);
  const toolbar = (label: string, type: string) =>
    courseId ? (
      glass ? (
        <GlassButton
          type="button"
          variant="filled"
          size="sm"
          disabled={busy}
          icon={<Plus size={15} />}
          onClick={() => edit(type)}
        >
          {label}
        </GlassButton>
      ) : (
        <button type="button" disabled={busy} className={primaryAction} onClick={() => edit(type)}>
          <Plus size={15} />
          {label}
        </button>
      )
    ) : undefined;
  const sessions = scoped(state.sessions);
  const enrollments = scoped(state.enrollments);
  const cohortAccounts = scoped(accounts);
  const visibleStudent = (id: string) =>
    showInactiveStudents || !isInactiveStudent(personMap.get(id)?.status);
  const visibleCohort = (id: string) =>
    !!courseId || showInactive || !isInactiveCohort(courseMap.get(id)?.status ?? "active");
  const visibleEnrollments = enrollments.filter(
    (e) => visibleStudent(e.studentId) && visibleCohort(e.courseId),
  );
  const visibleAccounts = cohortAccounts.filter(
    (a) => visibleStudent(a.studentId) && visibleCohort(a.courseId),
  );
  const studentToolbar = (label?: string, type?: string) => (
    <div className="flex flex-wrap items-center gap-2">
      <ShowInactiveToggle
        records="students"
        checked={showInactiveStudents}
        onChange={setShowInactiveStudents}
      />
      {!courseId && (
        <ShowInactiveToggle records="cohorts" checked={showInactive} onChange={setShowInactive} />
      )}
      {label && type && toolbar(label, type)}
    </div>
  );
  const plans = scoped(state.plans);
  const tabs = [
    { id: "overview", label: "Overview", icon: BookOpen },
    {
      id: "students",
      label: "Students",
      icon: Users,
      count: new Set(visibleEnrollments.map((e) => e.studentId)).size,
    },
    { id: "timetables", label: "Timetables", icon: CalendarDays, count: plans.length },
    { id: "lessons", label: "Lessons", icon: ClipboardList, count: sessions.length },
    { id: "billing", label: "Billing", icon: Wallet },
    { id: "history", label: "History", icon: History },
  ];
  const lessonStatus = (row: State["sessions"][number]) =>
    row.status === "planned" && row.startsAt < now ? "Awaiting confirmation" : row.status;
  return (
    <div ref={workspaceRef} tabIndex={-1} className="min-w-0 scroll-mt-20 space-y-4 outline-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {browsing ? (
          <div />
        ) : glass ? (
          <GlassButton
            type="button"
            icon={<ArrowLeft size={16} />}
            onClick={() => {
              setBrowsing(true);
              revealWorkspace();
            }}
          >
            All cohorts
          </GlassButton>
        ) : (
          <button
            type="button"
            className={action}
            onClick={() => {
              setBrowsing(true);
              revealWorkspace();
            }}
          >
            <ArrowLeft size={16} />
            All cohorts
          </button>
        )}
        <div className="flex flex-wrap gap-2">
          {glass ? (
            <GlassButton type="button" icon={<ClipboardList size={16} />} onClick={onDrafts}>
              Drafts
              {draftCount > 0
                ? ` · ${draftCount} pending`
                : savedDraftCount > 0
                  ? ` · ${savedDraftCount} saved`
                  : ""}
            </GlassButton>
          ) : (
            <button type="button" className={action} onClick={onDrafts}>
              <ClipboardList size={16} />
              Drafts
              {draftCount > 0
                ? ` · ${draftCount} pending`
                : savedDraftCount > 0
                  ? ` · ${savedDraftCount} saved`
                  : ""}
            </button>
          )}
          {browsing &&
            (glass ? (
              <GlassButton
                type="button"
                variant="filled"
                icon={<Plus size={16} />}
                disabled={busy}
                onClick={() => edit("course.create")}
              >
                New cohort
              </GlassButton>
            ) : (
              <button
                type="button"
                className={primaryAction}
                disabled={busy}
                onClick={() => edit("course.create")}
              >
                <Plus size={16} />
                New cohort
              </button>
            ))}
        </div>
      </div>
      <div hidden={!browsing}>
        <DataTable
          title="Cohort directory"
          rows={directory.filter((cohort) => showInactive || !isInactiveCohort(cohort.status))}
          rowKey={(r) => r.id}
          searchLabel="Search cohorts and people"
          initialSort="name"
          onRowOpen={(r) => openCourse(r.id)}
          rowLabel={(r) => `Open ${r.name}`}
          search={(r) => [
            r.id,
            r.name,
            r.level,
            r.languageCode && courseLanguageName(r.languageCode),
            ...r.subjects.map((s) => s.name),
            ...r.teacherIds.map(name),
            ...r.enrollments.flatMap((e) => [e.studentId, name(e.studentId), email(e.studentId)]),
          ]}
          filters={[
            {
              id: "status",
              label: "Statuses",
              options: filterOptions(["active", "draft", "finished", "archived"]),
              matches: (r, v) => r.status === v,
            },
            {
              id: "language",
              label: "Languages",
              options: filterOptions(
                directory.map((c) =>
                  c.languageCode ? courseLanguageName(c.languageCode) : "Not set",
                ),
              ),
              matches: (r, v) =>
                (r.languageCode ? courseLanguageName(r.languageCode) : "Not set") === v,
            },
            {
              id: "attention",
              label: "Attention",
              allLabel: "All",
              options: filterOptions(["No students", "No timetable", "Awaiting confirmation"]),
              matches: (r, v) =>
                v === "No students"
                  ? r.totalStudents === 0
                  : v === "No timetable"
                    ? !r.plans.length
                    : r.awaiting > 0,
            },
          ]}
          columns={[
            {
              id: "name",
              label: "Cohort",
              value: (r) => r.name,
              className: "min-w-56",
              render: (r) => (
                <>
                  <span className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: r.color ?? "#173c5a" }}
                    />
                    {r.name}
                    <ArrowRight size={14} className="shrink-0 text-slate-400" />
                  </span>
                  <span className={muted}>
                    {[
                      r.languageCode ? courseLanguageName(r.languageCode) : "Language not set",
                      r.level,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </>
              ),
            },
            {
              id: "status",
              label: "Status",
              value: (r) => r.status,
              render: (r) => <Badge value={r.status} />,
            },
            {
              id: "students",
              label: "Students now",
              value: (r) => r.studentCount,
              render: (r) => (
                <>
                  <span className="font-semibold tabular-nums">{r.studentCount}</span>
                  <span className={muted}>{r.totalStudents} across all dates</span>
                </>
              ),
            },
            {
              id: "teaching",
              label: "Subjects & teachers",
              value: (r) => r.subjects.length,
              className: "min-w-48 max-w-72",
              render: (r) => (
                <>
                  <span>{r.subjects.map((s) => s.name).join(", ") || "No subjects"}</span>
                  <span className={muted}>
                    {r.teacherIds.map(name).join(", ") || "No teachers assigned"}
                  </span>
                </>
              ),
            },
            {
              id: "start",
              label: "Teaching dates",
              value: (r) => r.start,
              className: "whitespace-nowrap",
              render: (r) => (
                <>
                  {date(r.start)}
                  <span className={muted}>to {r.end ? date(r.end) : "Open-ended"}</span>
                </>
              ),
            },
            {
              id: "next",
              label: "Next lesson",
              value: (r) => r.nextLesson ?? "9999",
              className: "min-w-44",
              render: (r) => (
                <>
                  {r.nextLesson ? dateTime(r.nextLesson, r.timezone) : "No upcoming lesson"}
                  <span className={muted}>{r.timezone}</span>
                  {r.awaiting > 0 && (
                    <span className="mt-1 block text-xs font-medium text-amber-900">
                      {r.awaiting} awaiting confirmation
                    </span>
                  )}
                </>
              ),
            },
          ]}
          empty="No cohorts match this view."
          toolbar={
            <div className="flex flex-wrap items-center gap-2">
              <ShowInactiveToggle
                records="cohorts"
                checked={showInactive}
                onChange={setShowInactive}
              />
              {glass ? (
                <GlassButton
                  type="button"
                  onClick={() => {
                    onSelect("");
                    setBrowsing(false);
                    setTab("students");
                  }}
                >
                  View all students <ArrowRight size={15} />
                </GlassButton>
              ) : (
                <button
                  type="button"
                  className={action}
                  onClick={() => {
                    onSelect("");
                    setBrowsing(false);
                    setTab("students");
                  }}
                >
                  View all students <ArrowRight size={15} />
                </button>
              )}
            </div>
          }
        />
      </div>
      {!browsing && (
        <>
          <section className={panelCard}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-sky-800">
                    {selected
                      ? [
                          selected.languageCode && courseLanguageName(selected.languageCode),
                          selected.level,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Cohort workspace"
                      : "Across the school"}
                  </p>
                  {selected && <Badge value={selected.status} />}
                </div>
                <h2 className="sr-only">Cohort details</h2>
                <p className="mt-2 text-sm text-slate-600">
                  {selected
                    ? `Timezone: ${selected.timezone}`
                    : `${state.courses.length} ${state.courses.length === 1 ? "cohort" : "cohorts"}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {selected &&
                  (glass ? (
                    <GlassButton
                      type="button"
                      icon={<Settings2 size={15} />}
                      disabled={busy}
                      onClick={() => edit("course.edit")}
                    >
                      Edit details
                    </GlassButton>
                  ) : (
                    <button
                      type="button"
                      className={action}
                      disabled={busy}
                      onClick={() => edit("course.edit")}
                    >
                      <Settings2 size={15} />
                      Edit details
                    </button>
                  ))}
                {glass ? (
                  <GlassButton type="button" disabled={busy} onClick={() => edit("actions")}>
                    All actions
                  </GlassButton>
                ) : (
                  <button
                    type="button"
                    className={action}
                    disabled={busy}
                    onClick={() => edit("actions")}
                  >
                    All actions
                  </button>
                )}
                {selected &&
                  (glass ? (
                    <PortalActionMenu
                      aria-label={tr("More cohort actions")}
                      items={[
                        {
                          label: tr("Delete cohort"),
                          icon: <Trash2 size={15} />,
                          destructive: true,
                          disabled: busy,
                          onSelect: () => onErase(selected.id),
                        },
                      ]}
                    />
                  ) : (
                    <button
                      type="button"
                      className={cn(action, "text-red-700 hover:bg-red-50")}
                      disabled={busy}
                      onClick={() => onErase(selected.id)}
                    >
                      <Trash2 size={15} />
                      Delete cohort
                    </button>
                  ))}
              </div>
            </div>
            {selected && !selected.end && (
              <p className="mt-3 text-xs leading-5 text-amber-900">
                Open-ended cohort. Future lessons and balances cover the current forecast only.
              </p>
            )}
          </section>
          <nav
            aria-label="Cohort sections"
            className={
              glass
                ? "aura-glass-tab-strip sticky top-20 z-10 flex gap-1 overflow-x-auto"
                : "sticky top-20 z-10 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
            }
          >
            {tabs.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-current={tab === item.id ? "page" : undefined}
                data-active={tab === item.id ? "true" : undefined}
                onClick={() => setTab(item.id)}
                className={
                  glass
                    ? "aura-glass-tab-pill flex min-h-11 shrink-0 items-center gap-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lg-ring)]"
                    : `flex min-h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${tab === item.id ? "bg-[#173c5a] text-white" : "text-slate-600 hover:bg-slate-100"}`
                }
              >
                <item.icon size={16} />
                {item.label}
                {item.count !== undefined && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs tabular-nums ${
                      glass
                        ? tab === item.id
                          ? "bg-white/20 text-inherit"
                          : "bg-[var(--lg-within)]"
                        : tab === item.id
                          ? "bg-white/15"
                          : "bg-slate-100"
                    }`}
                  >
                    {item.count.toLocaleString()}
                  </span>
                )}
              </button>
            ))}
          </nav>
          {tab === "overview" && (
            <div className="space-y-4">
              {selected && (
                <LearningFeaturesSummary value={courseMap.get(selected.id)?.learningFeatures} />
              )}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  {
                    title: "Students now",
                    value: new Set(
                      visibleEnrollments
                        .filter((e) =>
                          ["Active", "Paused"].includes(
                            enrollmentStatus(e, enrollmentDay(e.courseId)),
                          ),
                        )
                        .map((e) => e.studentId),
                    ).size,
                    note: "Includes paused enrollments",
                    tab: "students",
                  },
                  {
                    title: "Upcoming lessons",
                    value: sessions.filter((s) => s.status === "planned" && s.startsAt >= now)
                      .length,
                    note: "Within the current forecast",
                    tab: "lessons",
                  },
                  {
                    title: "Awaiting confirmation",
                    value: sessions.filter((s) => lessonStatus(s) === "Awaiting confirmation")
                      .length,
                    note: "Past lessons with no outcome",
                    tab: "lessons",
                  },
                  {
                    title: "Accounts with amount due",
                    value: visibleAccounts.filter((a) => a.dueNow > 0).length,
                    note: "By student and currency",
                    tab: "billing",
                  },
                ].map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => setTab(item.tab)}
                    className={
                      glass
                        ? "portal-card portal-card-hover rounded-[22px] p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                        : "surface-hover rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                    }
                  >
                    <span className="text-xs font-medium text-slate-600">{item.title}</span>
                    <strong className="mt-2 block text-2xl font-semibold tabular-nums text-slate-900">
                      {item.value.toLocaleString()}
                    </strong>
                    <span className={muted}>{item.note}</span>
                  </button>
                ))}
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <section className={panelCard}>
                  <h3 className="font-semibold">Teaching plan</h3>
                  <dl className="mt-4 space-y-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-600">Subjects</dt>
                      <dd className="mt-1">
                        {selected
                          ? selected.subjects.map((s) => s.name).join(" · ") || "No subjects yet"
                          : "Open a cohort to see its subjects"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">
                        Teachers on current & upcoming timetables
                      </dt>
                      <dd className="mt-1">
                        {selected?.teacherIds.map(name).join(", ") || "No teachers assigned"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Cohort managers</dt>
                      <dd className="mt-1">
                        {courseMap.get(courseId)?.managerIds?.map(name).join(", ") ||
                          "No managers assigned"}
                      </dd>
                      <p className={muted}>
                        Management access is separate from teaching. The cohort creator keeps
                        access.
                      </p>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-600">Completion rule</dt>
                      <dd className="mt-1">
                        {selected
                          ? selected.endRule === "date"
                            ? "Teaching dates"
                            : `${selected.target} ${selected.endRule}`
                          : "Varies by cohort"}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {glass ? (
                      <>
                        <GlassButton
                          type="button"
                          variant="glass"
                          className="min-h-11"
                          onClick={() => setTab("timetables")}
                        >
                          View timetables <ArrowRight size={14} />
                        </GlassButton>
                        {selected && (
                          <GlassButton
                            type="button"
                            variant="glass"
                            className="min-h-11"
                            onClick={() => edit("course.subject")}
                          >
                            Manage subjects
                          </GlassButton>
                        )}
                        {selected && (
                          <GlassButton
                            type="button"
                            variant="glass"
                            className="min-h-11"
                            onClick={() => edit("course.managers")}
                          >
                            Manage cohort managers
                          </GlassButton>
                        )}
                      </>
                    ) : (
                      <>
                        <button className={action} onClick={() => setTab("timetables")}>
                          View timetables <ArrowRight size={14} />
                        </button>
                        {selected && (
                          <button className={action} onClick={() => edit("course.subject")}>
                            Manage subjects
                          </button>
                        )}
                        {selected && (
                          <button className={action} onClick={() => edit("course.managers")}>
                            Manage cohort managers
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </section>
                <section className={panelCard}>
                  <h3 className="font-semibold">Common changes</h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Changes go into a draft so you can review their effect before applying.
                  </p>
                  {selected?.status === "finished" && (
                    <p className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
                      {tr(
                        "Teaching has finished. History and final payments remain available. Reopen the cohort to resume teaching.",
                      )}
                    </p>
                  )}
                  {selected &&
                    ["active", "finished"].includes(selected.status) &&
                    (glass ? (
                      <GlassButton
                        type="button"
                        variant="glass"
                        className="mt-4 min-h-11"
                        disabled={busy}
                        onClick={() =>
                          onAction(
                            "course.status",
                            {
                              status: selected.status === "finished" ? "active" : "finished",
                            },
                            selected.id,
                          )
                        }
                      >
                        {tr(selected.status === "finished" ? "Reopen cohort" : "Mark as finished")}
                      </GlassButton>
                    ) : (
                      <button
                        className={`${action} mt-4`}
                        disabled={busy}
                        onClick={() =>
                          onAction(
                            "course.status",
                            {
                              status: selected.status === "finished" ? "active" : "finished",
                            },
                            selected.id,
                          )
                        }
                      >
                        {tr(selected.status === "finished" ? "Reopen cohort" : "Mark as finished")}
                      </button>
                    ))}
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {[
                      ["Enroll a student", "enrollment.set"],
                      ["Add timetable", "plan.set"],
                      ["Set tuition", "tuition.set"],
                      ["Record payment", "receipt.record"],
                      ["Teacher rates", "rate.set"],
                      ["Change cohort status", "course.status"],
                    ].map(([label, type]) =>
                      glass ? (
                        <GlassButton
                          key={type}
                          type="button"
                          variant="glass"
                          className="min-h-11 justify-between"
                          disabled={!courseId || busy}
                          onClick={() => edit(type)}
                        >
                          {label}
                          <ArrowRight size={14} />
                        </GlassButton>
                      ) : (
                        <button
                          key={type}
                          className={`${action} justify-between`}
                          disabled={!courseId || busy}
                          onClick={() => edit(type)}
                        >
                          {label}
                          <ArrowRight size={14} />
                        </button>
                      ),
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}
          {tab === "students" && (
            <DataTable
              key={`students/${courseId}`}
              title="Student roster"
              mobileCards
              description={`End dates are inclusive. ${tr("Current balance includes prepaid tuition across all cohorts in the same currency. Amounts cover priced tuition only.")}`}
              rows={visibleEnrollments}
              rowKey={(r) => r.id}
              searchLabel="Search student name, email, or ID"
              search={(r) => [
                name(r.studentId),
                email(r.studentId),
                r.studentId,
                courseName(r.courseId),
              ]}
              initialSort="student"
              filters={[
                ...courseFilter<State["enrollments"][number]>(),
                {
                  id: "status",
                  label: "Participation",
                  options: filterOptions(["Active", "Paused", "Upcoming", "Ended"]),
                  matches: (r, v) => enrollmentStatus(r, enrollmentDay(r.courseId)) === v,
                },
              ]}
              toolbar={studentToolbar("Enroll student", "enrollment.set")}
              columns={[
                {
                  id: "student",
                  label: "Student",
                  value: (r) => name(r.studentId),
                  className: "min-w-56",
                  render: (r) => (
                    <>
                      <span className="font-semibold">{name(r.studentId)}</span>
                      <span className={muted}>{email(r.studentId) || r.studentId}</span>
                      {!courseId && <span className={muted}>{courseName(r.courseId)}</span>}
                    </>
                  ),
                },
                {
                  id: "status",
                  label: "Participation",
                  value: (r) => enrollmentStatus(r, enrollmentDay(r.courseId)),
                  render: (r) => <Badge value={enrollmentStatus(r, enrollmentDay(r.courseId))} />,
                },
                {
                  id: "from",
                  label: "Enrollment dates",
                  value: (r) => r.from,
                  className: "min-w-48",
                  render: (r) => (
                    <>
                      {dateRange(r.from, r.until)}
                      {r.pauses.length > 0 && (
                        <details className="mt-2 text-xs">
                          <summary className="cursor-pointer text-sky-800">
                            {r.pauses.length}{" "}
                            {r.pauses.length === 1 ? "pause period" : "pause periods"}
                          </summary>
                          {r.pauses.map((p, i) => (
                            <p key={i} className="mt-1">
                              {dateRange(p.from, p.until)}
                            </p>
                          ))}
                        </details>
                      )}
                    </>
                  ),
                },
                {
                  id: "current-balance",
                  label: tr("Current balance"),
                  render: (r) => {
                    const balances = accountsByStudent.get(`${r.courseId}/${r.studentId}`) ?? [];
                    return balances.length ? (
                      balances.map((a) => (
                        <div key={a.currency} className="font-semibold tabular-nums">
                          {money(a.sharedAccountFunds ?? a.accountFunds, a.currency)}
                        </div>
                      ))
                    ) : (
                      <span className="text-slate-600">{tr("No billing yet")}</span>
                    );
                  },
                },
                {
                  id: "balance",
                  label: "Due now / credit",
                  render: (r) => {
                    const balances = accountsByStudent.get(`${r.courseId}/${r.studentId}`) ?? [];
                    return balances.length ? (
                      balances.map((a) => (
                        <div key={a.currency} className="whitespace-nowrap">
                          {money(a.dueNow, a.currency)} due
                          <span className={muted}>
                            {money(a.sharedCredit ?? a.credit, a.currency)} shared credit
                          </span>
                        </div>
                      ))
                    ) : (
                      <span className="text-slate-600">No billing yet</span>
                    );
                  },
                },
                {
                  id: "actions",
                  label: "Actions",
                  className: "min-w-48",
                  render: (r) => (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <StudentLoginLinkDialog
                        student={{
                          id: r.studentId,
                          name: name(r.studentId),
                          status: personMap.get(r.studentId)?.status ?? "active",
                        }}
                      />
                      <button
                        className={link}
                        disabled={busy}
                        onClick={() =>
                          edit(
                            "enrollment.set",
                            { ...r, until: r.until ? addDays(r.until, -1) : "" },
                            r.courseId,
                          )
                        }
                      >
                        Edit enrollment
                      </button>
                      <button
                        className={link}
                        disabled={busy}
                        onClick={() =>
                          edit("receipt.record", { studentId: r.studentId }, r.courseId)
                        }
                      >
                        Payment
                      </button>
                    </div>
                  ),
                },
              ]}
              empty="No students match this search"
            />
          )}
          {tab === "timetables" && (
            <DataTable
              key={`plans/${courseId}`}
              title="Timetable versions"
              mobileCards
              description="Includes past versions and temporary overrides. Times use each cohort’s timezone."
              rows={plans}
              rowKey={(r) => r.id}
              searchLabel="Search subject, teacher, or cohort"
              search={(r) => [
                subject(r.courseId, r.subjectId),
                ...r.teachers.map(name),
                courseName(r.courseId),
                r.time,
                r.timezone,
              ]}
              initialSort="from"
              initialDirection="desc"
              filters={[
                ...courseFilter<State["plans"][number]>(),
                {
                  id: "status",
                  label: "Periods",
                  options: filterOptions(["Active", "Upcoming", "Ended"]),
                  matches: (r, v) => periodStatus(r, enrollmentDay(r.courseId)) === v,
                },
              ]}
              toolbar={toolbar("Add timetable", "plan.set")}
              columns={[
                {
                  id: "subject",
                  label: "Subject / teachers",
                  value: (r) => subject(r.courseId, r.subjectId),
                  className: "min-w-48",
                  render: (r) => (
                    <>
                      <strong className="font-semibold">{subject(r.courseId, r.subjectId)}</strong>
                      <span className={muted}>
                        {r.teachers.map(name).join(", ") || "Unassigned"}
                      </span>
                      {!courseId && <span className={muted}>{courseName(r.courseId)}</span>}
                    </>
                  ),
                },
                {
                  id: "schedule",
                  label: "Schedule",
                  value: (r) => r.time,
                  className: "min-w-48",
                  render: (r) => (
                    <>
                      <TimetablePattern
                        days={r.days}
                        time={r.time}
                        minutes={r.minutes}
                        every={r.every}
                      />
                      {!selected && <span className={muted}>{r.timezone}</span>}
                    </>
                  ),
                },
                {
                  id: "from",
                  label: "Effective dates",
                  value: (r) => r.from,
                  className: "min-w-44",
                  render: (r) => <TimetablePeriod from={r.from} until={r.until} />,
                },
                {
                  id: "status",
                  label: "Status",
                  value: (r) => periodStatus(r, enrollmentDay(r.courseId)),
                  render: (r) => (
                    <div className="flex flex-wrap gap-1">
                      <Badge value={periodStatus(r, enrollmentDay(r.courseId))} />
                      {r.paused && <Badge value="Paused" />}
                      {r.temporary && <Badge value="Temporary" />}
                    </div>
                  ),
                },
                {
                  id: "resource",
                  label: "Location",
                  render: (r) =>
                    state.resources.find((x) => x.id === r.resourceId)?.name ?? "Not set",
                },
                {
                  id: "actions",
                  label: "Actions",
                  render: (r) => (
                    <button
                      className={link}
                      disabled={busy}
                      onClick={() =>
                        edit(
                          "plan.set",
                          {
                            ...r,
                            from: [r.from, enrollmentDay(r.courseId)].sort().at(-1),
                            until: r.until ? addDays(r.until, -1) : "",
                          },
                          r.courseId,
                        )
                      }
                    >
                      Edit timetable
                    </button>
                  ),
                },
              ]}
            />
          )}
          {tab === "lessons" && (
            <div className="space-y-4">
              {timezoneControl}
              <DataTable
                key={`lessons/${courseId}`}
                title="Lessons"
                description={`Times shown in ${displayZone}.`}
                rows={sessions}
                rowKey={(r) => r.id}
                searchLabel="Search subject, teacher, date, or cohort"
                search={(r) => [
                  subject(r.courseId, r.subjectId),
                  ...r.teachers.map(name),
                  courseName(r.courseId),
                  localTime(r.startsAt, displayZone),
                ]}
                initialSort="date"
                filters={[
                  ...courseFilter<State["sessions"][number]>(),
                  {
                    id: "period",
                    label: "Dates",
                    options: filterOptions(["Upcoming", "Past"]),
                    matches: (r, v) => (v === "Upcoming" ? r.startsAt >= now : r.startsAt < now),
                  },
                  {
                    id: "status",
                    label: "Delivery",
                    options: filterOptions([
                      "planned",
                      "delivered",
                      "cancelled",
                      "Awaiting confirmation",
                    ]),
                    matches: (r, v) => lessonStatus(r) === v,
                  },
                ]}
                toolbar={toolbar("Add lesson", "session.add")}
                columns={[
                  {
                    id: "date",
                    label: "Date & time",
                    value: (r) => r.startsAt,
                    className: "min-w-48",
                    render: (r) => (
                      <>
                        <span className="font-semibold tabular-nums">
                          {dateTime(r.startsAt, displayZone)}
                        </span>
                        <span className={muted}>
                          {r.minutes} min
                          {r.actualMinutes != null ? ` · ${r.actualMinutes} delivered` : ""}
                          {r.exception ? " · Exception" : ""}
                        </span>
                        {r.timezone !== displayZone && (
                          <span className={muted}>
                            Cohort: {dateTime(r.startsAt, r.timezone)} {r.timezone}
                          </span>
                        )}
                      </>
                    ),
                  },
                  {
                    id: "subject",
                    label: "Subject / teacher",
                    value: (r) => subject(r.courseId, r.subjectId),
                    className: "min-w-48",
                    render: (r) => (
                      <>
                        {subject(r.courseId, r.subjectId)}
                        <span className={muted}>
                          {r.teachers.map(name).join(", ") || "Unassigned"}
                        </span>
                        {!courseId && <span className={muted}>{courseName(r.courseId)}</span>}
                      </>
                    ),
                  },
                  {
                    id: "delivery",
                    label: "Delivery",
                    value: lessonStatus,
                    render: (r) => <Badge value={lessonStatus(r)} />,
                  },
                  {
                    id: "attendance",
                    label: "Attendance",
                    value: (r) => Object.keys(r.attendance ?? {}).length,
                    render: (r) => (
                      <>
                        {Object.keys(r.attendance ?? {}).length} recorded
                        <span className={muted}>
                          {
                            Object.values(r.attendance ?? {}).filter((a) =>
                              ["present", "late"].includes(a.status),
                            ).length
                          }{" "}
                          present / late
                        </span>
                      </>
                    ),
                  },
                  {
                    id: "actions",
                    label: "Actions",
                    className: "min-w-36",
                    render: (r) => (
                      <div className="flex gap-1">
                        <button
                          className={link}
                          disabled={busy}
                          onClick={() => edit("session.edit", r, r.courseId)}
                        >
                          Edit
                        </button>
                        <button
                          className={link}
                          disabled={busy}
                          onClick={() =>
                            edit(
                              "session.outcome",
                              {
                                id: r.id,
                                status: r.status,
                                studentCharge: r.studentCharge,
                                teacherPay: r.teacherPay,
                                actualMinutes: r.actualMinutes ?? "",
                              },
                              r.courseId,
                            )
                          }
                        >
                          Outcome
                        </button>
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          )}
          {tab === "billing" && (
            <div className="space-y-4">
              {unpricedIds.some((id) => !courseId || id === courseId) && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Tuition is still being configured for some lessons. Balances cover only lessons
                  with an agreed or configured price.
                </p>
              )}
              {glass ? (
                <GlassSegmentedControl
                  value={billingTab}
                  onValueChange={setBillingTab}
                  aria-label="Billing views"
                  items={[
                    { value: "balances", label: "Student balances" },
                    { value: "tuition", label: "Tuition & discounts" },
                    { value: "payments", label: "Payments" },
                    { value: "rates", label: "Teacher rates" },
                    { value: "earnings", label: "Teacher earnings" },
                  ]}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-2" aria-label="Billing views">
                  {[
                    ["balances", "Student balances"],
                    ["tuition", "Tuition & discounts"],
                    ["payments", "Payments"],
                    ["rates", "Teacher rates"],
                    ["earnings", "Teacher earnings"],
                  ].map(([id, label]) => (
                    <button
                      type="button"
                      key={id}
                      aria-pressed={billingTab === id}
                      className={billingTab === id ? primaryAction : action}
                      onClick={() => setBillingTab(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {billingTab === "balances" && (
                <DataTable
                  key={`balances/${courseId}`}
                  title="Student balances"
                  description="Shown per currency for priced tuition only. Current balance and shared credit apply across cohorts — do not sum them across rows."
                  rows={visibleAccounts}
                  rowKey={(r) => `${r.courseId}/${r.studentId}/${r.currency}`}
                  searchLabel="Search student or cohort"
                  search={(r) => [
                    name(r.studentId),
                    email(r.studentId),
                    courseName(r.courseId),
                    r.currency,
                  ]}
                  initialSort="due"
                  initialDirection="desc"
                  filters={[
                    ...courseFilter<AccountSummary>(),
                    {
                      id: "currency",
                      label: "Currencies",
                      options: filterOptions(cohortAccounts.map((a) => a.currency)),
                      matches: (r, v) => r.currency === v,
                    },
                    {
                      id: "balance",
                      label: "Balances",
                      options: filterOptions(["Due now", "Has credit", "Outstanding forecast"]),
                      matches: (r, v) =>
                        v === "Due now"
                          ? r.dueNow > 0
                          : v === "Has credit"
                            ? (r.sharedCredit ?? r.credit) > 0
                            : r.outstanding > 0,
                    },
                  ]}
                  toolbar={studentToolbar("Record payment", "receipt.record")}
                  columns={[
                    {
                      id: "student",
                      label: "Student / cohort",
                      value: (r) => name(r.studentId),
                      className: "min-w-48",
                      render: (r) => (
                        <>
                          <strong className="font-semibold">{name(r.studentId)}</strong>
                          <span className={muted}>
                            {courseName(r.courseId)} · {r.currency}
                          </span>
                        </>
                      ),
                    },
                    {
                      id: "due",
                      label: "Due now",
                      value: (r) => r.dueNow,
                      render: (r) => (
                        <span
                          className={`whitespace-nowrap font-semibold tabular-nums ${r.dueNow > 0 ? "text-amber-900" : ""}`}
                        >
                          {money(r.dueNow, r.currency)}
                        </span>
                      ),
                    },
                    {
                      id: "current-balance",
                      label: tr("Current balance"),
                      value: (r) => r.sharedAccountFunds ?? r.accountFunds,
                      render: (r) => (
                        <span className="font-semibold tabular-nums">
                          {money(r.sharedAccountFunds ?? r.accountFunds, r.currency)}
                        </span>
                      ),
                    },
                    {
                      id: "outstanding",
                      label: "Outstanding forecast",
                      value: (r) => r.outstanding,
                      render: (r) => (
                        <span className="whitespace-nowrap tabular-nums">
                          {money(r.outstanding, r.currency)}
                        </span>
                      ),
                    },
                    {
                      id: "received",
                      label: "Received here",
                      value: (r) => r.received,
                      render: (r) => (
                        <span className="whitespace-nowrap tabular-nums">
                          {money(r.received, r.currency)}
                        </span>
                      ),
                    },
                    {
                      id: "credit",
                      label: "Shared credit",
                      value: (r) => r.sharedCredit ?? r.credit,
                      render: (r) => (
                        <span className="whitespace-nowrap tabular-nums">
                          {money(r.sharedCredit ?? r.credit, r.currency)}
                        </span>
                      ),
                    },
                    {
                      id: "coverage",
                      label: "Coverage",
                      render: (r) => (
                        <details>
                          <summary className="min-h-11 cursor-pointer text-sky-800">
                            {r.coverage.length} {r.coverage.length === 1 ? "charge" : "charges"}
                          </summary>
                          <div className="max-h-64 min-w-56 overflow-auto">
                            {r.coverage.map((c) => {
                              const obligation = state.obligations.find((o) => o.id === c.id);
                              return (
                                <p key={c.id} className="mb-2 text-xs">
                                  {obligation?.date ?? c.id} · {money(c.paid, r.currency)} of{" "}
                                  {money(c.amount, r.currency)}
                                </p>
                              );
                            })}
                          </div>
                        </details>
                      ),
                    },
                    {
                      id: "actions",
                      label: "Actions",
                      render: (r) => (
                        <button
                          className={link}
                          disabled={busy}
                          onClick={() =>
                            edit(
                              "receipt.record",
                              { studentId: r.studentId, currency: r.currency },
                              r.courseId,
                            )
                          }
                        >
                          Payment
                        </button>
                      ),
                    },
                  ]}
                />
              )}
              {billingTab === "tuition" && (
                <DataTable
                  key={`tuition/${courseId}`}
                  title="Tuition & discounts"
                  rows={scoped(state.terms).filter(
                    (term) =>
                      (!term.studentId || visibleStudent(term.studentId)) &&
                      visibleCohort(term.courseId),
                  )}
                  rowKey={(r) => r.id}
                  searchLabel="Search student, subject, or currency"
                  search={(r) => [
                    r.studentId ? name(r.studentId) : "Cohort default",
                    r.subjectId ? subject(r.courseId, r.subjectId) : "All subjects",
                    r.currency,
                    courseName(r.courseId),
                  ]}
                  initialSort="from"
                  initialDirection="desc"
                  toolbar={studentToolbar("Set tuition", "tuition.set")}
                  filters={[
                    {
                      id: "scope",
                      label: "Scopes",
                      options: filterOptions(["Cohort default", "Student override"]),
                      matches: (r, v) => (v === "Cohort default" ? !r.studentId : !!r.studentId),
                    },
                    {
                      id: "period",
                      label: "Periods",
                      options: filterOptions(["Active", "Upcoming", "Ended", "Retired"]),
                      matches: (r, v) =>
                        (r.retired ? "Retired" : periodStatus(r, enrollmentDay(r.courseId))) === v,
                    },
                  ]}
                  columns={[
                    {
                      id: "scope",
                      label: "Applies to",
                      value: (r) => (r.studentId ? name(r.studentId) : "Cohort default"),
                      className: "min-w-48",
                      render: (r) => (
                        <>
                          {r.studentId ? name(r.studentId) : "Cohort default"}
                          <span className={muted}>
                            {r.subjectId ? subject(r.courseId, r.subjectId) : "All subjects"} ·{" "}
                            {courseName(r.courseId)}
                          </span>
                        </>
                      ),
                    },
                    {
                      id: "amount",
                      label: "Price",
                      value: (r) => tuitionUnitPrice(r),
                      render: (r) => (
                        <span className="whitespace-nowrap">
                          {money(tuitionUnitPrice(r), r.currency)}
                          <span className={muted}>
                            Per {r.basis}
                            {r.basis === "package" ? ` · ${r.units} lessons` : ""}
                          </span>
                        </span>
                      ),
                    },
                    {
                      id: "discount",
                      label: "Discount",
                      value: (r) => tuitionDiscount(state, r),
                      render: (r) => <>{tuitionDiscount(state, r)}%</>,
                    },
                    {
                      id: "from",
                      label: "Effective dates",
                      value: (r) => r.from,
                      render: (r) => dateRange(r.from, r.until),
                    },
                    {
                      id: "status",
                      label: "Status",
                      render: (r) => (
                        <Badge
                          value={r.retired ? "Retired" : periodStatus(r, enrollmentDay(r.courseId))}
                        />
                      ),
                    },
                  ]}
                />
              )}
              {billingTab === "payments" && (
                <DataTable
                  key={`payments/${courseId}`}
                  title="Payment activity"
                  description="Totals may include payments split across multiple cohorts."
                  rows={state.events.filter(
                    (e) => !courseId || e.legs.some((l) => l.courseId === courseId),
                  )}
                  rowKey={(r) => r.id}
                  searchLabel="Search payer, reference, or student"
                  search={(r) => [
                    r.payer,
                    r.reference,
                    r.reason,
                    ...r.legs.map((l) => name(l.studentId)),
                  ]}
                  initialSort="date"
                  initialDirection="desc"
                  filters={[
                    {
                      id: "kind",
                      label: "Types",
                      options: filterOptions(state.events.map((e) => e.kind)),
                      matches: (r, v) => r.kind === v,
                    },
                    {
                      id: "status",
                      label: "Statuses",
                      options: filterOptions(["pending", "settled", "failed"]),
                      matches: (r, v) => r.status === v,
                    },
                  ]}
                  toolbar={toolbar("Record payment", "receipt.record")}
                  columns={[
                    {
                      id: "date",
                      label: "Date / reference",
                      value: (r) => r.date,
                      className: "min-w-44",
                      render: (r) => (
                        <>
                          {r.date}
                          <span className={muted}>{r.reference || "No reference"}</span>
                        </>
                      ),
                    },
                    {
                      id: "payer",
                      label: "Payer",
                      value: (r) => r.payer,
                      render: (r) => r.payer || "Not recorded",
                    },
                    {
                      id: "kind",
                      label: "Type",
                      value: (r) => r.kind,
                      render: (r) => <Badge value={r.kind} />,
                    },
                    {
                      id: "amount",
                      label: "Total",
                      value: (r) => r.amount,
                      render: (r) => (
                        <span className="whitespace-nowrap tabular-nums">
                          {money(r.amount, r.currency)}
                        </span>
                      ),
                    },
                    {
                      id: "allocations",
                      label: "Applied to",
                      className: "min-w-56",
                      render: (r) => (
                        <details>
                          <summary className="min-h-11 cursor-pointer text-sky-800">
                            {r.legs.length} {r.legs.length === 1 ? "cohort" : "cohorts"}
                          </summary>
                          <div className="max-h-52 overflow-auto">
                            {r.legs.map((l, i) => (
                              <p key={i} className="mb-2 text-xs">
                                {name(l.studentId)} · {courseName(l.courseId)} ·{" "}
                                {money(l.amount, l.currency)}
                              </p>
                            ))}
                          </div>
                        </details>
                      ),
                    },
                    {
                      id: "status",
                      label: "Status",
                      value: (r) => r.status,
                      render: (r) => <Badge value={r.status} />,
                    },
                  ]}
                />
              )}
              {billingTab === "rates" && (
                <DataTable
                  key={`rates/${courseId}`}
                  title="Teacher rates"
                  rows={scoped(state.rates)}
                  rowKey={(r) => r.id}
                  searchLabel="Search teacher, cohort, or currency"
                  search={(r) => [name(r.teacherId), courseName(r.courseId), r.currency]}
                  initialSort="teacher"
                  toolbar={toolbar("Set teacher rate", "rate.set")}
                  columns={[
                    {
                      id: "teacher",
                      label: "Teacher",
                      value: (r) => name(r.teacherId),
                      className: "min-w-48",
                      render: (r) => (
                        <>
                          {name(r.teacherId)}
                          <span className={muted}>{courseName(r.courseId)}</span>
                        </>
                      ),
                    },
                    {
                      id: "rate",
                      label: "Rate",
                      value: (r) => r.amount,
                      render: (r) =>
                        r.basis === "share"
                          ? `${r.amount / 100}% share`
                          : `${money(r.amount, r.currency)} / ${r.basis}`,
                    },
                    {
                      id: "minimum",
                      label: "Minimum / extra",
                      render: (r) => (
                        <>
                          {money(r.minimum, r.currency)} minimum
                          <span className={muted}>{money(r.extra, r.currency)} extra</span>
                        </>
                      ),
                    },
                    {
                      id: "from",
                      label: "Effective dates",
                      value: (r) => r.from,
                      render: (r) => dateRange(r.from, r.until),
                    },
                    {
                      id: "status",
                      label: "Status",
                      value: (r) => periodStatus(r, enrollmentDay(r.courseId)),
                      render: (r) => <Badge value={periodStatus(r, enrollmentDay(r.courseId))} />,
                    },
                  ]}
                />
              )}
              {billingTab === "earnings" && (
                <DataTable
                  key={`earnings/${courseId}`}
                  title="Teacher earnings"
                  rows={scoped(state.earnings)}
                  rowKey={(r) => r.id}
                  searchLabel="Search teacher, lesson date, or cohort"
                  search={(r) => [
                    name(r.teacherId),
                    sessionMap.get(r.sessionId)?.date,
                    courseName(r.courseId),
                  ]}
                  initialSort="date"
                  initialDirection="desc"
                  filters={[
                    {
                      id: "status",
                      label: "Statuses",
                      options: filterOptions(["Earned", "Projected", "Overpaid"]),
                      matches: (r, v) =>
                        v === "Overpaid"
                          ? r.amount + r.adjustment - r.paid + (r.recovered ?? 0) < 0
                          : r.committed === (v === "Earned"),
                    },
                  ]}
                  columns={[
                    {
                      id: "teacher",
                      label: "Teacher / cohort",
                      value: (r) => name(r.teacherId),
                      render: (r) => (
                        <>
                          {name(r.teacherId)}
                          <span className={muted}>{courseName(r.courseId)}</span>
                        </>
                      ),
                    },
                    {
                      id: "date",
                      label: "Lesson date",
                      value: (r) => sessionMap.get(r.sessionId)?.date ?? "",
                      render: (r) => sessionMap.get(r.sessionId)?.date ?? "—",
                    },
                    {
                      id: "amount",
                      label: "Earnings",
                      value: (r) => r.amount + r.adjustment,
                      render: (r) => money(r.amount + r.adjustment, r.currency),
                    },
                    {
                      id: "paid",
                      label: "Net paid",
                      value: (r) => r.paid - (r.recovered ?? 0),
                      render: (r) => money(r.paid - (r.recovered ?? 0), r.currency),
                    },
                    {
                      id: "remaining",
                      label: "Remaining / overpaid",
                      value: (r) => r.amount + r.adjustment - r.paid + (r.recovered ?? 0),
                      render: (r) => {
                        const remaining = r.amount + r.adjustment - r.paid + (r.recovered ?? 0);
                        return (
                          <>
                            {money(Math.abs(remaining), r.currency)}
                            {remaining < 0 && <span className={muted}>Overpaid</span>}
                          </>
                        );
                      },
                    },
                    {
                      id: "status",
                      label: "Status",
                      value: (r) => (r.committed ? "Earned" : "Projected"),
                      render: (r) => <Badge value={r.committed ? "Earned" : "Projected"} />,
                    },
                  ]}
                />
              )}
            </div>
          )}
          {tab === "history" && (
            <DataTable
              key={`history/${courseId}`}
              title="Change history"
              rows={state.audit.filter(
                (a) =>
                  !courseId ||
                  a.command.courseId === courseId ||
                  (a.command.type === "course.create" && a.command.data.id === courseId),
              )}
              rowKey={(r) => r.id}
              searchLabel="Search action, reason, or administrator"
              search={(r) => [
                name(r.actor),
                r.command.reason,
                operations.find((o) => o.type === r.command.type)?.label,
                r.command.type,
              ]}
              initialSort="at"
              initialDirection="desc"
              columns={[
                {
                  id: "at",
                  label: "When",
                  value: (r) => r.at,
                  className: "min-w-48",
                  render: (r) => (
                    <>
                      {dateTime(r.at, displayZone)}
                      <span className={muted}>{displayZone}</span>
                    </>
                  ),
                },
                {
                  id: "actor",
                  label: "Administrator",
                  value: (r) => name(r.actor),
                  render: (r) => name(r.actor),
                },
                {
                  id: "action",
                  label: "Action",
                  value: (r) => r.command.type,
                  render: (r) =>
                    operations.find((o) => o.type === r.command.type)?.label ?? r.command.type,
                },
                {
                  id: "reason",
                  label: "Reason",
                  className: "min-w-64",
                  render: (r) => r.command.reason,
                },
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
