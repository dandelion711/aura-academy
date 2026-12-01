import { GlassProgress } from "@/components/ui/portal-glass";
import { useAuth } from "@/context/AuthProvider";
import { useNotifications } from "@/context/NotificationProvider";
import { useLocalGreeting } from "@/hooks/use-local-greeting";
import { usePortalLocation, type PortalNavigationOptions } from "@/hooks/use-portal-location";
import { useStudentView } from "@/hooks/use-student-view";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { loadCourses } from "@/lib/course-platform/api";
import { integrateStudent } from "@/lib/course-platform/portal-adapter";
import { browserTimezone } from "@/lib/course-platform/timezones";
import {
  cohortLearningFeatures,
  cohortPerformance,
  performanceAttendanceRecords,
  performanceClasses,
} from "@/lib/performance";
import { loadStudentData, type StudentPortalData } from "@/lib/portal-api";
import { formatManualPrice } from "@/lib/portal-workflows";
import { portalRequestError } from "@/lib/request-error";
import {
  studentAttendanceEnabled,
  studentNextLesson,
  studentOverviewData,
} from "@/lib/student-overview";
import { weightedAttendanceRate } from "@/lib/student-performance";
import { previewData } from "@/lib/student-portal-preview";
import { tuitionCoverageSummary } from "@/lib/tuition-coverage";
import type { MenuEntry } from "glisse";
import {
  Award,
  Bell,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Megaphone,
  Video,
  WalletCards,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { PortalShell } from "./PortalShell";
import { studentNav } from "./student-navigation";
import { StudentHomeworkWidget } from "./StudentHomeworkWidget";
import { formatDate, Header, Tile, useStudentGlass } from "./StudentPortalShared";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";
let loadedWorkflow: typeof import("./StudentWorkflow").StudentWorkflow | undefined;
const loadStudentWorkflow = () =>
  import("./StudentWorkflow").then((module) => {
    loadedWorkflow = module.StudentWorkflow;
    return module;
  });
const StudentWorkflow = lazy(() =>
  loadStudentWorkflow().then((m) => ({ default: m.StudentWorkflow })),
);
function StudentOverview({
  data: portalData,
  navigate,
  status,
}: {
  status: WidgetStatus;
  data: StudentPortalData;
  navigate: (id: string) => void;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const greeting = useLocalGreeting();
  const glass = useStudentGlass();

  const { user, billingVisible } = useStudentView();
  const data = studentOverviewData(portalData, user?.id ?? "");
  const nextLesson = studentNextLesson(portalData, user?.id ?? "");
  const latestAnnouncement = data.announcements[0];
  const billing = data.billing;
  const coverageAccounts = data.courses
    ? data.courses.balances.map((account) => ({
        id: `${account.courseId}/${account.currency}`,
        name: data.courses!.state.courses.find((course) => course.id === account.courseId)?.name,
        currency: account.currency,
        paidThrough: tuitionCoverageSummary(data.courses!, account, browserTimezone())
          .coveredThrough,
      }))
    : data.billings.map((account) => ({
        id: `${account.classId}/${account.currency}`,
        name: data.classes.find((cohort) => cohort.id === account.classId)?.name,
        currency: account.currency,
        paidThrough: account.paidThrough,
      }));
  const attendanceEnabled = studentAttendanceEnabled(portalData, user?.id ?? "") !== false;
  const scoredAttendance = attendanceScoreRecords(data);
  const attendance = scoredAttendance.length ? weightedAttendanceRate(scoredAttendance) : null;
  const { open } = usePortalLocation();
  const performanceCohorts = performanceClasses(data, user?.id ?? "").filter((cohort) =>
    data.classes.some((activeCohort) => activeCohort.id === cohort.id),
  );
  const performanceMenuItems: MenuEntry[] = [
    {
      label: tr("Open performance"),
      icon: <Award aria-hidden="true" />,
      onSelect: () => navigate("performance"),
    },
    ...(performanceCohorts.length > 0
      ? [
          "separator" as const,
          ...performanceCohorts.slice(0, 3).map((cohort) => ({
            label: cohort.name,
            icon: <ChevronRight aria-hidden="true" />,
            onSelect: () => open({ view: "performance", cohort: cohort.id }),
          })),
        ]
      : []),
  ];
  return (
    <>
      <div className="student-overview-heading mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <Header
          eyebrow={new Date().toLocaleDateString(intlLocale, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
          title={tr(greeting, { value0: user?.name.split(" ")[0] ?? "Student" })}
        />
      </div>

      <div className="student-overview-grid">
        <Tile
          status={status}
          label="Up next"
          onClick={() => navigate("attendance")}
          contextMenu={{
            label: tr("Up next actions"),
            items: [
              {
                label: tr("View schedule"),
                icon: <CalendarDays aria-hidden="true" />,
                onSelect: () => navigate("attendance"),
              },
              {
                label: tr("Open homework"),
                icon: <BookOpenCheck aria-hidden="true" />,
                onSelect: () => navigate("assignments"),
              },
            ],
          }}
          className={`portal-next-lesson relative overflow-hidden text-white ${nextLesson ? "has-lesson" : ""}`}
        >
          <div
            className={`portal-lesson-content relative flex h-full flex-col ${nextLesson ? "min-h-[300px]" : "min-h-[210px]"}`}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-100">
                  {tr("Up next")}
                </span>
                <h2 className="mt-5 font-serif text-3xl font-light">
                  {nextLesson?.subjectName ?? tr("No lesson scheduled")}
                </h2>
                {nextLesson?.className && (
                  <p className="mt-2 text-sm text-slate-300">{nextLesson.className}</p>
                )}
              </div>
              <CalendarDays aria-hidden="true" className="h-6 w-6 text-sky-200" strokeWidth={1.5} />
            </div>
            {nextLesson && (
              <div className="portal-lesson-date my-6 flex items-center gap-4">
                <span className="portal-date-page flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl bg-white text-[#173c5a]">
                  <span className="text-[10px] font-semibold uppercase tracking-widest">
                    {new Date(nextLesson.startsAt).toLocaleDateString(intlLocale, {
                      month: "short",
                    })}
                  </span>
                  <span className="text-3xl font-semibold tracking-tight">
                    {new Date(nextLesson.startsAt).toLocaleDateString(intlLocale, {
                      day: "numeric",
                    })}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-white">
                    {new Date(nextLesson.startsAt).toLocaleDateString(intlLocale, {
                      weekday: "long",
                    })}
                  </span>
                  <span className="mt-1 block text-xs text-sky-100">
                    {new Date(nextLesson.startsAt).toLocaleDateString(intlLocale, {
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </span>
              </div>
            )}
            <div className="mt-auto">
              {nextLesson && (
                <div className="mb-5 flex flex-wrap gap-4 text-sm text-slate-200">
                  <span className="flex items-center gap-2">
                    <Clock3 className="h-4 w-4" />
                    {new Date(nextLesson.startsAt).toLocaleString(intlLocale, {
                      weekday: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZoneName: "short",
                    })}
                  </span>
                  <span className="flex items-center gap-2">
                    <Video className="h-4 w-4" /> {nextLesson.durationMinutes} {tr("min")}
                  </span>
                </div>
              )}
              <span className="portal-next-lesson-cta inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#173c5a]">
                {tr("View schedule")} <ChevronRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </Tile>

        <StudentHomeworkWidget
          records={data.homeworkRecords}
          status={status}
          onClick={() => navigate("assignments")}
          contextMenu={{
            label: tr("Homework actions"),
            items: [
              {
                label: tr("Open homework"),
                icon: <BookOpenCheck aria-hidden="true" />,
                onSelect: () => navigate("assignments"),
              },
              {
                label: tr("View schedule"),
                icon: <CalendarDays aria-hidden="true" />,
                onSelect: () => navigate("attendance"),
              },
            ],
          }}
        />

        <Tile
          status={status}
          label="Attendance"
          onClick={() => navigate("attendance")}
          contextMenu={{
            label: tr("Attendance actions"),
            items: [
              {
                label: tr("Open attendance"),
                icon: <CheckCircle2 aria-hidden="true" />,
                onSelect: () => navigate("attendance"),
              },
              {
                label: tr("Open performance"),
                icon: <Award aria-hidden="true" />,
                onSelect: () => navigate("performance"),
              },
            ],
          }}
        >
          <span className="portal-tile-icon bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <p className="mt-7 text-4xl font-light tracking-tight tabular-nums text-slate-900">
            {attendanceEnabled
              ? attendance === null
                ? "—"
                : `${attendance}%`
              : tr("Schedule & log")}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {tr(attendanceEnabled ? "Attendance rate" : "Attendance")}
          </p>
          {!attendanceEnabled ? (
            <p className="mt-5 text-xs text-slate-400">
              {tr("Attendance isn’t scored for your classes.")}
            </p>
          ) : attendance === null ? (
            <p className="mt-5 text-xs text-slate-400">{tr("No attendance yet")}</p>
          ) : glass ? (
            <GlassProgress
              value={attendance}
              max={100}
              aria-label={tr("Attendance rate")}
              data-motion-progress
              className="portal-attendance-progress mt-5"
            />
          ) : (
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-500"
                data-motion-progress
                style={{ width: `${attendance}%` }}
              />
            </div>
          )}
        </Tile>

        <Tile
          status={status}
          label="Performance"
          className="portal-performance-tile"
          contextMenu={{
            label: tr("Performance actions"),
            items: performanceMenuItems,
          }}
        >
          {performanceCohorts.length > 0 ? (
            <p className="text-sm font-semibold text-slate-800">{tr("Performance")}</p>
          ) : (
            <button
              type="button"
              data-widget-open="performance:all"
              onClick={() => navigate("performance")}
              aria-label={tr("Open performance & certificates")}
              className="flex w-full items-center justify-between gap-3 rounded-xl text-left hover:text-sky-700"
            >
              <span className="text-sm font-semibold text-slate-800">{tr("Performance")}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4 text-slate-400" />
            </button>
          )}
          <div className="mt-4 divide-y divide-slate-100">
            {performanceCohorts.map((cohort) => {
              const score = cohortPerformance(data, cohort.id);
              return (
                <button
                  key={cohort.id}
                  type="button"
                  data-widget-open={`performance:${cohort.id}`}
                  onClick={() => open({ view: "performance", cohort: cohort.id })}
                  className="portal-performance-row flex w-full items-center justify-between gap-4 py-3 text-left hover:text-sky-700"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{cohort.name}</span>
                    <span className="text-xs text-slate-500">{tr(cohort.status)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-lg font-semibold tabular-nums">
                    {score.overall === null ? "—" : `${score.overall}%`}
                    <ChevronRight aria-hidden="true" className="h-4 w-4 text-slate-400" />
                  </span>
                </button>
              );
            })}
            {!performanceCohorts.length && (
              <p className="py-4 text-sm text-slate-500">{tr("No classes yet")}</p>
            )}
          </div>
        </Tile>

        <Tile
          status={status}
          label="Announcements"
          onClick={() => navigate("announcements")}
          contextMenu={{
            label: tr("Announcements actions"),
            items: [
              {
                label: tr("Open announcements"),
                icon: <Megaphone aria-hidden="true" />,
                onSelect: () => navigate("announcements"),
              },
              {
                label: tr("Open notifications"),
                icon: <Bell aria-hidden="true" />,
                onSelect: () => navigate("notifications"),
              },
            ],
          }}
          className="portal-support-tile"
        >
          <span className="portal-tile-icon bg-orange-50 text-orange-700">
            <Megaphone className="h-5 w-5" />
          </span>
          <div className="portal-support-copy">
            <p className="mt-5 text-sm font-semibold text-slate-800">
              {latestAnnouncement?.title ?? tr("No announcements yet")}
            </p>
            {latestAnnouncement?.body && (
              <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">
                {latestAnnouncement.body}
              </p>
            )}
            {latestAnnouncement && (
              <p className="mt-4 text-[11px] font-medium text-sky-700">
                {tr("From")} {latestAnnouncement.author}
              </p>
            )}
          </div>
        </Tile>

        <Tile
          status={status}
          label="Billing"
          onClick={() => navigate("billing")}
          contextMenu={{
            label: tr("Billing actions"),
            items: [
              {
                label: tr("Open billing"),
                icon: <WalletCards aria-hidden="true" />,
                onSelect: () => navigate("billing"),
              },
              {
                label: tr("View schedule"),
                icon: <CalendarDays aria-hidden="true" />,
                onSelect: () => navigate("attendance"),
              },
            ],
          }}
          className="portal-support-tile"
        >
          <span className="portal-tile-icon bg-sky-50 text-sky-700">
            <WalletCards className="h-5 w-5" />
          </span>
          <div className="portal-support-copy">
            <p className="mt-7 text-sm text-slate-500">
              {tr(billingVisible ? "Lessons covered through" : "Billing access")}
            </p>
            <div className="mt-1 space-y-3">
              {!billingVisible ? (
                <p className="text-sm text-slate-600">
                  {tr("Full billing history is only available to administrators.")}
                </p>
              ) : coverageAccounts.length ? (
                coverageAccounts.map((account) => (
                  <div key={account.id}>
                    {coverageAccounts.length > 1 && (
                      <p className="text-xs text-slate-500">
                        {account.name} · {account.currency}
                      </p>
                    )}
                    <p className="font-serif text-2xl text-slate-900">
                      {account.paidThrough
                        ? formatDate(intlLocale, account.paidThrough, {
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                          })
                        : tr("Not covered yet")}
                    </p>
                  </div>
                ))
              ) : (
                <p className="font-serif text-2xl text-slate-900">{tr("Not covered yet")}</p>
              )}
            </div>
            {billingVisible && !data.courses && (
              <p className="mt-4 text-xs text-slate-400">
                {billing
                  ? tr("{value0} / lesson · {value1}% discount", {
                      value0: formatManualPrice(
                        { amount: billing.discountedLessonPrice, currency: billing.currency },
                        intlLocale,
                      ),
                      value1: billing.discountPercent,
                    })
                  : data.billings.length > 1
                    ? tr("View prices and covered lessons by class")
                    : tr("Lesson price not set yet")}
              </p>
            )}
          </div>
        </Tile>
      </div>
    </>
  );
}

function attendanceScoreRecords(data: StudentPortalData) {
  return performanceAttendanceRecords(data).filter(
    (row) => cohortLearningFeatures(data, row.classId).attendance,
  );
}

export function StudentPortalContent({
  data,
  studentId,
  active,
  onNavigate,
  status,
  onUpdated,
}: {
  data: StudentPortalData | null;
  studentId: string;
  active: string;
  onNavigate: (view: string) => void;
  status: WidgetStatus;
  onUpdated: () => void;
}) {
  if (active === "overview")
    return (
      <StudentOverview data={data ?? emptyStudentData} navigate={onNavigate} status={status} />
    );
  if (!data) return null;
  const Workflow = loadedWorkflow ?? StudentWorkflow;
  return (
    <Suspense
      fallback={
        <WidgetBoundary
          ready={false}
          label={studentNav.find((item) => item.id === active)?.label ?? "Overview"}
        />
      }
    >
      <Workflow data={data} studentId={studentId} active={active} onUpdated={onUpdated} />
    </Suspense>
  );
}

const emptyStudentData: StudentPortalData = {
  classes: [],
  lessons: [],
  attendanceRecords: [],
  homeworkRecords: [],
  performanceRecords: [],
  announcements: [],
  billing: null,
  billings: [],
  payments: [],
  lessonCoverage: [],
  exams: [],
  certificates: [],
};

export function StudentPortal() {
  const { tr } = usePortalI18n();
  const { user, demoMode } = useAuth();
  const glass = useStudentGlass();
  const userId = user?.id;
  const { location, active, setActive } = usePortalLocation();
  const { dataVersion } = useNotifications();
  const [data, setData] = useState<StudentPortalData | null>(() =>
    demoMode && user ? previewData(user.id) : null,
  );
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [pendingView, setPendingView] = useState<string | null>(null);
  const studentActive = active === "schedule" ? "attendance" : active;
  const readScope = studentActive === "overview" ? "current" : "history";
  const requestedCohort =
    location.cohort && location.cohort !== "all" ? location.cohort : undefined;
  const historySelection =
    studentActive === "performance"
      ? (requestedCohort ?? (data ? performanceClasses(data, userId ?? "")[0]?.id : "") ?? "")
      : undefined;
  const readKey = `${userId}/${readScope}/${historySelection ?? "*"}`;
  // Successful snapshots survive route changes and background revalidation.
  const [workspaces, setWorkspaces] = useState<Map<string, StudentPortalData>>(() => new Map());
  const requests = useMemo(
    () => ({
      userId,
      demoMode,
      dataVersion,
      retry,
      reads: new Map<string, Promise<StudentPortalData | null>>(),
    }),
    [userId, demoMode, dataVersion, retry],
  );
  const visibleData = demoMode ? data : (workspaces.get(readKey) ?? null);
  const navigationRequest = useRef(0);
  const pendingTimer = useRef<number | null>(null);
  const clearPendingTimer = () => {
    if (pendingTimer.current !== null) {
      window.clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    }
  };
  useEffect(
    () => () => {
      navigationRequest.current++;
      clearPendingTimer();
    },
    [],
  );
  const navigate = (view: string, options?: PortalNavigationOptions) => {
    const request = ++navigationRequest.current;
    clearPendingTimer();
    if (view === "overview" || loadedWorkflow) {
      setPendingView((current) => (current ? null : current));
      return setActive(view, options);
    }
    // Keep the current screen intact until the detail code is ready, so the
    // widget's expansion animates the real destination rather than a placeholder.
    // Defer the progress bar briefly so cached chunk loads never flash it on click.
    pendingTimer.current = window.setTimeout(() => {
      if (request === navigationRequest.current) setPendingView(view);
    }, 180);
    void loadStudentWorkflow().then(
      () => {
        if (request === navigationRequest.current) {
          clearPendingTimer();
          setPendingView(null);
          setActive(view, options);
        }
      },
      (caught) => {
        if (request === navigationRequest.current) {
          clearPendingTimer();
          setPendingView(null);
          setError(portalRequestError(caught, "Student portal").message);
        }
      },
    );
  };

  useEffect(() => {
    if (active === "schedule") setActive("attendance");
  }, [active, setActive]);

  useEffect(() => {
    if (!userId || demoMode) return;
    let alive = true;
    setError("");
    const load = (scope: "current" | "history", selection?: string) => {
      const key = `${userId}/${scope}/${selection ?? "*"}`;
      let request = requests.reads.get(key);
      if (!request) {
        const ids = selection === undefined ? undefined : [selection].filter(Boolean);
        request = Promise.all([
          loadStudentData(userId, true, false, scope, ids),
          loadCourses(scope, ids),
        ]).then(([result, snapshot]) => result && integrateStudent(result, snapshot, userId));
        requests.reads.set(key, request);
        // Failed reads remain retryable; successful/in-flight reads are shared.
        void request.catch(() => requests.reads.delete(key));
      }
      return request.then((result) => {
        if (alive && result) {
          setWorkspaces((current) => new Map(current).set(key, result));
          if (key === readKey) setData(result);
        }
        return result;
      });
    };
    void load(readScope, historySelection)
      .then(() => {
        if (alive && readScope === "current") {
          // Prepare the calendar and workflow code after the first scene is usable.
          // This request is retained even if navigation subscribes before it finishes.
          void loadStudentWorkflow().catch(() => undefined);
          void load("history").catch(() => undefined);
        }
      })
      .catch((caught) => {
        if (!alive) return;
        const failure = portalRequestError(caught, "Student portal");
        console.error("Portal data refresh failed", failure);
        setError(failure.message);
      });
    return () => {
      alive = false;
    };
  }, [demoMode, userId, requests, readScope, historySelection, readKey]);

  const widgetStatus: WidgetStatus = {
    ready: Boolean(visibleData),
    error,
    onRetry: () => setRetry((value) => value + 1),
  };
  const content = (
    <StudentPortalContent
      data={visibleData}
      studentId={userId ?? ""}
      active={studentActive}
      onNavigate={navigate}
      status={widgetStatus}
      onUpdated={() => setRetry((value) => value + 1)}
    />
  );

  return (
    <PortalShell active={studentActive} onNavigate={navigate} nav={studentNav}>
      {pendingView &&
        (glass ? (
          <div
            role="status"
            aria-live="polite"
            className="portal-route-progress pointer-events-none fixed inset-x-0 top-0 z-50"
          >
            <GlassProgress aria-label={tr("Loading…")} className="portal-route-progress-bar" />
            <span className="sr-only">{tr("Loading…")}</span>
          </div>
        ) : (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 bg-sky-400/90 motion-safe:animate-pulse"
          >
            <span className="sr-only">{tr("Loading…")}</span>
          </div>
        ))}
      {error && data && (
        <BackgroundRefreshNotice error={error} onRetry={() => setRetry((value) => value + 1)} />
      )}
      {studentActive === "overview" ? (
        content
      ) : (
        <WidgetBoundary
          {...widgetStatus}
          label={studentNav.find((item) => item.id === studentActive)?.label ?? "Overview"}
        >
          {content}
        </WidgetBoundary>
      )}
    </PortalShell>
  );
}
