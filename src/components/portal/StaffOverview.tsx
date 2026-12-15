import { useEffect, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Megaphone,
  Plus,
  WalletCards,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { useNotifications } from "@/context/NotificationProvider";
import { useLocalGreeting } from "@/hooks/use-local-greeting";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { latestCompletedSchoolMonth } from "@/lib/billing";
import { enrollmentStatus } from "@/lib/course-platform/admin-directory";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import { localTime } from "@/lib/course-platform/domain";
import { localDateKey, portalId } from "@/lib/course-platform/portal-adapter";
import { loadReportProgress, type ReportProgress } from "@/lib/notifications";
import {
  classScheduleSlots,
  type ClassRecord,
  type LessonAttendanceRecord,
  type MonthlyClassworkRecord,
  type StudentRecord,
} from "@/lib/portal-data";
import type { Announcement, HomeworkRecord } from "@/lib/portal-workflows";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  RetargetableAccordionContent,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { GlassButton, GlassSpinner } from "@/components/ui/portal-glass";
import { PortalErrorMessage } from "./PortalErrorMessage";
import { classesByNextLesson, PageHeader, Panel } from "./StaffPortalPrimitives";
import { useStudentGlass } from "./StudentPortalShared";
import type { WidgetStatus } from "./WidgetBoundary";

export function StaffOverview({
  role,
  status,
  students,
  classes,
  pendingPayment,
  attendanceRecords,
  classworkRecords,
  homeworkRecords,
  homeworkLoading,
  homeworkError,
  onRetryHomework,
  announcements,
  navigate,
  openClass,
  courseSnapshot,
}: {
  role: "teacher" | "admin";
  status: WidgetStatus;
  students: StudentRecord[];
  classes: ClassRecord[];
  pendingPayment: string;
  courseSnapshot?: CoursePortalSnapshot | null;
  attendanceRecords: LessonAttendanceRecord[];
  classworkRecords: MonthlyClassworkRecord[];
  homeworkRecords: HomeworkRecord[];
  homeworkLoading: boolean;
  homeworkError: string;
  onRetryHomework: () => void;
  announcements: Announcement[];
  navigate: (id: string) => void;
  openClass: (item: ClassRecord, tab?: string) => void;
}) {
  const { tr, intlLocale, count, scheduleLabel } = usePortalI18n();
  const greeting = useLocalGreeting();
  const glass = useStudentGlass();

  const { user, demoMode } = useAuth();
  const { dataVersion: reportRefresh } = useNotifications();
  const [reportRetry, setReportRetry] = useState(0);
  const [reportData, setReportData] = useState<{
    key: string | null;
    rows: ReportProgress[];
    error: string;
  }>({ key: null, rows: [], error: "" });
  const [openAttention, setOpenAttention] = useState("");
  const [attentionVisible, setAttentionVisible] = useState<Record<string, number>>({});
  const [visibleClassCount, setVisibleClassCount] = useState(4);
  const today = new Date();
  const todaysClasses = courseSnapshot
    ? courseSnapshot.state.sessions
        .filter(
          (l) =>
            l.status !== "cancelled" &&
            localDateKey(l.startsAt) === localDateKey(today.toISOString()),
        )
        .map((l) => ({
          classRecord: classes.find((c) => c.engineId === l.courseId)!,
          slot: {
            id: l.id,
            subjectId: portalId(courseSnapshot, `${l.courseId}/${l.subjectId}`),
            dayOfWeek: today.getDay(),
            startTime: new Date(l.startsAt).toLocaleTimeString(intlLocale, {
              hour: "2-digit",
              minute: "2-digit",
            }),
            durationMinutes: l.minutes,
          },
        }))
        .filter((x) => x.classRecord)
        .sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime))
    : classes
        .flatMap((classRecord) =>
          classScheduleSlots(classRecord)
            .filter((slot) => slot.dayOfWeek === today.getDay())
            .map((slot) => ({ classRecord, slot })),
        )
        .sort((a, b) => a.slot.startTime.localeCompare(b.slot.startTime));
  const evaluationMonth = latestCompletedSchoolMonth(today);
  const reportQueryKey = `${evaluationMonth}/${reportRefresh}/${reportRetry}`;
  const reportProgress = reportData.rows;
  const reportError = reportData.key === reportQueryKey ? reportData.error : "";
  const reportsReady = demoMode || (reportData.key === reportQueryKey && !reportError);
  useEffect(() => {
    if (demoMode) return;
    let alive = true;
    void loadReportProgress(evaluationMonth)
      .then((rows) => {
        if (alive) {
          setReportData({ key: reportQueryKey, rows, error: "" });
        }
      })
      .catch((error) => {
        if (alive)
          setReportData({
            key: reportQueryKey,
            rows: [],
            error: error.message ?? "Could not check evaluation progress.",
          });
      });
    return () => {
      alive = false;
    };
  }, [demoMode, evaluationMonth, reportQueryKey]);
  const relevantClasses = classesByNextLesson(classes, today);
  const recentAnnouncements = [...announcements]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3);
  const attendanceAttention = classes.flatMap((classRecord) => {
    const classRecords = attendanceRecords.filter(
      (record) =>
        record.classId === classRecord.id &&
        !record.status &&
        Date.parse(record.startsAt) + record.durationMinutes * 60_000 <= Date.now(),
    );
    return classRecords.length
      ? [
          {
            classRecord,
            count: classRecords.length,
            meta: tr("{value0} unmarked", { value0: classRecords.length }),
          },
        ]
      : [];
  });
  const performanceAttention = classes.flatMap((classRecord) => {
    const course = courseSnapshot?.state.courses.find((item) => item.id === classRecord.engineId);
    const enrollmentDay = course
      ? localTime(today.toISOString(), course.timezone).slice(0, 10)
      : "";
    const classStudents = students.filter(
      (student) =>
        student.status === "active" &&
        (courseSnapshot && classRecord.engineId
          ? courseSnapshot.state.enrollments.some((enrollment) => {
              return (
                enrollment.courseId === classRecord.engineId &&
                enrollment.studentId === student.id &&
                !!course &&
                enrollmentStatus(enrollment, enrollmentDay) === "Active"
              );
            })
          : student.cohortIds.includes(classRecord.id)),
    );
    if (!demoMode) {
      const missing = reportProgress
        .filter(
          (report) =>
            report.class_id === classRecord.id &&
            classStudents.some((student) => student.id === report.student_id),
        )
        .reduce(
          (sum, report) =>
            sum +
            report.subjects.filter((subject) => subject.can_edit && !subject.submitted).length,
          0,
        );
      return missing
        ? [{ classRecord, count: missing, meta: tr("{value0} missing", { value0: missing }) }]
        : [];
    }
    const missing = classRecord.subjects
      .filter(
        (subject) =>
          user?.role === "admin" ||
          subject.assignments.some(
            (assignment) => assignment.teacherId === user?.id && assignment.status === "active",
          ),
      )
      .flatMap((subject) =>
        classStudents.filter(
          (student) =>
            !classworkRecords.some(
              (record) =>
                record.classId === classRecord.id &&
                record.subjectId === subject.id &&
                record.studentId === student.id &&
                record.month === evaluationMonth &&
                Boolean(record.submittedAt),
            ),
        ),
      ).length;
    return missing
      ? [{ classRecord, count: missing, meta: tr("{value0} missing", { value0: missing }) }]
      : [];
  });
  const homeworkReady = !homeworkLoading && !homeworkError;
  const homeworkAttention = classes
    .filter((cohort) => cohort.status === "active")
    .flatMap((classRecord) => {
      const exceptions = homeworkRecords.filter(
        (record) =>
          record.classId === classRecord.id &&
          Date.parse(record.startsAt) <= Date.now() &&
          (record.status === "incomplete" || record.status === "poor"),
      );
      return exceptions.length
        ? [
            {
              classRecord,
              count: exceptions.length,
              meta: `${count("records", exceptions.length)} · ${tr("Not completed or needs work")}`,
            },
          ]
        : [];
    });
  const attentionItems = [
    {
      id: "attendance",
      label: tr("Attendance"),
      count: attendanceAttention.reduce((sum, item) => sum + item.count, 0),
      tone: "bg-amber-400",
      rows: attendanceAttention,
      tab: "attendance",
    },
    {
      id: "performance",
      label: tr("Performance"),
      count: performanceAttention.reduce((sum, item) => sum + item.count, 0),
      tone: "bg-violet-400",
      rows: performanceAttention,
      tab: "performance",
    },
    {
      id: "homework",
      label: tr("Homework"),
      count: homeworkAttention.reduce((sum, item) => sum + item.count, 0),
      tone: "bg-sky-400",
      rows: homeworkAttention,
      tab: "homework",
    },
  ].filter((item) => item.count > 0);
  return (
    <>
      {reportError && (
        <div
          role="status"
          className={`mb-4 flex flex-wrap items-center gap-2 text-sm text-red-700 ${
            glass ? "rounded-2xl border border-red-200/80 bg-white/90 px-4 py-3 shadow-sm" : ""
          }`}
        >
          <PortalErrorMessage error={reportError} fallback="Could not check evaluation progress." />
          {glass ? (
            <GlassButton
              type="button"
              size="sm"
              variant="glass"
              onClick={() => setReportRetry((value) => value + 1)}
            >
              {tr("Try again")}
            </GlassButton>
          ) : (
            <Button variant="ghost" onClick={() => setReportRetry((value) => value + 1)}>
              {tr("Try again")}
            </Button>
          )}
        </div>
      )}
      <PageHeader
        eyebrow={tr("{value0} workspace", { value0: role === "admin" ? "School" : "Teaching" })}
        title={tr(greeting, { value0: user?.name.split(" ")[0] })}
      />
      <div className="staff-overview-grid mb-5">
        <Panel status={status} label="Your cohorts" overview>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-800">{tr("Your cohorts")}</p>
              <p className="mt-1 text-xs text-slate-400">{tr("Nearest scheduled lessons first")}</p>
            </div>
            {glass ? (
              <GlassButton
                type="button"
                variant="glass"
                size="md"
                data-widget-open="classes"
                onClick={() => navigate(role === "admin" ? "cohorts" : "classes")}
                icon={
                  role === "admin" ? (
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  )
                }
              >
                {role === "admin" ? tr("Manage cohorts") : tr("Full schedule")}
              </GlassButton>
            ) : (
              <Button
                variant="outline"
                data-widget-open="classes"
                onClick={() => navigate(role === "admin" ? "cohorts" : "classes")}
                className="rounded-full border-white/80 bg-white/60"
              >
                {role === "admin" ? (
                  <>
                    <Plus className="mr-1 h-4 w-4" />
                    {tr("Manage cohorts")}
                  </>
                ) : (
                  <>
                    <CalendarDays className="mr-1 h-4 w-4" />
                    {tr("Full schedule")}
                  </>
                )}
              </Button>
            )}
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {relevantClasses.slice(0, visibleClassCount).map((item) => (
              <button
                type="button"
                key={item.id}
                data-widget-open={`class:${item.id}`}
                onClick={() => openClass(item)}
                className="surface-hover group flex min-w-0 items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-left transition-colors hover:border-sky-200 hover:bg-sky-50/60"
              >
                <span
                  className="h-12 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800">
                    {item.name}
                  </span>
                  <span className="mt-1 block truncate text-xs text-slate-400">
                    {scheduleLabel(item)}
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-sky-600" />
              </button>
            ))}
          </div>
          {visibleClassCount < relevantClasses.length && (
            <div className="mt-4 border-t border-slate-100 pt-4 text-center">
              {glass ? (
                <GlassButton
                  type="button"
                  variant="glass"
                  size="md"
                  onClick={() =>
                    setVisibleClassCount((value) => Math.min(value + 4, classes.length))
                  }
                  className="portal-show-more-button"
                >
                  {tr("Show {count} more", { count: relevantClasses.length - visibleClassCount })}
                </GlassButton>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setVisibleClassCount((value) => Math.min(value + 4, classes.length))
                  }
                  className="rounded-full bg-white/70"
                >
                  {tr("Show {count} more", { count: relevantClasses.length - visibleClassCount })}
                </Button>
              )}
            </div>
          )}
        </Panel>
      </div>
      <div className="staff-overview-grid grid items-start gap-5 xl:grid-cols-[1.12fr_.88fr]">
        <Panel
          status={status}
          label="Today’s teaching plan"
          overview
          className={`portal-next-lesson text-white ${glass ? "" : "!bg-[#173c5a]"}`}
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-sky-200">
                {tr("Today’s teaching plan")}
              </p>
              <h2 className="mt-3 font-serif text-3xl font-light">
                {count("lessons", todaysClasses.length)} {tr("today")}
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                {today.toLocaleDateString(intlLocale, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
            <CalendarDays className="h-6 w-6 text-sky-200" />
          </div>
          <div className="mt-7 space-y-2">
            {todaysClasses.length ? (
              todaysClasses.map(({ classRecord, slot }) => (
                <button
                  type="button"
                  key={`${classRecord.id}-${slot.id}`}
                  onClick={() => openClass(classRecord)}
                  className="group flex w-full items-center gap-4 rounded-2xl bg-white/10 p-3 text-left transition hover:bg-white/15"
                >
                  <span className="flex h-10 w-14 shrink-0 items-center justify-center rounded-xl bg-white/10 text-xs font-semibold text-white">
                    {slot.startTime}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white">
                      {classRecord.name}
                    </span>
                    <span className="mt-0.5 block text-xs text-sky-200">
                      {count("students", classRecord.studentIds.length)} · {slot.durationMinutes}{" "}
                      {tr("min")}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-sky-200 transition group-hover:translate-x-0.5" />
                </button>
              ))
            ) : (
              <div className="rounded-2xl bg-white/10 p-4 text-sm text-slate-300">
                {tr("No lessons scheduled today.")}
              </div>
            )}
          </div>
        </Panel>
        <div className="staff-overview-grid space-y-5">
          <Panel status={status} label="Needs attention" overview>
            <div className="flex items-center justify-between">
              <p className="font-sans text-sm font-semibold leading-5 text-slate-800">
                {tr("Needs attention")}
              </p>
              {attentionItems.length > 0 && (
                <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-semibold text-red-700">
                  {attentionItems.length}
                </span>
              )}
            </div>
            {attentionItems.length ? (
              <Accordion
                type="single"
                collapsible
                value={openAttention}
                onValueChange={setOpenAttention}
                className="mt-3"
              >
                {attentionItems.map((item) => (
                  <AccordionItem
                    key={item.id}
                    value={item.id}
                    className="border-slate-100 last:border-0"
                  >
                    <AccordionTrigger className="gap-3 py-3 font-sans text-sm font-medium leading-5 text-slate-700 hover:no-underline">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${item.tone}`} />
                        <span>{tr(item.label)}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          {item.count}
                        </span>
                      </span>
                    </AccordionTrigger>
                    <RetargetableAccordionContent open={openAttention === item.id}>
                      <div
                        className={`space-y-2 rounded-2xl border p-2 ${
                          glass
                            ? "border-[var(--lg-separator)] bg-[var(--lg-within)]"
                            : "border-white bg-white/55"
                        }`}
                      >
                        {item.rows.slice(0, attentionVisible[item.id] ?? 3).map((row) => (
                          <button
                            type="button"
                            key={`${item.id}-${row.classRecord.id}`}
                            onClick={() => openClass(row.classRecord, item.tab)}
                            className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                              glass
                                ? "bg-[var(--lg-field-glass)] hover:bg-[var(--lg-field-glass-active)]"
                                : "bg-white/75 hover:bg-white"
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-slate-700">
                                {row.classRecord.name}
                              </span>
                              <span className="mt-0.5 block text-[11px] text-slate-400">
                                {row.meta}
                              </span>
                            </span>
                            <span className="text-xs font-semibold text-sky-700">
                              {tr("Open →")}
                            </span>
                          </button>
                        ))}
                        {(attentionVisible[item.id] ?? 3) < item.rows.length && (
                          <button
                            type="button"
                            onClick={() =>
                              setAttentionVisible((current) => ({
                                ...current,
                                [item.id]: Math.min((current[item.id] ?? 3) + 3, item.rows.length),
                              }))
                            }
                            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl px-3 py-2 text-center text-xs font-semibold text-sky-700 transition hover:bg-white/60"
                          >
                            {tr("Show {count} more", {
                              count: item.rows.length - (attentionVisible[item.id] ?? 3),
                            })}
                          </button>
                        )}
                      </div>
                    </RetargetableAccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            ) : !reportsReady ? (
              <p role="status" className="mt-4 flex items-center gap-2.5 text-sm text-slate-600">
                {glass && !reportError && <GlassSpinner size="sm" aria-hidden="true" />}
                <span>
                  {tr(
                    reportError
                      ? "Could not check evaluation progress."
                      : "Checking evaluation progress…",
                  )}
                </span>
              </p>
            ) : !homeworkReady ? null : (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-emerald-50/80 p-4 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
                <span className="font-sans text-sm font-medium">
                  {tr("Nothing needs attention")}
                </span>
              </div>
            )}
            {homeworkLoading && (
              <p role="status" className="mt-4 flex items-center gap-2.5 text-sm text-slate-600">
                {glass ? (
                  <GlassSpinner size="sm" aria-hidden="true" />
                ) : (
                  <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                )}
                <span>{tr("Checking homework…")}</span>
              </p>
            )}
            {homeworkError && (
              <div role="status" className="mt-4 text-sm text-slate-600">
                <p>{tr("Could not check homework.")}</p>
                {glass ? (
                  <GlassButton
                    type="button"
                    variant="glass"
                    size="sm"
                    className="mt-2"
                    onClick={onRetryHomework}
                  >
                    {tr("Try again")}
                  </GlassButton>
                ) : (
                  <Button variant="ghost" size="sm" className="mt-2" onClick={onRetryHomework}>
                    {tr("Try again")}
                  </Button>
                )}
              </div>
            )}
          </Panel>
          <Panel status={status} label="Announcements" overview>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
                  <Megaphone className="h-4 w-4" />
                </span>
                <p className="text-sm font-semibold text-slate-800">{tr("Announcements")}</p>
              </div>
              <button
                type="button"
                data-widget-open="announcements"
                onClick={() => navigate("announcements")}
                className="inline-flex min-h-11 items-center rounded-xl px-2 text-xs font-semibold text-sky-700"
              >
                {tr("View all →")}
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {recentAnnouncements.length ? (
                recentAnnouncements.map((announcement) => (
                  <button
                    type="button"
                    key={announcement.id}
                    data-widget-open={`announcement:${announcement.id}`}
                    onClick={() => navigate("announcements")}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white/60 px-3 py-3 text-left transition hover:bg-white"
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${announcement.audience === "students" ? "bg-orange-400" : "bg-sky-500"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-slate-700">
                        {announcement.title}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-slate-400">
                        {announcement.audience === "students" ? tr("Students") : tr("Staff")} ·{" "}
                        {new Date(announcement.createdAt).toLocaleDateString(intlLocale, {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </span>
                  </button>
                ))
              ) : (
                <p className="rounded-2xl bg-white/60 p-4 text-xs text-slate-400">
                  {tr("No announcements yet.")}
                </p>
              )}
            </div>
          </Panel>
          <button
            type="button"
            data-widget-open="payments"
            onClick={() => navigate("payments")}
            className="block w-full text-left"
          >
            <Panel overview className="portal-card-hover">
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <WalletCards className="h-5 w-5" />
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </div>
              <p className="mt-5 text-sm font-semibold text-slate-800">
                {role === "admin" ? tr("Payments & earnings") : tr("Your lesson earnings")}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {role === "admin"
                  ? tr("Lesson earnings, adjustments, and recorded payouts")
                  : courseSnapshot
                    ? tr("View earnings, adjustments, and recorded payouts")
                    : tr("{value0} awaiting payout", { value0: pendingPayment || "—" })}
              </p>
            </Panel>
          </button>
        </div>
      </div>
    </>
  );
}
