import { GlassProgress } from "@/components/ui/portal-glass";
import { useAuth } from "@/context/AuthProvider";
import { useNotifications } from "@/context/NotificationProvider";
import { useLocalGreeting } from "@/hooks/use-local-greeting";
import { usePortalLocation, type PortalNavigationOptions } from "@/hooks/use-portal-location";
import { useStudentView } from "@/hooks/use-student-view";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { labels } from "@/lib/certificates/domain";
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
import { portalRequestError } from "@/lib/request-error";
import { dateInZone } from "@/lib/schedule";
import {
  studentAttendanceAttentionItems,
  studentAttendanceEnabled,
  studentBillingRunway,
  studentOverviewData,
  studentPendingEvaluations,
  studentUpcomingLessons,
  studentWeekStrip,
} from "@/lib/student-overview";
import { weightedAttendanceRate } from "@/lib/student-performance";
import { previewData } from "@/lib/student-portal-preview";
import type { MenuEntry } from "glisse";
import {
  Award,
  Bell,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  LockKeyhole,
  Megaphone,
  WalletCards,
} from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { PortalShell } from "./PortalShell";
import { studentNav } from "./student-navigation";
import { StudentHomeworkWidget } from "./StudentHomeworkWidget";
import {
  AttentionStatusChips,
  MetricRing,
  MiniWeekStrip,
  NextLessonTimeCard,
  PendingEvaluationNotice,
  PerformanceIconPillars,
  RollingNumber,
  RollingPercent,
  TuitionRunwayBar,
  UpcomingLessonQueue,
  type PerformancePillarItem,
} from "./StudentOverviewVisuals";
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

function formatLessonCountdown(
  startsAt: string | undefined,
  zone: string,
  tr: ReturnType<typeof usePortalI18n>["tr"],
  now = new Date(),
) {
  if (!startsAt) return tr("No class");
  const target = Date.parse(startsAt);
  if (!Number.isFinite(target)) return tr("No class");
  const diffMs = Math.max(0, target - now.getTime());
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return tr("In {value0}m", { value0: totalMinutes });
  if (hours < 24) {
    return mins === 0
      ? tr("In {value0}h", { value0: hours })
      : tr("In {value0}h {value1}m", { value0: hours, value1: mins });
  }
  const todayKey = dateInZone(now, zone);
  const targetKey = dateInZone(new Date(target), zone);
  const dayDiff = Math.round(
    (Date.parse(`${targetKey}T12:00:00Z`) - Date.parse(`${todayKey}T12:00:00Z`)) / 86_400_000,
  );
  if (dayDiff <= 1) return tr("Tomorrow");
  return tr("In {value0}d", { value0: dayDiff });
}

function authorInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function lessonCountNoun(
  count: ReturnType<typeof usePortalI18n>["count"],
  number: ReturnType<typeof usePortalI18n>["number"],
  value: number,
) {
  const formatted = count("lessons", value);
  const formattedNumber = number(value);
  return formatted.startsWith(formattedNumber)
    ? formatted.slice(formattedNumber.length)
    : ` ${formatted}`;
}

function billingPillToneClass(status: "covered" | "low" | "uncovered") {
  if (status === "covered") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200/80";
  }
  if (status === "low") {
    return "bg-amber-50 text-amber-800 border-amber-200/80";
  }
  return "bg-red-50 text-red-700 border-red-200/80";
}

function StudentOverview({
  data: portalData,
  evaluationExams,
  navigate,
  status,
}: {
  status: WidgetStatus;
  data: StudentPortalData;
  evaluationExams?: StudentPortalData["exams"];
  navigate: (id: string) => void;
}) {
  const { tr, intlLocale, count, number } = usePortalI18n();
  const greeting = useLocalGreeting();
  const glass = useStudentGlass();

  const { user, readOnly, billingVisible } = useStudentView();
  const { open } = usePortalLocation();
  const now = new Date();
  const zone = browserTimezone();
  const todayKey = dateInZone(now, zone);

  const data = studentOverviewData(portalData, user?.id ?? "", now);
  const upcomingLessons = studentUpcomingLessons(portalData, user?.id ?? "", now, 4);
  const nextLesson = upcomingLessons[0];
  const followingLessons = upcomingLessons.slice(1);
  const weekStrip = studentWeekStrip(portalData, user?.id ?? "", now, zone);
  const formatLessonTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(intlLocale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: zone,
    });
  const nextLessonTimeRange = nextLesson
    ? (() => {
        const startMs = Date.parse(nextLesson.startsAt);
        const endIso = new Date(startMs + nextLesson.durationMinutes * 60_000).toISOString();
        return `${formatLessonTime(nextLesson.startsAt)} – ${formatLessonTime(endIso)}`;
      })()
    : "";
  const nextLessonDateLabel = nextLesson
    ? new Date(nextLesson.startsAt).toLocaleDateString(intlLocale, {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: zone,
      })
    : "";
  const nextTimeLabel = nextLesson
    ? (() => {
        const lessonDate = new Date(nextLesson.startsAt);
        const lessonKey = dateInZone(lessonDate, zone);
        const dayPrefix =
          lessonKey === todayKey
            ? tr("Today")
            : lessonDate.toLocaleDateString(intlLocale, { weekday: "short", timeZone: zone });
        return `${dayPrefix} ${formatLessonTime(nextLesson.startsAt)}`;
      })()
    : "—";

  const pendingEvaluations = studentPendingEvaluations(portalData, evaluationExams);

  const sortedAnnouncements = [...data.announcements].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  const latestAnnouncement = sortedAnnouncements[0];
  const latestAnnouncementAgeMs = latestAnnouncement
    ? Math.max(0, now.getTime() - Date.parse(latestAnnouncement.createdAt))
    : Number.NaN;
  const latestAnnouncementCohort = latestAnnouncement
    ? (latestAnnouncement.className ??
      (latestAnnouncement.classId
        ? data.classes.find((cohort) => cohort.id === latestAnnouncement.classId)?.name
        : undefined))
    : undefined;

  const runwayAccounts = studentBillingRunway(data, zone, now);
  const billingSummaryStatus: "covered" | "low" | "uncovered" =
    runwayAccounts.length === 0
      ? "uncovered"
      : runwayAccounts.every((account) => account.status === "covered")
        ? "covered"
        : runwayAccounts.some((account) => account.status === "low")
          ? "low"
          : "uncovered";
  const lowestRemainingLessons = runwayAccounts
    .filter((account) => account.status === "low")
    .reduce<number>(
      (min, account) => Math.min(min, account.coveredLessons),
      Number.POSITIVE_INFINITY,
    );

  const attendanceEnabled = studentAttendanceEnabled(portalData, user?.id ?? "", now) !== false;
  const scoredAttendance = attendanceScoreRecords(data);
  const attendance = scoredAttendance.length ? weightedAttendanceRate(scoredAttendance) : null;
  const attendanceAttentionItems =
    attendanceEnabled && attendance !== null
      ? studentAttendanceAttentionItems(scoredAttendance)
      : [];
  const attendanceRingColor =
    attendance === null
      ? "#10b981"
      : attendance >= 90
        ? "#10b981"
        : attendance >= 80
          ? "#f59e0b"
          : "#ef4444";

  const performanceCohorts = performanceClasses(data, user?.id ?? "", now).filter((cohort) =>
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
          eyebrow={now.toLocaleDateString(intlLocale, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
          title={tr(greeting, { value0: user?.name.split(" ")[0] ?? "Student" })}
        />
      </div>

      {pendingEvaluations.length > 0 && (
        <PendingEvaluationNotice
          className="mb-5"
          items={pendingEvaluations.map((item) => ({
            ...item,
            label: `${item.className} · ${tr(labels[item.component])}`,
          }))}
          heading={tr("Teacher evaluation pending")}
          description={tr("Complete to unlock {value0} results", {
            value0:
              pendingEvaluations.length === 1
                ? `${pendingEvaluations[0].className} · ${tr(labels[pendingEvaluations[0].component])}`
                : Array.from(
                    new Set(pendingEvaluations.map((item) => tr(labels[item.component]))),
                  ).join(" / "),
          })}
          actionLabel={tr("Complete evaluation")}
          countBadge={
            pendingEvaluations.length > 1
              ? tr("{value0} pending", { value0: pendingEvaluations.length })
              : undefined
          }
          glass={glass}
          onSelect={(item) =>
            open({
              view: "performance",
              cohort: item.classId,
              evaluation: readOnly ? undefined : item.component,
            })
          }
        />
      )}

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
          <div className="portal-lesson-content group relative flex h-full flex-col justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/12 px-3 py-1 text-[11px] font-semibold tracking-wide text-sky-50">
                <Clock3 aria-hidden="true" className="h-3.5 w-3.5 text-sky-200" />
                {formatLessonCountdown(nextLesson?.startsAt, zone, tr, now)}
              </span>
              {nextLesson && (
                <span className="inline-flex items-center rounded-full border border-white/12 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-sky-100 tabular-nums">
                  {nextLesson.durationMinutes} {tr("min")}
                </span>
              )}
              <ChevronRight
                aria-hidden="true"
                className="ml-auto h-4 w-4 shrink-0 text-sky-200/80 transition-transform group-hover:translate-x-0.5"
              />
            </div>

            <div className="min-w-0">
              <h2 className="font-serif text-2xl font-light leading-tight text-white sm:text-3xl">
                {nextLesson?.subjectName ?? tr("No lesson scheduled")}
              </h2>
              <p className="mt-1.5 truncate text-sm text-slate-300">
                {nextLesson?.className ?? tr("Schedule will appear here")}
              </p>
            </div>

            {nextLesson && (
              <div className="flex flex-col gap-2.5">
                <NextLessonTimeCard
                  timeRange={nextLessonTimeRange}
                  dateLabel={nextLessonDateLabel}
                />
                {followingLessons.length > 0 && (
                  <UpcomingLessonQueue
                    items={followingLessons.map((lesson, idx) => {
                      const lessonDate = new Date(lesson.startsAt);
                      const lessonKey = dateInZone(lessonDate, zone);
                      const dayShort =
                        lessonKey === todayKey
                          ? tr("Today")
                          : lessonDate.toLocaleDateString(intlLocale, {
                              weekday: "short",
                              timeZone: zone,
                            });
                      return {
                        id: lesson.id,
                        subject: lesson.subjectName || lesson.title,
                        dayTimeLabel: `${dayShort} · ${formatLessonTime(lesson.startsAt)}`,
                        durationLabel: `${lesson.durationMinutes} ${tr("min")}`,
                        accentIndex: idx,
                      };
                    })}
                  />
                )}
              </div>
            )}

            <MiniWeekStrip
              className="mt-auto"
              headerLabel={tr("This week")}
              nextTimeLabel={nextTimeLabel}
              days={weekStrip.days.map((day) => ({
                key: day.dateKey,
                weekdayShort: day.weekdayDate.toLocaleDateString(intlLocale, {
                  weekday: "short",
                  timeZone: "UTC",
                }),
                dayNum: String(day.weekdayDate.getUTCDate()),
                dots: day.dots,
                isToday: day.isToday,
                isPast: day.isPast,
                isNext: day.isNext,
              }))}
            />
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
          <div className="flex h-full w-full flex-col items-start text-left">
            <div className="flex w-full items-center gap-2.5 pr-6">
              <span className="portal-tile-icon bg-emerald-50 text-emerald-700">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-800">{tr("Attendance")}</p>
                {attendanceEnabled && scoredAttendance.length > 0 && (
                  <p className="truncate text-xs text-slate-500">
                    {count("lessons", scoredAttendance.length)}
                  </p>
                )}
              </div>
            </div>

            <div className="my-4 flex w-full justify-center">
              <MetricRing
                size={84}
                strokeWidth={8}
                segments={
                  attendanceEnabled && attendance !== null
                    ? [
                        { key: "attendance", value: attendance, color: attendanceRingColor },
                        {
                          key: "remainder",
                          value: Math.max(0, 100 - attendance),
                          color: "transparent",
                        },
                      ]
                    : []
                }
                percent={attendanceEnabled ? attendance : null}
                locale={intlLocale}
                ariaLabel={
                  attendanceEnabled && attendance !== null
                    ? `${tr("Attendance")} ${attendance}%`
                    : tr("Attendance")
                }
              />
            </div>

            <AttentionStatusChips
              className="mt-auto w-full"
              state={
                !attendanceEnabled || attendance === null
                  ? "empty"
                  : attendanceAttentionItems.length === 0
                    ? "healthy"
                    : "attention"
              }
              emptyLabel={!attendanceEnabled ? tr("Schedule & log") : tr("No attendance yet")}
              healthyLabel={tr("All present")}
              items={attendanceAttentionItems.map((item) => {
                const dateLabel = formatDate(intlLocale, item.startsAt, {
                  month: "short",
                  day: "numeric",
                });
                const statusLabel = item.status === "absent" ? tr("Absent") : tr("Late");
                return {
                  id: item.lessonId,
                  dateLabel,
                  tone: item.status === "absent" ? "red" : "amber",
                  icon: item.status,
                  ariaLabel: `${statusLabel} · ${dateLabel}`,
                };
              })}
              overflowLabel={
                attendanceAttentionItems.length > 3
                  ? tr("+{value0}", { value0: attendanceAttentionItems.length - 3 })
                  : undefined
              }
            />
          </div>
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
          {performanceCohorts.length === 1 ? (
            (() => {
              const cohort = performanceCohorts[0];
              const score = cohortPerformance(data, cohort.id);
              const metrics: PerformancePillarItem[] = [
                ...(score.enabled.attendance
                  ? [
                      {
                        key: "attendance" as const,
                        label: tr("Attendance"),
                        value: score.attendance,
                        color: "#10b981",
                      },
                    ]
                  : []),
                ...(score.enabled.homework
                  ? [
                      {
                        key: "homework" as const,
                        label: tr("Homework"),
                        value: score.homework,
                        color: "#8b5cf6",
                      },
                    ]
                  : []),
                ...(score.enabled.classwork
                  ? [
                      {
                        key: "classwork" as const,
                        label: tr("Classwork"),
                        value: score.classwork,
                        color: "#0ea5e9",
                      },
                    ]
                  : []),
              ];
              return (
                <button
                  type="button"
                  data-widget-open={`performance:${cohort.id}`}
                  onClick={() => open({ view: "performance", cohort: cohort.id })}
                  className="flex h-full w-full flex-col justify-between text-left"
                >
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-800">
                      {tr("Performance")}
                    </span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4 text-slate-400" />
                  </span>
                  <div className="student-performance-single">
                    <div className="student-performance-single-meta">
                      <span className="student-performance-single-score">
                        {score.overall === null ? (
                          "—"
                        ) : (
                          <RollingPercent value={score.overall} locales={intlLocale} />
                        )}
                      </span>
                      <span className="mt-3 truncate text-xs text-slate-500">{cohort.name}</span>
                    </div>
                    {metrics.length > 0 && (
                      <PerformanceIconPillars metrics={metrics} locale={intlLocale} />
                    )}
                  </div>
                </button>
              );
            })()
          ) : (
            <>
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
              <div className="mt-3 flex flex-col gap-2.5">
                {performanceCohorts.map((cohort) => {
                  const score = cohortPerformance(data, cohort.id);
                  const metrics: PerformancePillarItem[] = [
                    ...(score.enabled.attendance
                      ? [
                          {
                            key: "attendance" as const,
                            label: tr("Attendance"),
                            value: score.attendance,
                            color: "#10b981",
                          },
                        ]
                      : []),
                    ...(score.enabled.homework
                      ? [
                          {
                            key: "homework" as const,
                            label: tr("Homework"),
                            value: score.homework,
                            color: "#8b5cf6",
                          },
                        ]
                      : []),
                    ...(score.enabled.classwork
                      ? [
                          {
                            key: "classwork" as const,
                            label: tr("Classwork"),
                            value: score.classwork,
                            color: "#0ea5e9",
                          },
                        ]
                      : []),
                  ];
                  return (
                    <button
                      key={cohort.id}
                      type="button"
                      data-widget-open={`performance:${cohort.id}`}
                      onClick={() => open({ view: "performance", cohort: cohort.id })}
                      className="student-performance-multi-row text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-slate-800">
                          {cohort.name}
                        </span>
                        <span className="mt-0.5 block text-xl font-semibold leading-tight tabular-nums text-slate-900">
                          {score.overall === null ? (
                            "—"
                          ) : (
                            <RollingPercent value={score.overall} locales={intlLocale} />
                          )}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2.5">
                        {metrics.length > 0 && (
                          <PerformanceIconPillars metrics={metrics} locale={intlLocale} compact />
                        )}
                        <ChevronRight aria-hidden="true" className="h-4 w-4 text-slate-400" />
                      </span>
                    </button>
                  );
                })}
                {!performanceCohorts.length && (
                  <p className="py-4 text-sm text-slate-500">{tr("No classes yet")}</p>
                )}
              </div>
            </>
          )}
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
          <div className="flex h-full w-full flex-col gap-3 text-left">
            <div className="flex w-full items-center gap-2.5 pr-6">
              <span className="portal-tile-icon bg-orange-50 text-orange-700">
                <Megaphone aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 truncate text-sm font-semibold text-slate-800">
                {tr("Announcements")}
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-1.5">
                {latestAnnouncement && (
                  <span className="rounded-full border border-orange-200/80 bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                    {Number.isFinite(latestAnnouncementAgeMs) &&
                    latestAnnouncementAgeMs < 48 * 3_600_000
                      ? tr("New")
                      : formatDate(intlLocale, latestAnnouncement.createdAt, {
                          month: "short",
                          day: "numeric",
                        })}
                  </span>
                )}
                {sortedAnnouncements.length > 0 && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
                    {number(sortedAnnouncements.length)}
                  </span>
                )}
              </span>
            </div>

            {latestAnnouncement ? (
              <>
                <p className="line-clamp-1 text-base font-semibold text-slate-900">
                  {latestAnnouncement.title}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-[10px] font-semibold text-orange-800"
                    >
                      {authorInitials(latestAnnouncement.author)}
                    </span>
                    <span className="truncate font-medium text-slate-700">
                      {latestAnnouncement.author}
                    </span>
                  </span>
                  {latestAnnouncementCohort && (
                    <span className="max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {latestAnnouncementCohort}
                    </span>
                  )}
                  {sortedAnnouncements.length > 1 && (
                    <span className="ml-auto shrink-0 text-[11px] font-medium text-sky-700">
                      {tr("+{value0} more", { value0: sortedAnnouncements.length - 1 })}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-auto text-sm text-slate-500">{tr("No announcements yet")}</p>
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
          <div className="flex h-full w-full flex-col gap-3 text-left">
            <div className="flex w-full items-center gap-2.5 pr-6">
              <span className="portal-tile-icon bg-sky-50 text-sky-700">
                <WalletCards aria-hidden="true" className="h-5 w-5" />
              </span>
              <span className="min-w-0 truncate text-sm font-semibold text-slate-800">
                {tr("Tuition")}
              </span>
              {!billingVisible ? (
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  <LockKeyhole aria-hidden="true" className="h-3 w-3" />
                  {tr("Admin only")}
                </span>
              ) : (
                <span
                  className={`ml-auto inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${billingPillToneClass(billingSummaryStatus)}`}
                >
                  {billingSummaryStatus === "covered"
                    ? tr("Covered")
                    : billingSummaryStatus === "low"
                      ? tr("{value0} left", { value0: lowestRemainingLessons })
                      : tr("Uncovered")}
                </span>
              )}
            </div>

            {!billingVisible ? (
              <p className="mt-auto text-sm text-slate-600">
                {tr("Full billing history is only available to administrators.")}
              </p>
            ) : runwayAccounts.length === 0 ? (
              <div className="mt-auto flex flex-col gap-2.5">
                <p className="text-sm font-medium text-slate-600">{tr("Not covered yet")}</p>
                <TuitionRunwayBar
                  capsules={Array.from({ length: 8 }, () => "uncovered")}
                  ariaLabel={tr("Not covered yet")}
                />
              </div>
            ) : (
              <div className="mt-auto flex flex-col gap-3">
                {runwayAccounts.map((account) => {
                  const coveredThroughText = account.paidThrough
                    ? `${tr("covered through")} ${formatDate(intlLocale, account.paidThrough, {
                        month: "short",
                        day: "numeric",
                      })}`
                    : tr("Not covered yet");
                  const noun = lessonCountNoun(count, number, account.coveredLessons);
                  const runwayLabel = `${account.name ? `${account.name} · ` : ""}${coveredThroughText} · ${count("lessons", account.coveredLessons)}`;
                  return (
                    <div key={account.id} className="flex flex-col gap-1.5">
                      {runwayAccounts.length > 1 && (
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="min-w-0 truncate font-medium text-slate-700">
                            {account.name ?? account.currency}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-500">
                            {account.currency}
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-medium text-slate-700">{coveredThroughText}</span>
                        <span className="font-semibold tabular-nums text-slate-900">
                          <RollingNumber value={account.coveredLessons} locales={intlLocale} />
                          {noun}
                        </span>
                      </div>
                      <TuitionRunwayBar
                        capsules={account.capsules}
                        compact={runwayAccounts.length > 1}
                        ariaLabel={runwayLabel}
                      />
                    </div>
                  );
                })}
              </div>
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
  evaluationExams,
  studentId,
  active,
  onNavigate,
  status,
  onUpdated,
}: {
  data: StudentPortalData | null;
  evaluationExams?: StudentPortalData["exams"];
  studentId: string;
  active: string;
  onNavigate: (view: string) => void;
  status: WidgetStatus;
  onUpdated: () => void;
}) {
  if (active === "overview")
    return (
      <StudentOverview
        data={data ?? emptyStudentData}
        evaluationExams={evaluationExams ?? data?.exams}
        navigate={onNavigate}
        status={status}
      />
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
  const historyData = demoMode ? data : (workspaces.get(`${userId}/history/*`) ?? null);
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
      evaluationExams={historyData?.exams ?? visibleData?.exams}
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
