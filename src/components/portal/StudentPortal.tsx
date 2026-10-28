import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { GlassClassSelect } from "@/components/ui/portal-glass";
import { OverviewWidgetMaterial } from "./OverviewWidgetMaterial";
import { previewData } from "@/lib/student-portal-preview";
import { studentNav } from "./student-navigation";
import { useStudentView } from "@/hooks/use-student-view";
import { TeacherStudentBilling } from "./TeacherStudentBilling";
import { portalRequestError } from "@/lib/request-error";
import { TeacherEvaluationDialog } from "@/components/certificates/TeacherEvaluation";
import { Link } from "@tanstack/react-router";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { CourseBilling } from "./CoursePortalFinance";
import { TuitionPrice } from "./TuitionPrice";
import { tuitionCoverageSummary } from "@/lib/tuition-coverage";
import { browserTimezone } from "@/lib/course-platform/timezones";
import { formatDisplayDate } from "@/lib/date-time";
import { loadCourses } from "@/lib/course-platform/api";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";
import { integrateStudent, localDateKey } from "@/lib/course-platform/portal-adapter";
import { BillingTotals, LessonCoverageList } from "./StudentBillingDetails";
import { MonthlyReports } from "./MonthlyReports";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { useLocalGreeting } from "@/hooks/use-local-greeting";
import { useNotifications } from "@/context/NotificationProvider";
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from "react";
import {
  LockKeyhole,
  Award,
  ArrowLeft,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileCheck2,
  Megaphone,
  Video,
  WalletCards,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { type AttendanceStatus, type LessonAttendanceRecord } from "@/lib/portal-data";
import { loadStudentData, type StudentLesson, type StudentPortalData } from "@/lib/portal-api";
import { formatManualPrice } from "@/lib/portal-workflows";
import { PortalShell } from "./PortalShell";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { CalendarSubscription } from "./CalendarSubscription";
import { StudentHomeworkHistory } from "./StudentHomeworkHistory";
import { StudentHomeworkWidget } from "./StudentHomeworkWidget";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { StatusMixChart } from "./StatusMixChart";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import {
  cohortPerformance,
  cohortLearningFeatures,
  performanceAttendanceRecords,
  performanceClasses,
} from "@/lib/performance";
import { weightedAttendanceRate } from "@/lib/student-performance";
import { studentOverviewData } from "@/lib/student-overview";

const statusStyle: Record<AttendanceStatus, string> = {
  present: "bg-emerald-100 text-emerald-700",
  late: "bg-amber-100 text-amber-700",
  absent: "bg-red-100 text-red-700",
  excused: "bg-sky-100 text-sky-700",
};

const attendanceMixConfig = {
  present: { label: "Present", color: "#52a982" },
  late: { label: "Late", color: "#f59e0b" },
  absent: { label: "Absent", color: "#ef4444" },
  excused: { label: "Excused", color: "#38bdf8" },
};

function attendanceLabel(
  row: Pick<LessonAttendanceRecord, "lessonStatus" | "startsAt" | "status">,
) {
  if (row.lessonStatus === "cancelled") return "Cancelled";
  return row.status ?? (Date.parse(row.startsAt) > Date.now() ? "Scheduled" : "Not marked");
}

function attendanceTone(row: Pick<LessonAttendanceRecord, "lessonStatus" | "status">) {
  if (row.lessonStatus === "cancelled") return "bg-slate-200 text-slate-700";
  return row.status ? statusStyle[row.status] : "bg-sky-50 text-sky-700";
}

function Header({
  eyebrow,
  title,
  body,
  actions,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  actions?: ReactNode;
}) {
  const heading = (
    <div data-motion-enter className="portal-page-heading mb-7">
      <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
        {eyebrow}
      </p>
      <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
        {title}
      </h1>
      {body && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{body}</p>}
    </div>
  );
  return actions ? (
    <div className="student-page-heading">
      {heading}
      {actions}
    </div>
  ) : (
    heading
  );
}

function Tile({
  className = "",
  onClick,
  children,
  status,
  label = "Overview",
}: {
  status?: WidgetStatus;
  label?: string;
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const classes = `portal-card rounded-[22px] p-5 text-left sm:p-6 ${onClick && (!status || status.ready) ? "portal-card-hover cursor-pointer" : ""} ${className}`;
  if (status)
    return (
      <WidgetBoundary {...status} label={label} className={`portal-overview-widget ${classes}`}>
        <OverviewWidgetMaterial />
        {onClick ? (
          <button
            data-widget-open={label}
            type="button"
            className="block h-full w-full text-left"
            onClick={onClick}
          >
            {children}
            <ChevronRight aria-hidden="true" className="portal-card-arrow h-4 w-4" />
          </button>
        ) : (
          children
        )}
      </WidgetBoundary>
    );
  return onClick ? (
    <button
      data-widget-open={label}
      data-motion-enter
      type="button"
      className={classes}
      onClick={onClick}
    >
      {children}
      <ChevronRight aria-hidden="true" className="portal-card-arrow h-4 w-4" />
    </button>
  ) : (
    <div data-motion-enter className={classes}>
      {children}
    </div>
  );
}

function CircularScore({
  value,
  label,
  color,
}: {
  value: number | null;
  label: string;
  color: string;
}) {
  const { tr } = usePortalI18n();
  const gradientId = useId();
  const score = value === null ? null : Math.min(100, Math.max(0, value));

  return (
    <div className="portal-score" style={{ "--score-color": color } as CSSProperties}>
      <div className="portal-score-dial">
        <svg viewBox="0 0 112 112" fill="none" aria-hidden="true">
          <defs>
            <linearGradient
              id={gradientId}
              x1="8"
              y1="8"
              x2="104"
              y2="104"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor={color} stopOpacity=".6" />
              <stop offset="1" stopColor={color} />
            </linearGradient>
          </defs>
          <circle className="portal-score-track" cx="56" cy="56" r="48" strokeWidth="8" />
          {score !== null && score > 0 && (
            <circle
              className="portal-score-arc"
              style={{ "--score-start": score } as CSSProperties}
              cx="56"
              cy="56"
              r="48"
              pathLength="100"
              stroke={`url(#${gradientId})`}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={`${score} 100`}
              transform="rotate(-90 56 56)"
            />
          )}
        </svg>
        <div className="portal-score-face">
          <span className="portal-score-value">
            {score === null ? "—" : score}
            {score !== null && <span className="portal-score-unit">%</span>}
          </span>
        </div>
      </div>
      <span className="portal-score-label">{tr(label)}</span>
    </div>
  );
}

function formatDate(intlLocale: string, value: string, options?: Intl.DateTimeFormatOptions) {
  return formatDisplayDate(value, intlLocale, options);
}

function attendanceScoreRecords(data: StudentPortalData) {
  return performanceAttendanceRecords(data).filter(
    (row) => cohortLearningFeatures(data, row.classId).attendance,
  );
}

function nextScheduledLesson(lessons: StudentLesson[]) {
  const now = Date.now();
  return lessons.find(
    (lesson) => lesson.status === "scheduled" && new Date(lesson.startsAt).getTime() >= now,
  );
}

function StudentOverview({
  data: portalData,
  navigate,
  status,
}: {
  status: WidgetStatus;
  data: StudentPortalData;
  navigate: (id: string) => void;
}) {
  const { tr, intlLocale, count } = usePortalI18n();
  const greeting = useLocalGreeting();

  const { user, billingVisible } = useStudentView();
  const data = studentOverviewData(portalData, user?.id ?? "");
  const nextLesson = nextScheduledLesson(data.lessons);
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
  const attendanceEnabled = data.classes.some(
    (cohort) => cohortLearningFeatures(data, cohort.id).attendance,
  );
  const scoredAttendance = attendanceScoreRecords(data);
  const attendance = scoredAttendance.length ? weightedAttendanceRate(scoredAttendance) : null;
  const { open } = usePortalLocation();
  const performanceCohorts = performanceClasses(data, user?.id ?? "").filter((cohort) =>
    data.classes.some((activeCohort) => activeCohort.id === cohort.id),
  );
  const subjectCount = new Set(
    data.classes.flatMap((cohort) => cohort.subjects.map((subject) => subject.id)),
  ).size;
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
          body={tr("Here’s everything you need for a confident week.")}
        />
        <div className="flex w-fit shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs text-slate-600">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />{" "}
          {status.ready ? (
            <>
              {count("classes", data.classes.length)} · {count("subjects", subjectCount)}
            </>
          ) : (
            tr("Learning center")
          )}
        </div>
      </div>

      <div className="student-overview-grid">
        <Tile
          status={status}
          label="Up next"
          onClick={() => navigate("attendance")}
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
                <p className="mt-2 text-sm text-slate-300">
                  {nextLesson?.className ?? tr("Your next class will appear here")}
                </p>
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
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#173c5a]">
                {tr("View schedule")} <ChevronRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </Tile>

        <StudentHomeworkWidget
          records={data.homeworkRecords}
          status={status}
          onClick={() => navigate("assignments")}
        />

        <Tile status={status} label="Attendance" onClick={() => navigate("attendance")}>
          <span className="portal-tile-icon bg-emerald-50 text-emerald-700">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <p className="mt-7 text-4xl font-light tracking-tight text-slate-900">
            {attendanceEnabled
              ? attendance === null
                ? "—"
                : `${attendance}%`
              : tr("View attendance")}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {tr(attendanceEnabled ? "Attendance rate" : "Attendance")}
          </p>
          {!attendanceEnabled ? (
            <p className="mt-5 text-xs text-slate-400">
              {tr("Attendance scores are disabled for your current cohorts.")}
            </p>
          ) : attendance === null ? (
            <p className="mt-5 text-xs text-slate-400">{tr("No attendance yet")}</p>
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

        <Tile status={status} label="Your performance" className="portal-performance-tile">
          <p className="text-sm font-semibold text-slate-800">{tr("Your performance")}</p>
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
              <p className="py-4 text-sm text-slate-500">{tr("No classes available")}</p>
            )}
          </div>
        </Tile>

        <Tile
          status={status}
          label="Announcements"
          onClick={() => navigate("announcements")}
          className="portal-support-tile"
        >
          <span className="portal-tile-icon bg-orange-50 text-orange-700">
            <Megaphone className="h-5 w-5" />
          </span>
          <div className="portal-support-copy">
            <p className="mt-5 text-sm font-semibold text-slate-800">
              {latestAnnouncement?.title ?? tr("No announcements yet")}
            </p>
            <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">
              {latestAnnouncement?.body ?? tr("New academy updates will appear here.")}
            </p>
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
            <p className="mt-4 text-xs text-slate-400">
              {!billingVisible
                ? tr("View the billing summary available to you")
                : data.courses
                  ? tr("View balances, covered tuition, and payment history")
                  : billing
                    ? tr("{value0} / lesson · {value1}% discount", {
                        value0: formatManualPrice(
                          { amount: billing.discountedLessonPrice, currency: billing.currency },
                          intlLocale,
                        ),
                        value1: billing.discountPercent,
                      })
                    : data.billings.length > 1
                      ? tr("View prices and covered lessons by class")
                      : tr("Billing terms are not configured")}
            </p>
          </div>
        </Tile>
      </div>
    </>
  );
}

function AttendanceView({ data }: { data: StudentPortalData }) {
  const { tr, intlLocale, count } = usePortalI18n();
  const { user, readOnly } = useStudentView();
  const activeClassIds = new Set(
    studentOverviewData(data, user?.id ?? "").classes.map((cohort) => cohort.id),
  );

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const lessonsById = new Map(data.lessons.map((lesson) => [lesson.id, lesson]));
  const rows = data.attendanceRecords
    .map((row) => ({
      ...row,
      lessonStatus: row.lessonStatus ?? lessonsById.get(row.lessonId)?.status,
    }))
    .filter(
      (row) =>
        row.lessonStatus !== "cancelled" && lessonsById.get(row.lessonId)?.status !== "cancelled",
    );
  const marked = rows.filter(
    (row) =>
      activeClassIds.has(row.classId) &&
      row.lessonStatus !== "cancelled" &&
      row.status &&
      Date.parse(row.startsAt) <= Date.now(),
  );
  const counts = marked.reduce<Record<AttendanceStatus, number>>(
    (acc, row) => ({ ...acc, [row.status!]: acc[row.status!] + 1 }),
    { present: 0, late: 0, absent: 0, excused: 0 },
  );
  const mix = (Object.keys(counts) as AttendanceStatus[]).map((status) => ({
    status,
    count: counts[status],
  }));
  const chartData = mix.filter((item) => item.count > 0);
  const selectedRows = selectedDate
    ? rows
        .filter((row) => localDateKey(row.startsAt) === selectedDate)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    : [];
  return (
    <>
      <Header
        eyebrow={tr("Course record")}
        title={tr("Attendance")}
        body={tr("Scheduled lessons and attendance history across every class.")}
      />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <Tile>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold">{tr("Attendance calendar")}</p>
            {!readOnly && <CalendarSubscription key={user?.id ?? "preview"} />}
          </div>
          <AttendanceCalendar
            selectedDate={selectedDate}
            onDateSelect={setSelectedDate}
            entries={rows.map((row) => ({
              date: row.startsAt,
              status:
                row.lessonStatus === "cancelled"
                  ? "cancelled"
                  : (row.status ??
                    (Date.parse(row.startsAt) > Date.now() ? "scheduled" : "neutral")),
              label: `${row.lessonTitle} · ${tr(attendanceLabel(row))}`,
            }))}
          />
        </Tile>
        <Tile>
          {selectedDate ? (
            <>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  aria-label={tr("Back to attendance mix")}
                  title={tr("Back to attendance mix")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-slate-600 transition hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div>
                  <p className="font-serif text-xl text-slate-900">
                    {tr(
                      formatDate(intlLocale, selectedDate, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      }),
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {count("lessons", selectedRows.length)}
                  </p>
                </div>
              </div>
              <div className="mt-5 divide-y divide-slate-100">
                {selectedRows.map((row) => (
                  <div
                    key={row.lessonId}
                    className="flex items-start justify-between gap-4 py-4 first:pt-1 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{row.lessonTitle}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(row.startsAt).toLocaleTimeString(intlLocale, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        <span aria-hidden="true"> · </span>
                        {row.className}
                      </p>
                    </div>
                    <span
                      className={[
                        "shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold uppercase",
                        attendanceTone(row),
                      ].join(" ")}
                    >
                      {tr(attendanceLabel(row))}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">{tr("Attendance mix")}</p>
              <p className="mt-1 text-xs text-slate-400">
                {tr("Based on")} {marked.length} {tr("marked lessons.")}
              </p>
              {chartData.length ? (
                <>
                  <StatusMixChart
                    items={mix.map((item) => ({
                      ...item,
                      label: tr(attendanceMixConfig[item.status].label),
                      color: attendanceMixConfig[item.status].color,
                    }))}
                    totalLabel={tr("Marked")}
                    ariaLabel={tr("Attendance mix: {value0}", {
                      value0: mix.map((item) => `${item.count} ${tr(item.status)}`).join(", "),
                    })}
                  />
                </>
              ) : (
                <div className="mt-6 flex min-h-52 items-center justify-center rounded-2xl bg-white/50 px-6 text-center">
                  <div>
                    <CheckCircle2 className="mx-auto h-7 w-7 text-slate-300" />
                    <p className="mt-3 text-sm font-medium text-slate-600">
                      {tr("No attendance yet")}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-400">
                      {tr("The chart will appear after a lesson is marked.")}
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </Tile>
      </div>
      <ExpandableDataSection
        title={tr("Lesson history")}
        description={tr("Attendance status by class date")}
        total={rows.length}
        initialCount={5}
        className="mt-5"
        renderContent={(visibleCount) => (
          <div>
            {rows.slice(0, visibleCount).map((row) => (
              <div
                data-record-reveal
                key={row.lessonId}
                className="grid grid-cols-[100px_1fr_auto] items-center gap-3 border-b border-slate-100 py-4 last:border-0"
              >
                <span className="text-xs text-slate-400">
                  {tr(formatDate(intlLocale, row.startsAt, { month: "short", day: "numeric" }))}
                </span>
                <span className="text-sm text-slate-700">
                  {row.className} · {row.lessonTitle}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase ${
                    row.lessonStatus === "cancelled"
                      ? "bg-slate-200 text-slate-700"
                      : row.status
                        ? statusStyle[row.status]
                        : "bg-sky-50 text-sky-700"
                  }`}
                >
                  {row.lessonStatus === "cancelled"
                    ? tr("Cancelled")
                    : (row.status ??
                      (Date.parse(row.startsAt) > Date.now() ? tr("Scheduled") : tr("Not marked")))}
                </span>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function BillingView({ data }: { data: StudentPortalData }) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = usePortalAppearance() === "glass";

  const { location, open } = usePortalLocation();
  const classId = location.cohort ?? data.billings[0]?.classId ?? "unassigned";
  const billing =
    data.billings.find((account) => (account.classId ?? "unassigned") === classId) ??
    data.billings[0];
  const payments = data.payments.filter((payment) => payment.classId === billing?.classId);
  const lessons = data.lessonCoverage.filter((lesson) => lesson.classId === billing?.classId);
  const unassigned = data.payments.filter((payment) => !payment.classId);
  const classSelector = (
    <label className={glass ? "student-heading-class" : "mb-5 block max-w-sm space-y-2 text-sm"}>
      <span>{tr("Class")}</span>
      <GlassClassSelect
        label={tr("Class")}
        value={billing ? (billing.classId ?? "unassigned") : ""}
        onValueChange={(cohort) => open({ ...location, view: "billing", cohort })}
        options={data.billings.map((account) => ({
          value: account.classId ?? "unassigned",
          label:
            account.className ??
            data.classes.find((cohort) => cohort.id === account.classId)?.name ??
            tr("Class"),
        }))}
      />
    </label>
  );
  return (
    <>
      <Header
        actions={glass ? classSelector : undefined}
        eyebrow={tr("Account")}
        title={tr("Billing & payments")}
        body={tr(
          "Funds in the same currency are shared across all your courses. Prices and coverage remain specific to each class.",
        )}
      />
      {!glass && classSelector}
      {!!unassigned.length && (
        <div className="mb-5 rounded-xl bg-amber-50 p-4 text-sm">
          <p>{tr("These payments are waiting for your administrator to assign a class:")}</p>
          {unassigned.map((payment) => (
            <p key={payment.id}>
              {formatManualPrice(payment, intlLocale)} · {payment.description}
            </p>
          ))}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <Tile className="!bg-[#183d5b] text-white lg:col-span-2">
          <p className="text-xs uppercase tracking-wider text-sky-200">{tr("Paid through")}</p>
          <p className="mt-3 font-serif text-4xl">
            {billing?.paidThrough
              ? formatDate(intlLocale, billing.paidThrough, {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })
              : tr("Not set")}
          </p>
          <p className="mt-3 text-sm text-slate-300">
            {tr("Coverage is calculated from recorded payments and your enrolled lessons.")}
          </p>
        </Tile>
        <Tile>
          <p className="text-xs text-slate-500">{tr("Current lesson price")}</p>
          <div className="mt-4">
            {billing ? (
              <TuitionPrice
                fullPrice={billing.defaultLessonPrice}
                studentPrice={billing.discountedLessonPrice}
                format={(amount) =>
                  formatManualPrice({ amount, currency: billing.currency }, intlLocale)
                }
                unit={tr("per lesson")}
              />
            ) : (
              <p className="text-4xl">—</p>
            )}
          </div>
        </Tile>
      </div>
      {billing && (
        <div className="mt-5 space-y-5">
          <BillingTotals details={{ billing, payments, lessons }} />
          <Tile>
            <h2 className="font-semibold">{tr("Lesson coverage")}</h2>
            <LessonCoverageList key={billing.classId} lessons={lessons} />
          </Tile>
        </div>
      )}
      <ExpandableDataSection
        title={tr("Payment history")}
        description={tr("Recorded tuition payments")}
        total={payments.length}
        initialCount={5}
        className="mt-5"
        renderContent={(visibleCount) => (
          <div>
            {payments.slice(0, visibleCount).map((payment) => (
              <div
                data-record-reveal
                key={payment.id}
                className="grid grid-cols-[110px_1fr_auto] items-center gap-4 border-b border-slate-100 py-4 last:border-0"
              >
                <span className="text-xs text-slate-400">
                  {tr(
                    formatDate(intlLocale, payment.paidAt, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    }),
                  )}
                </span>
                <span className="text-sm text-slate-700">{payment.description}</span>
                <span className="text-sm font-medium text-slate-900">
                  {formatManualPrice(
                    { amount: payment.amount, currency: payment.currency },
                    intlLocale,
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function StudentCertificateLink({
  children,
  className,
  "aria-label": label,
}: {
  children: ReactNode;
  className: string;
  "aria-label": string;
}) {
  const { readOnly } = useStudentView();
  return readOnly ? (
    <div className={className} aria-label={label}>
      {children}
    </div>
  ) : (
    <Link
      to="/certificates"
      search={{ tab: "certificates" }}
      className={className}
      aria-label={label}
    >
      {children}
    </Link>
  );
}

function PerformanceView({ data, onUpdated }: { data: StudentPortalData; onUpdated: () => void }) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = usePortalAppearance() === "glass";

  const { user, readOnly } = useStudentView();
  const { location, open } = usePortalLocation();
  const { refresh } = useNotifications();
  const cohorts = performanceClasses(data, user?.id ?? "");
  const selected = cohorts.find((c) => c.id === location.cohort) ?? cohorts[0];
  const score = cohortPerformance(data, selected?.id ?? "");
  const features = score.enabled;
  const scored = features.attendance || features.homework || features.classwork;
  const exams = features.exams ? data.exams.filter((exam) => exam.classId === selected?.id) : [];
  const evaluationExam =
    selected?.id === location.cohort
      ? exams.find((exam) => exam.component === location.evaluation && exam.evaluationRequired)
      : undefined;
  const closeEvaluation = () => open({ view: "performance", cohort: selected?.id });
  const unassignedCertificates = data.certificates.filter((certificate) => !certificate.classId);
  const certificates = data.certificates.filter(
    (certificate) => certificate.classId === selected?.id,
  );
  const classSelector = (
    <GlassClassSelect
      label={tr("Performance class")}
      value={selected?.id ?? ""}
      onValueChange={(cohort) => open({ view: "performance", cohort })}
      className=""
      options={cohorts.map((cohort) => ({
        value: cohort.id,
        label: `${cohort.name} · ${tr(cohort.status)}`,
      }))}
    />
  );
  return (
    <>
      <TeacherEvaluationDialog
        evaluation={
          !readOnly && evaluationExam?.component && selected && user
            ? {
                classId: selected.id,
                studentId: user.id,
                component: evaluationExam.component,
                courseName: selected.name,
              }
            : null
        }
        onClose={closeEvaluation}
        onDone={() => {
          closeEvaluation();
          onUpdated();
          void refresh();
        }}
      />
      <Header
        actions={
          glass && selected ? (
            <label className="student-heading-class">
              <span>{tr("Class")}</span>
              {classSelector}
            </label>
          ) : undefined
        }
        eyebrow={tr("Learning profile")}
        title={tr("Performance & certificates")}
        body={tr("Follow the scores and assessments enabled for each cohort.")}
      />
      {!selected ? (
        <Tile>
          <p className="text-sm text-slate-500">{tr("No classes available")}</p>
        </Tile>
      ) : (
        <>
          {!glass && (
            <Tile className="mb-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold">{tr("Choose a class")}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {tr("Scores and reports belong to the selected class.")}
                  </p>
                </div>
                {classSelector}
              </div>
            </Tile>
          )}
          <div className="grid gap-5 lg:grid-cols-[1fr_.75fr]">
            <Tile>
              <div className="flex items-center justify-between gap-4">
                <p className="text-sm font-semibold">{tr("Overall performance")}</p>
                <p className="font-serif text-4xl text-slate-900">
                  {score.overall === null ? "—" : `${score.overall}%`}
                </p>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {tr(
                  scored
                    ? "Enabled scores have equal weight within this class."
                    : "Performance scores are disabled for this cohort.",
                )}
              </p>
              <div key={selected.id} className="portal-score-group">
                {features.attendance && (
                  <CircularScore
                    value={score.attendance}
                    label={tr("Attendance")}
                    color="#52a982"
                  />
                )}
                {features.homework && (
                  <CircularScore value={score.homework} label={tr("Homework")} color="#69a3ce" />
                )}
                {features.classwork && (
                  <CircularScore value={score.classwork} label={tr("Classwork")} color="#a67bb8" />
                )}
              </div>
              {scored && score.overall === null && (
                <p className="mt-5 text-xs leading-5 text-slate-500">
                  {tr("Overall performance appears when every enabled score is available.")}
                </p>
              )}
            </Tile>
            <Tile className="bg-violet-100/60">
              <Award className="h-7 w-7 text-violet-700" />
              <p className="mt-5 text-xs uppercase tracking-wider text-violet-700">
                {tr(selected.status)}
              </p>
              <p className="mt-2 break-words font-serif text-2xl text-slate-900">{selected.name}</p>
              {selected.level && <p className="mt-2 text-sm text-slate-600">{selected.level}</p>}
              {features.classwork && (
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {tr("Published subject scores: {value0}", { value0: score.classworkCount })}
                </p>
              )}
            </Tile>
          </div>
          {features.classwork && (
            <div className="mt-5">
              <MonthlyReports
                key={selected.id}
                classId={selected.id}
                reports={data.publishedReports ?? []}
              />
            </div>
          )}
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {features.exams && (
              <Tile>
                <p className="text-sm font-semibold">{tr("Exam results")}</p>
                {exams.length ? (
                  exams.map((exam) => (
                    <div
                      key={exam.id}
                      className={`mt-4 items-center gap-3 rounded-2xl bg-white/60 p-4 ${exam.evaluationRequired ? "grid grid-cols-[20px_minmax(0,1fr)] sm:grid-cols-[20px_minmax(0,1fr)_auto]" : "flex flex-wrap"}`}
                    >
                      {exam.evaluationRequired ? (
                        <LockKeyhole className="h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
                      ) : (
                        <FileCheck2 className="h-5 w-5 text-sky-700" />
                      )}
                      <div className="flex-1">
                        <p className="text-sm font-medium">{tr(exam.title)}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{exam.className}</p>
                        {exam.evaluationRequired && (
                          <p className="mt-2 text-xs text-slate-600">
                            {tr("Complete evaluation to view result")}
                          </p>
                        )}
                      </div>
                      {exam.evaluationRequired ? (
                        <button
                          type="button"
                          disabled={readOnly}
                          title={
                            readOnly
                              ? tr("Student actions are unavailable in this read-only preview.")
                              : undefined
                          }
                          onClick={() =>
                            open({
                              view: "performance",
                              cohort: exam.classId,
                              evaluation: exam.component,
                            })
                          }
                          className="col-start-2 min-h-11 justify-self-start rounded-xl border border-sky-200 px-3 text-sm font-medium text-sky-800 disabled:cursor-not-allowed disabled:opacity-50 sm:col-start-auto"
                        >
                          {tr("Evaluate teacher")}
                        </button>
                      ) : (
                        <span className="text-lg font-semibold text-slate-800">{exam.score}%</span>
                      )}
                      {exam.fileUrl && (
                        <a
                          href={exam.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={tr("Download {value0}", { value0: tr(exam.title) })}
                        >
                          <Download className="h-4 w-4 text-slate-500" />
                        </a>
                      )}
                    </div>
                  ))
                ) : (
                  <p className="mt-5 text-sm text-slate-500">
                    {tr("No exam results recorded yet.")}
                  </p>
                )}
              </Tile>
            )}
            <StudentCertificateLink
              aria-label={tr("Certificate portal")}
              className="block rounded-[26px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-700"
            >
              <Tile className="h-full portal-card-hover">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold">{tr("Certificates")}</p>
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                </div>
                {certificates.length ? (
                  certificates.map((certificate) => (
                    <div
                      key={certificate.id}
                      className="mt-4 flex items-center gap-4 rounded-2xl bg-amber-50/80 p-4"
                    >
                      <Award className="h-5 w-5 text-amber-700" />
                      <div className="flex-1">
                        <p className="text-sm font-medium">{certificate.title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {tr("Issued")} {tr(formatDate(intlLocale, certificate.issuedAt))}
                        </p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="mt-5 text-sm text-slate-500">{tr("No certificates issued yet.")}</p>
                )}
              </Tile>
            </StudentCertificateLink>
          </div>
        </>
      )}
      {unassignedCertificates.length > 0 && (
        <StudentCertificateLink
          aria-label={tr("Certificates without a class")}
          className="mt-5 block rounded-[26px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-700"
        >
          <Tile className="portal-card-hover">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">{tr("Certificates without a class")}</p>
              <ChevronRight className="h-4 w-4 text-slate-500" />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {tr("These certificates are kept separately because they have no class assignment.")}
            </p>
            {unassignedCertificates.map((certificate) => (
              <div
                key={certificate.id}
                className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-amber-50/80 p-4"
              >
                <div>
                  <p className="text-sm font-medium">{certificate.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {tr("Issued")} {formatDate(intlLocale, certificate.issuedAt)}
                  </p>
                </div>
              </div>
            ))}
          </Tile>
        </StudentCertificateLink>
      )}
    </>
  );
}

function AnnouncementsView({
  announcements,
}: {
  announcements: StudentPortalData["announcements"];
}) {
  const { tr, intlLocale } = usePortalI18n();

  return (
    <>
      <Header
        eyebrow={tr("Stay in the loop")}
        title={tr("Announcements")}
        body={tr("Updates from your teachers and the Aura team.")}
      />
      <ExpandableDataSection
        title={tr("Updates")}
        defaultOpen
        description={tr("Messages from your teachers and Aura team")}
        total={announcements.length}
        initialCount={4}
        renderContent={(visibleCount) => (
          <div className="space-y-3 pt-2">
            {announcements.slice(0, visibleCount).map((post, index) => (
              <article
                data-record-reveal
                key={post.id}
                className="rounded-2xl border border-white bg-white/55 p-5"
              >
                <div className="flex gap-4">
                  {index === 0 ? (
                    <Megaphone className="h-5 w-5 text-orange-700" />
                  ) : (
                    <Bell className="h-5 w-5 text-sky-700" />
                  )}
                  <div>
                    <h2 className="text-sm font-semibold text-slate-800">{post.title}</h2>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{post.body}</p>
                    <p className="mt-4 text-xs font-medium text-sky-700">
                      {post.author} ·{" "}
                      {tr(
                        formatDate(intlLocale, post.createdAt, { month: "short", day: "numeric" }),
                      )}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      />
    </>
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
  const { tr } = usePortalI18n();
  const { billingVisible } = useStudentView();
  if (active === "overview")
    return (
      <StudentOverview data={data ?? emptyStudentData} navigate={onNavigate} status={status} />
    );
  if (!data) return null;
  if (active === "attendance") return <AttendanceView data={data} />;
  if (active === "billing" && !billingVisible)
    return (
      <>
        <Header
          eyebrow={tr("Your account")}
          title={tr("Billing & payments")}
          body={tr("Full billing history is only available to administrators.")}
        />
        {data.courses?.state.courses.map((course) => (
          <section key={course.id} className="portal-card mb-5 rounded-[26px] p-5">
            <h2 className="text-sm font-semibold">{course.name}</h2>
            <TeacherStudentBilling
              accounts={data.courses?.studentBilling?.filter(
                (account) => account.courseId === course.id,
              )}
            />
          </section>
        ))}
      </>
    );
  if (active === "billing")
    return data.courses ? <CourseBilling snapshot={data.courses} /> : <BillingView data={data} />;
  if (active === "performance") return <PerformanceView data={data} onUpdated={onUpdated} />;
  if (active === "assignments")
    return (
      <StudentHomeworkHistory
        records={data.homeworkRecords}
        summaryRecords={studentOverviewData(data, studentId).homeworkRecords}
      />
    );
  return <AnnouncementsView announcements={data.announcements} />;
}

export function StudentPortal() {
  const { user, demoMode } = useAuth();
  const userId = user?.id;
  const { active, setActive } = usePortalLocation();
  const { dataVersion } = useNotifications();
  const [data, setData] = useState<StudentPortalData | null>(() =>
    demoMode && user ? previewData(user.id) : null,
  );
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const studentActive = active === "schedule" ? "attendance" : active;

  useEffect(() => {
    if (active === "schedule") setActive("attendance");
  }, [active, setActive]);

  useEffect(() => {
    if (!userId || demoMode) return;
    let alive = true;
    setError("");
    Promise.all([loadStudentData(userId, true), loadCourses()])
      .then(([result, snapshot]) => {
        if (alive && result) setData(integrateStudent(result, snapshot, userId));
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
  }, [demoMode, userId, dataVersion, active, retry]);

  const widgetStatus: WidgetStatus = {
    ready: Boolean(data),
    error,
    onRetry: () => setRetry((value) => value + 1),
  };
  const content = (
    <StudentPortalContent
      data={data}
      studentId={userId ?? ""}
      active={studentActive}
      onNavigate={setActive}
      status={widgetStatus}
      onUpdated={() => setRetry((value) => value + 1)}
    />
  );

  return (
    <PortalShell active={studentActive} onNavigate={setActive} nav={studentNav}>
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
