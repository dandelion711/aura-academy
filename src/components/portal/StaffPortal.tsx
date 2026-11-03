import { ExamWorkspace } from "../exams/ExamWorkspace";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";
import { discountFromPrices } from "@/lib/billing";
import { loadReportProgress, type ReportProgress } from "@/lib/notifications";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { ShowInactiveToggle } from "./ShowInactiveToggle";
import { isInactiveStudent } from "@/lib/student-status";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { portalRequestError } from "@/lib/request-error";
import {
  applyCourses,
  loadCourses,
  reviewCourses,
  type CoursePortalSnapshot,
} from "@/lib/course-platform/api";
import {
  portalClasses,
  portalAttendance,
  portalId,
  localDateKey,
} from "@/lib/course-platform/portal-adapter";
import { CourseEarnings } from "./CoursePortalFinance";
import { studentBalanceTotals } from "@/lib/course-platform/student-balances";
import { currencyDigits, formatCurrencyAmount } from "@/lib/course-platform/currencies";
import { AttendanceLessonCancellation } from "./AttendanceLessonCancellation";
import { CourseLessonSchedule } from "./CourseLessonSchedule";
import { useCourseActionReview } from "./CourseActionReview";
import { isHistoricalCorrectionError } from "@/lib/course-platform/drafts";
import {
  createAttendanceSaveQueue,
  type AttendanceMark,
} from "@/lib/course-platform/attendance-save-queue";
import { CoursePlatform } from "./CoursePlatform";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { StudentView } from "./StudentView";
import { TeacherCohorts } from "./TeacherCohorts";
import { StudentLoginLinkDialog, TeacherLoginLinkDialog } from "./StudentLoginLinkDialog";
import { CohortSetup } from "./CohortSetup";
import { emptyState, execute, localTime, preview } from "@/lib/course-platform/domain";
import { enrollmentStatus } from "@/lib/course-platform/admin-directory";
import { browserTimezone } from "@/lib/course-platform/timezones";
import { courseLanguageName } from "@/lib/course-platform/languages";
import { PerformanceEditor } from "./MonthlyEvaluations";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { useLocalGreeting } from "@/hooks/use-local-greeting";
import { PortalErrorMessage } from "./PortalErrorMessage";
import { useNotifications } from "@/context/NotificationProvider";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Eye,
  BarChart3,
  Bell,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  WalletCards,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthProvider";
import {
  demoClasses,
  demoAttendanceRecords,
  demoMonthlyClasswork,
  demoStudents,
  demoTeachers,
  classScheduleSlots,
  classTeachingAssignments,
  type AttendanceStatus,
  type ClassRecord,
  type CohortSubject,
  type LessonAttendanceRecord,
  type MonthlyClassworkRecord,
  type StudentRecord,
  type TeacherRecord,
  type TeachingAssignment,
} from "@/lib/portal-data";
import {
  archiveClassSubject,
  createClassSubject,
  createClassRecord,
  createManagedAccount,
  createTeachingAssignment,
  deleteManagedAccount,
  loadStaffData,
  loadStaffHomework,
  publishAnnouncement as publishAnnouncementRecord,
  saveAttendance,
  saveMonthlyClasswork,
  saveHomeworkStatuses,
  saveStudentBilling,
  saveTeacherPaymentProfile,
  setCohortDates,
  setClassStudentMembership,
  setClassTeacherMembership,
  updateClassRecord,
  updateManagedAccount,
  updateTeachingAssignment,
  type CohortDetailsInput,
} from "@/lib/portal-api";
import {
  createHomeworkRecords,
  createLessonEarnings,
  createStudentBilling,
  createTeacherPaymentTerms,
  formatPriceTotals,
  loadAnnouncements,
  type Announcement,
  type HomeworkStatus,
  type HomeworkRecord,
  type StudentBilling,
  type StudentBillingSaveOptions,
  type TeacherPaymentTerms,
} from "@/lib/portal-workflows";
import { PortalShell, type PortalNavItem } from "./PortalShell";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { AnnouncementsWorkspace } from "./AnnouncementsWorkspace";
import { StaffHomework } from "./StaffHomework";
import { PaymentsWorkspace } from "./PaymentsWorkspace";
import { PaginatedDataSection } from "./ExpandableDataSection";
import { CohortsView, CohortWorkspace } from "./CohortWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { latestCompletedSchoolMonth } from "@/lib/billing";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  RetargetableAccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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

const AdminAnalytics = lazy(() => import("./analytics/AdminAnalytics"));

const baseNav: PortalNavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "classes", label: "Classes", icon: GraduationCap },
  { id: "attendance", label: "Attendance", icon: CheckCircle2 },
  { id: "assignments", label: "Homework", icon: BookOpenCheck },
  { id: "performance", label: "Performance", icon: BarChart3 },
  {
    id: "announcements",
    label: "Announcements",
    icon: Megaphone,
    widget: '[data-widget-open="announcements"]',
  },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "payments", label: "Payments", icon: WalletCards, widget: '[data-widget-open="payments"]' },
];

const fieldClass = "h-11 rounded-xl border-slate-200 bg-white shadow-none";

function classesByNextLesson(classes: ClassRecord[], now = new Date()) {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const nextOffset = (classRecord: ClassRecord) => {
    if (classRecord.engineId)
      return classRecord.nextLessonAt
        ? (Date.parse(classRecord.nextLessonAt) - now.getTime()) / 60000
        : Number.MAX_SAFE_INTEGER;
    const slots = classScheduleSlots(classRecord);
    if (!slots.length) return Number.MAX_SAFE_INTEGER;
    return Math.min(
      ...slots.map((slot) => {
        const [hour, minute] = slot.startTime.split(":").map(Number);
        let dayOffset = (slot.dayOfWeek - now.getDay() + 7) % 7;
        if (dayOffset === 0 && hour * 60 + minute < currentMinutes) dayOffset = 7;
        return dayOffset * 1440 + hour * 60 + minute;
      }),
    );
  };
  return [...classes].sort((a, b) => nextOffset(a) - nextOffset(b));
}

function PageHeader({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      data-motion-enter
      className="portal-page-heading mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
    >
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
          {title}
        </h1>
        {body && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{body}</p>}
      </div>
      {action}
    </div>
  );
}

function Panel({
  className = "",
  children,
  status,
  label = "Overview",
}: {
  className?: string;
  children: React.ReactNode;
  status?: WidgetStatus;
  label?: string;
}) {
  if (status)
    return (
      <WidgetBoundary
        {...status}
        label={label}
        className={`portal-card rounded-[22px] p-5 sm:p-6 ${className}`}
      >
        {children}
      </WidgetBoundary>
    );
  return (
    <div data-motion-enter className={`portal-card rounded-[22px] p-5 sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

function Overview({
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
              meta: `${count("records", exceptions.length)} · ${tr("Not completed or below expectations")}`,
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
        <div role="status" className="mb-4 text-sm text-red-700">
          <PortalErrorMessage error={reportError} fallback="Could not check evaluation progress." />
          <Button variant="ghost" onClick={() => setReportRetry((value) => value + 1)}>
            {tr("Try again")}
          </Button>
        </div>
      )}
      <PageHeader
        eyebrow={tr("{value0} workspace", { value0: role === "admin" ? "School" : "Teaching" })}
        title={tr(greeting, { value0: user?.name.split(" ")[0] })}
        body={
          role === "admin"
            ? tr("A clear view of Aura’s people, classes, and daily operations.")
            : tr("Your classes are in good shape. Here’s what needs your attention today.")
        }
      />
      <Panel status={status} label="Your classes" className="mb-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">{tr("Your classes")}</p>
            <p className="mt-1 text-xs text-slate-400">{tr("Nearest scheduled lessons first")}</p>
          </div>
          <Button
            variant="outline"
            data-widget-open="classes"
            onClick={() => navigate(role === "admin" ? "cohorts" : "classes")}
            className="rounded-full border-white/80 bg-white/60"
          >
            {role === "admin" ? (
              <>
                <Plus className="mr-1 h-4 w-4" />
                {tr("Manage classes")}
              </>
            ) : (
              <>
                <CalendarDays className="mr-1 h-4 w-4" />
                {tr("Full schedule")}
              </>
            )}
          </Button>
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
            <Button
              type="button"
              variant="outline"
              onClick={() => setVisibleClassCount((count) => Math.min(count + 4, classes.length))}
              className="rounded-full bg-white/70"
            >
              {tr("Load more ·")} {relevantClasses.length - visibleClassCount} {tr("remaining")}
            </Button>
          </div>
        )}
      </Panel>
      <div className="grid items-start gap-5 xl:grid-cols-[1.12fr_.88fr]">
        <Panel
          status={status}
          label="Today’s teaching plan"
          className="portal-next-lesson !bg-[#173c5a] text-white"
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
                {tr("No classes are scheduled today. Use the time for planning or grading.")}
              </div>
            )}
          </div>
        </Panel>
        <div className="space-y-5">
          <Panel status={status} label="Needs attention">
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
                      <div className="space-y-2 rounded-2xl border border-white bg-white/55 p-2">
                        {item.rows.slice(0, attentionVisible[item.id] ?? 3).map((row) => (
                          <button
                            type="button"
                            key={`${item.id}-${row.classRecord.id}`}
                            onClick={() => openClass(row.classRecord, item.tab)}
                            className="flex w-full items-center gap-3 rounded-xl bg-white/75 px-3 py-2.5 text-left transition hover:bg-white"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-slate-700">
                                {row.classRecord.name}
                              </span>
                              <span className="mt-0.5 block text-[10px] text-slate-400">
                                {row.meta}
                              </span>
                            </span>
                            <span className="text-[10px] font-semibold text-sky-700">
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
                            className="w-full rounded-xl px-3 py-2 text-center text-[10px] font-semibold text-sky-700 transition hover:bg-white/60"
                          >
                            {tr("Load more ·")}{" "}
                            {item.rows.length - (attentionVisible[item.id] ?? 3)}
                          </button>
                        )}
                      </div>
                    </RetargetableAccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            ) : !reportsReady ? (
              <p role="status" className="mt-4 text-sm text-slate-600">
                {tr(
                  reportError
                    ? "Could not check evaluation progress."
                    : "Checking evaluation progress…",
                )}
              </p>
            ) : !homeworkReady ? null : (
              <div className="mt-4 flex items-center gap-3 rounded-2xl bg-emerald-50/80 p-4 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
                <span className="font-sans text-sm font-medium">{tr("Everything is done")}</span>
              </div>
            )}
            {homeworkLoading && (
              <p role="status" className="mt-4 flex items-center gap-3 text-sm text-slate-600">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                {tr("Checking homework…")}
              </p>
            )}
            {homeworkError && (
              <div role="status" className="mt-4 text-sm text-slate-600">
                <p>{tr("Could not check homework.")}</p>
                <Button variant="ghost" size="sm" className="mt-2" onClick={onRetryHomework}>
                  {tr("Retry homework")}
                </Button>
              </div>
            )}
          </Panel>
          <Panel status={status} label="Announcements">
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
                className="text-[11px] font-semibold text-sky-700"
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
            <Panel className="portal-card-hover">
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                  <WalletCards className="h-5 w-5" />
                </span>
                <ChevronRight className="h-4 w-4 text-slate-300" />
              </div>
              <p className="mt-5 text-sm font-semibold">
                {role === "admin" ? tr("Payments & earnings") : tr("Your lesson earnings")}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {role === "admin"
                  ? tr("Lesson earnings, adjustments, and recorded payouts.")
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
        {
          description: initial
            ? tr("Changes are now live.")
            : tr("Login details are ready to share."),
        },
      );
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not save account")));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {initial ? (
          <Button variant="ghost" size="icon" className="rounded-xl">
            <Pencil className="h-4 w-4" />
          </Button>
        ) : (
          <Button className="rounded-full bg-[#173c5a]">
            <UserPlus className="mr-1 h-4 w-4" /> {tr("Add")} {role}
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
          <DialogDescription>
            {initial
              ? tr("Update account and profile information.")
              : tr(
                  "Create a secure login to share directly with the new {value0}. Cohort membership is managed inside each cohort.",
                  { value0: role },
                )}
          </DialogDescription>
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
            <p className="text-[11px] text-slate-400">
              {initial
                ? tr("Only enter a password when you want to replace the current one.")
                : tr("The {value0} should change this after signing in.", { value0: role })}
            </p>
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

  const [saving, setSaving] = useState(false);
  const action = active ? tr("Deactivate") : tr("Activate");

  const toggle = async () => {
    setSaving(true);
    try {
      await onToggle();
      toast.success(`${name} ${active ? "deactivated" : "activated"}`);
    } catch (error) {
      toast.error(
        tr(
          error instanceof Error
            ? error.message
            : tr("Could not {value0} account", { value0: action.toLowerCase() }),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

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

function DeleteAccountButton({
  accountRole,
  name,
  onDelete,
}: {
  accountRole: "student" | "teacher";
  name: string;
  onDelete: () => Promise<void>;
}) {
  const { tr } = usePortalI18n();

  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDeleting(true);
    try {
      await onDelete();
      setOpen(false);
      toast.success(
        tr("{value0} deleted", { value0: accountRole === "student" ? "Student" : "Teacher" }),
        {
          description: tr("{value0}'s login and account-owned records were permanently removed.", {
            value0: name,
          }),
        },
      );
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not delete account")));
    } finally {
      setDeleting(false);
    }
  };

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
            {tr("Permanently delete")} {name}?
          </AlertDialogTitle>
          <AlertDialogDescription className="leading-6">
            {accountRole === "student"
              ? tr(
                  "This removes the student's login, cohort memberships, billing, attendance, homework, and performance records.",
                )
              : tr(
                  "This removes the teacher's login, cohort memberships, and payment records. Shared lessons and announcements remain without an active author.",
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

function StudentsView({
  role,
  students,
  classes,
  courseSnapshot,
  onCreate,
  onEdit,
  onDelete,
}: {
  role: "teacher" | "admin";
  students: StudentRecord[];
  classes: ClassRecord[];
  courseSnapshot: CoursePortalSnapshot | null;
  onCreate: (value: { name: string; email: string; password: string }) => Promise<void>;
  onEdit: (
    item: StudentRecord,
    value: {
      name: string;
      email?: string;
      password?: string;
      status?: StudentRecord["status"];
    },
  ) => Promise<void>;
  onDelete: (item: StudentRecord) => Promise<void>;
}) {
  const { tr, intlLocale } = usePortalI18n();

  const [query, setQuery] = useState("");
  const [cohortId, setCohortId] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedStudent = students.find((student) => student.id === selectedId);
  usePortalDetail(
    selectedStudent ? tr("Student view · {name}", { name: selectedStudent.name }) : undefined,
    () => setSelectedId(null),
  );

  const filtered = students.filter((item) => {
    if (!showInactive && isInactiveStudent(item.status)) return false;
    const cohortNames = item.cohortIds
      .map((id) => classes.find((classRecord) => classRecord.id === id)?.name ?? "")
      .join(" ");
    if (cohortId && !item.cohortIds.includes(cohortId)) return false;
    return `${item.name} ${item.email} ${cohortNames}`.toLowerCase().includes(query.toLowerCase());
  });
  if (selectedStudent)
    return (
      <StudentView
        key={selectedStudent.id}
        student={selectedStudent}
        snapshot={courseSnapshot}
        onClose={() => setSelectedId(null)}
      />
    );
  return (
    <>
      <PageHeader
        eyebrow={tr("People")}
        title={tr(role === "teacher" ? "My students" : "Students")}
        body={
          role === "admin"
            ? tr(
                "Create login accounts and edit student information. Cohort membership is managed inside each cohort.",
              )
            : tr(
                "Find students in your cohorts and preview their learning experience. Account and enrollment changes are managed in cohort management.",
              )
        }
        action={role === "admin" ? <AccountDialog role="student" onSave={onCreate} /> : undefined}
      />
      <PaginatedDataSection
        title={tr("Student records")}
        description={tr(
          role === "teacher"
            ? "Learning profiles and student views for your cohorts"
            : "Current balance includes prepaid tuition across all cohorts in the same currency. Amounts cover priced tuition only.",
        )}
        total={filtered.length}
        initialCount={5}
        emptyLabel="No students match this search"
        controls={
          <div className="flex flex-wrap gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl bg-slate-50 px-4">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={tr(
                  role === "teacher" ? "Search your students" : "Search every student",
                )}
                placeholder={tr(
                  role === "teacher" ? "Search your students" : "Search every student",
                )}
                className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
            <select
              aria-label={tr("Filter students by cohort")}
              value={cohortId}
              onChange={(event) => setCohortId(event.target.value)}
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm sm:w-auto sm:max-w-xs"
            >
              <option value="">{tr("All cohorts")}</option>
              {classes.map((cohort) => (
                <option key={cohort.id} value={cohort.id}>
                  {cohort.name}
                </option>
              ))}
            </select>
            <ShowInactiveToggle
              records="students"
              checked={showInactive}
              onChange={setShowInactive}
            />
          </div>
        }
        renderContent={(visibleCount) => (
          <>
            <div className="overflow-x-auto">
              <table role="table" className="portal-roster-table w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <th className="pb-3">{tr("Student")}</th>
                    <th className="pb-3">{tr("Cohorts")}</th>
                    {role === "admin" && <th className="pb-3">{tr("Current balance")}</th>}
                    {role === "admin" && <th className="pb-3">{tr("Paid through")}</th>}
                    <th className="pb-3">{tr("Status")}</th>
                    <th className="pb-3 text-right">{tr("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, visibleCount).map((student) => {
                    const balances = courseSnapshot
                      ? studentBalanceTotals(courseSnapshot.balances, student.id)
                      : undefined;
                    return (
                      <tr
                        data-record-reveal
                        role="row"
                        key={student.id}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="py-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-100 text-[11px] font-semibold text-sky-700">
                              {student.name
                                .split(" ")
                                .map((word) => word[0])
                                .join("")}
                            </span>
                            <span>
                              <span className="block text-sm font-medium">{student.name}</span>
                              <span className="block text-xs text-slate-400">{student.email}</span>
                            </span>
                          </div>
                        </td>
                        <td
                          role="cell"
                          data-label={tr("Cohorts")}
                          className="py-4 text-sm text-slate-600"
                        >
                          {student.cohortIds.length
                            ? student.cohortIds
                                .map((id) => classes.find((item) => item.id === id)?.name)
                                .filter(Boolean)
                                .join(", ")
                            : tr("Unassigned")}
                        </td>
                        {role === "admin" && (
                          <td
                            role="cell"
                            data-label={tr("Current balance")}
                            className="py-4 text-sm font-semibold tabular-nums text-slate-900"
                          >
                            {balances
                              ? balances.length
                                ? balances.map((balance) => (
                                    <span key={balance.currency} className="block">
                                      {formatCurrencyAmount(
                                        balance.amount / 10 ** currencyDigits(balance.currency),
                                        balance.currency,
                                        intlLocale,
                                      )}
                                    </span>
                                  ))
                                : tr("No billing activity yet.")
                              : tr("Billing information is unavailable.")}
                          </td>
                        )}
                        {role === "admin" && (
                          <td
                            role="cell"
                            data-label={tr("Paid through")}
                            className="py-4 text-sm text-slate-600"
                          >
                            {student.paidThrough}
                          </td>
                        )}
                        <td role="cell" data-label={tr("Status")} className="py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${student.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                          >
                            {student.status === "active" ? tr("Active") : tr("Inactive")}
                          </span>
                        </td>
                        <td role="cell" data-label={tr("Actions")} className="py-4 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-11 gap-2 rounded-xl"
                              aria-label={tr("View as {name}", { name: student.name })}
                              onClick={() => setSelectedId(student.id)}
                            >
                              <Eye aria-hidden="true" className="h-4 w-4" />
                              {tr("Student view")}
                            </Button>
                            {role === "admin" && <StudentLoginLinkDialog student={student} />}
                            {role === "admin" && (
                              <AccountStatusButton
                                active={student.status === "active"}
                                name={student.name}
                                onToggle={() =>
                                  onEdit(student, {
                                    name: student.name,
                                    email: student.email,
                                    status: student.status === "active" ? "paused" : "active",
                                  })
                                }
                              />
                            )}
                            {role === "admin" && (
                              <AccountDialog
                                role="student"
                                initial={student}
                                onSave={(value) => onEdit(student, value)}
                              />
                            )}
                            {role === "admin" && (
                              <DeleteAccountButton
                                accountRole="student"
                                name={student.name}
                                onDelete={() => onDelete(student)}
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      />
    </>
  );
}

function TeachersView({
  teachers,
  classes,
  onCreate,
  onEdit,
  onDelete,
}: {
  teachers: TeacherRecord[];
  classes: ClassRecord[];
  onCreate: (value: { name: string; email: string; password: string }) => Promise<void>;
  onEdit: (
    item: TeacherRecord,
    value: {
      name: string;
      email: string;
      password?: string;
      status?: TeacherRecord["status"];
    },
  ) => Promise<void>;
  onDelete: (item: TeacherRecord) => Promise<void>;
}) {
  const { tr, count } = usePortalI18n();

  const [query, setQuery] = useState("");
  const assignmentsForTeacher = (teacherId: string) =>
    classes.flatMap((classRecord) =>
      classRecord.subjects.flatMap((subject) =>
        subject.assignments
          .filter(
            (assignment) => assignment.teacherId === teacherId && assignment.status === "active",
          )
          .map((assignment) => ({ classRecord, subject, assignment })),
      ),
    );
  const filtered = teachers.filter((teacher) => {
    const assignmentSearch = assignmentsForTeacher(teacher.id)
      .map(({ classRecord, subject }) => `${classRecord.name} ${subject.name}`)
      .join(" ");
    return `${teacher.name} ${teacher.email} ${teacher.status} ${assignmentSearch}`
      .toLowerCase()
      .includes(query.toLowerCase());
  });
  return (
    <>
      <PageHeader
        eyebrow={tr("Administration")}
        title={tr("Teachers")}
        body={tr(
          "Create teacher logins and manage accounts. Cohort and subject assignments are managed inside each cohort.",
        )}
        action={<AccountDialog role="teacher" onSave={onCreate} />}
      />
      <PaginatedDataSection
        title={tr("Teacher records")}
        description={tr("Accounts, expertise, and active class assignments")}
        total={filtered.length}
        initialCount={5}
        emptyLabel="No teachers match this search"
        controls={
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-4">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tr("Search every teacher")}
              className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </div>
        }
        renderContent={(visibleCount) => (
          <div className="grid gap-5 py-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.slice(0, visibleCount).map((teacher) => (
              <div
                data-record-reveal
                key={teacher.id}
                className="rounded-2xl border border-white bg-white/55 p-5"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 font-serif text-lg text-violet-700">
                    {teacher.name
                      .split(" ")
                      .map((word) => word[0])
                      .join("")}
                  </span>
                  <div className="flex items-center gap-1">
                    <AccountStatusButton
                      active={teacher.status === "active"}
                      name={teacher.name}
                      onToggle={() =>
                        onEdit(teacher, {
                          name: teacher.name,
                          email: teacher.email,
                          status: teacher.status === "active" ? "paused" : "active",
                        })
                      }
                    />
                    <AccountDialog
                      role="teacher"
                      initial={teacher}
                      onSave={(value) => onEdit(teacher, value)}
                    />
                    <DeleteAccountButton
                      accountRole="teacher"
                      name={teacher.name}
                      onDelete={() => onDelete(teacher)}
                    />
                  </div>
                </div>
                <h2 className="mt-5 font-serif text-xl text-slate-900">{teacher.name}</h2>
                <p className="mt-1 text-xs text-slate-400">{teacher.email}</p>
                <div className="mt-4 min-h-20 space-y-2">
                  {assignmentsForTeacher(teacher.id).length ? (
                    assignmentsForTeacher(teacher.id)
                      .slice(0, 3)
                      .map(({ classRecord, subject, assignment }) => (
                        <div key={assignment.id} className="rounded-xl bg-white/65 px-3 py-2">
                          <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            {classRecord.name}
                          </p>
                          <p className="mt-1 text-sm text-slate-700">{subject.name}</p>
                        </div>
                      ))
                  ) : (
                    <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-400">
                      {tr("No subject assignments yet")}
                    </p>
                  )}
                </div>
                <div className="mt-4">
                  <TeacherLoginLinkDialog teacher={teacher} />
                </div>
                <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
                  <span className="text-xs text-slate-500">
                    {count("classes", teacher.cohortIds.length)} ·{" "}
                    {count("subjects", assignmentsForTeacher(teacher.id).length)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase ${teacher.status === "active" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}
                  >
                    {teacher.status === "active"
                      ? tr("Active")
                      : teacher.status === "invited"
                        ? tr("Invited")
                        : tr("Inactive")}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function lessonDate(intlLocale: string, value: string) {
  return new Intl.DateTimeFormat(intlLocale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function StatusButtons({
  status,
  onChange,
  saving,
}: {
  status: AttendanceStatus | null;
  onChange: (status: AttendanceStatus) => void;
  saving: boolean;
}) {
  const { tr } = usePortalI18n();

  const options: AttendanceStatus[] = ["present", "late", "absent", "excused"];
  return (
    <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
      {options.map((option) => (
        <button
          type="button"
          key={option}
          disabled={saving}
          onClick={() => onChange(option)}
          className={`rounded-lg px-2 py-2 text-[10px] font-semibold capitalize transition-colors disabled:cursor-wait disabled:opacity-60 ${status === option ? (option === "present" ? "bg-emerald-500 text-white" : option === "late" ? "bg-amber-400 text-white" : option === "absent" ? "bg-red-500 text-white" : "bg-sky-500 text-white") : "text-slate-500"}`}
        >
          {tr(option)}
        </button>
      ))}
    </div>
  );
}

function LessonRegister({
  records,
  onSave,
  renderLessonActions,
}: {
  records: LessonAttendanceRecord[];
  onSave: (lessonId: string, studentId: string, status: AttendanceStatus) => Promise<void>;
  renderLessonActions?: (record: LessonAttendanceRecord, disabled: boolean) => ReactNode;
}) {
  const { tr, intlLocale, count } = usePortalI18n();

  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    () =>
      Object.fromEntries(
        records.filter((item) => item.status).map((item) => [item.studentId, item.status]),
      ) as Record<string, AttendanceStatus>,
  );
  const [savingStudents, setSavingStudents] = useState<Set<string>>(() => new Set());
  const selectStatus = async (record: LessonAttendanceRecord, status: AttendanceStatus) => {
    const previous = statuses[record.studentId];
    if (previous === status || savingStudents.has(record.studentId)) return;
    setStatuses((value) => ({ ...value, [record.studentId]: status }));
    setSavingStudents((value) => new Set(value).add(record.studentId));
    try {
      await onSave(record.lessonId, record.studentId, status);
      toast.success(
        tr("{value0} marked {value1}", { value0: record.studentName, value1: tr(status) }),
      );
    } catch (error) {
      setStatuses((value) => {
        if (value[record.studentId] !== status) return value;
        const next = { ...value };
        if (previous) next[record.studentId] = previous;
        else delete next[record.studentId];
        return next;
      });
      toast.error(tr(error instanceof Error ? error.message : tr("Could not save attendance")));
    } finally {
      setSavingStudents((value) => {
        const next = new Set(value);
        next.delete(record.studentId);
        return next;
      });
    }
  };
  return (
    <Panel>
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <p className="text-sm font-semibold">{records[0].lessonTitle}</p>
          <p className="mt-1 text-xs text-slate-400">
            {Date.parse(records[0].startsAt) > Date.now() ? tr("Scheduled · ") : ""}
            {tr(lessonDate(intlLocale, records[0].startsAt))} · {records[0].level} ·{" "}
            {count("students", records.length)}
          </p>
        </div>
        <p aria-live="polite" className="text-xs font-medium text-slate-400">
          {savingStudents.size ? tr("Saving…") : tr("Status changes save automatically")}
        </p>
      </div>
      {renderLessonActions?.(records[0], savingStudents.size > 0)}
      {records.map((record) => (
        <div
          key={record.studentId}
          className="flex flex-col gap-3 border-b border-slate-100 py-4 last:border-0 last:pb-0 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold">
              {record.studentName
                .split(" ")
                .map((word) => word[0])
                .join("")}
            </span>
            <div>
              <p className="text-sm font-medium">{record.studentName}</p>
              <p className="text-xs text-slate-400">
                {record.level} · {tr(lessonDate(intlLocale, record.startsAt))}
              </p>
            </div>
          </div>
          <StatusButtons
            status={statuses[record.studentId] ?? null}
            saving={savingStudents.has(record.studentId)}
            onChange={(status) => void selectStatus(record, status)}
          />
        </div>
      ))}
    </Panel>
  );
}

function AttendanceManager({
  records,
  onSave,
  renderLessonActions,
  embedded = false,
}: {
  records: LessonAttendanceRecord[];
  onSave: (lessonId: string, studentId: string, status: AttendanceStatus) => Promise<void>;
  renderLessonActions?: (record: LessonAttendanceRecord, disabled: boolean) => ReactNode;
  embedded?: boolean;
}) {
  const { tr, intlLocale } = usePortalI18n();

  const lessonGroups = useMemo(() => {
    const groups = new Map<string, LessonAttendanceRecord[]>();
    records.forEach((record) =>
      groups.set(record.lessonId, [...(groups.get(record.lessonId) ?? []), record]),
    );
    return [...groups.values()].sort(
      (a, b) => new Date(b[0].startsAt).getTime() - new Date(a[0].startsAt).getTime(),
    );
  }, [records]);
  const [selectedLesson, setSelectedLesson] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const selected = lessonGroups.find((group) => group[0].lessonId === selectedLesson);
  const selectedDayGroups = selectedDate
    ? lessonGroups.filter((group) => localDateKey(group[0].startsAt) === selectedDate)
    : [];
  return (
    <>
      {!embedded && (
        <PageHeader
          eyebrow={tr("Lesson history")}
          title={tr("Attendance")}
          body={tr("Select any lesson day to review its register and update every student.")}
        />
      )}
      {lessonGroups.length ? (
        <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
          <Panel className="h-fit">
            <div className="mb-5">
              <p className="text-sm font-semibold">{tr("Register calendar")}</p>
              <p className="mt-1 text-xs text-slate-400">
                {tr("Blue dates are scheduled lessons. Amber dates still need marking.")}
              </p>
            </div>
            <AttendanceCalendar
              mode="teacher"
              selectedDate={selectedDate}
              entries={lessonGroups.map((group) => ({
                date: group[0].startsAt,
                status:
                  Date.parse(group[0].startsAt) > Date.now()
                    ? "scheduled"
                    : group.some((item) => !item.status)
                      ? "incomplete"
                      : "complete",
                label: `${group[0].className} · ${group[0].lessonTitle}`,
              }))}
              onDateSelect={(date) => {
                const dayGroups = lessonGroups.filter(
                  (group) => localDateKey(group[0].startsAt) === date,
                );
                setSelectedDate(date);
                setSelectedLesson(dayGroups[0]?.[0].lessonId ?? "");
              }}
            />
          </Panel>
          {selected ? (
            <div className="space-y-3">
              {selectedDayGroups.length > 1 && (
                <Panel className="!p-3">
                  <div className="flex flex-wrap gap-2">
                    {selectedDayGroups.map((group) => (
                      <button
                        type="button"
                        key={group[0].lessonId}
                        onClick={() => setSelectedLesson(group[0].lessonId)}
                        className={`rounded-full px-3 py-2 text-[10px] font-semibold transition ${selectedLesson === group[0].lessonId ? "bg-[#173c5a] text-white" : "bg-slate-100 text-slate-500"}`}
                      >
                        {group[0].className} ·{" "}
                        {new Date(group[0].startsAt).toLocaleTimeString(intlLocale, {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZoneName: "short",
                        })}
                      </button>
                    ))}
                  </div>
                </Panel>
              )}
              <LessonRegister
                key={selected[0].lessonId}
                records={selected}
                onSave={onSave}
                renderLessonActions={renderLessonActions}
              />
            </div>
          ) : (
            <Panel className="flex min-h-64 items-center justify-center text-center">
              <div>
                <p className="text-sm font-semibold">{tr("Choose a lesson")}</p>
                <p className="mt-2 text-xs text-slate-400">
                  {tr("Select a date on the calendar to update attendance.")}
                </p>
              </div>
            </Panel>
          )}
        </div>
      ) : (
        <Panel>
          <p className="text-sm font-semibold">{tr("No scheduled lessons yet")}</p>
          <p className="mt-2 text-sm text-slate-500">
            {tr("Registers will appear automatically when a scheduled lesson has finished.")}
          </p>
        </Panel>
      )}
    </>
  );
}

function PerformanceWorkspace({
  classes,
  students,
  records,
  onSave,
}: {
  classes: ClassRecord[];
  students: StudentRecord[];
  records: MonthlyClassworkRecord[];
  onSave: (
    classId: string,
    subjectId: string,
    studentId: string,
    month: string,
    score: number,
    note: string,
    submit: boolean,
  ) => Promise<void>;
}) {
  const { tr } = usePortalI18n();

  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? "");
  const selectedClass =
    classes.find((classRecord) => classRecord.id === selectedClassId) ?? classes[0];
  const classStudents = selectedClass
    ? students.filter((student) => student.cohortIds.includes(selectedClass.id))
    : [];

  if (!selectedClass) {
    return (
      <Panel>
        <p className="text-sm font-semibold">{tr("No classes available")}</p>
        <p className="mt-2 text-sm text-slate-500">
          {tr("Performance records will appear after a class is assigned.")}
        </p>
      </Panel>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={tr("Academic progress")}
        title={tr("Performance")}
        body={tr(
          "Move between classes, review every student, and update monthly classwork scores from one place.",
        )}
      />
      <Panel className="mb-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold">{tr("Choose a class")}</p>
            <p className="mt-1 text-xs text-slate-400">
              {tr("Monthly evaluations for the selected class")}
            </p>
          </div>
          <Select value={selectedClass.id} onValueChange={setSelectedClassId}>
            <SelectTrigger className={`${fieldClass} w-full sm:w-72`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {classesByNextLesson(classes).map((classRecord) => (
                <SelectItem key={classRecord.id} value={classRecord.id}>
                  {classRecord.name} · {classRecord.level}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Panel>
      <PerformanceEditor
        key={selectedClass.id}
        classRecord={selectedClass}
        students={classStudents}
        records={records}
        onSave={(subjectId, studentId, month, score, note, submit) =>
          onSave(selectedClass.id, subjectId, studentId, month, score, note, submit)
        }
      />
    </>
  );
}

export function StaffPortal() {
  const { tr, intlLocale } = usePortalI18n();

  const { user, demoMode } = useAuth();
  const role = user?.role === "admin" ? "admin" : "teacher";
  const { active, setActive } = usePortalLocation();
  const { dataVersion } = useNotifications();
  const [dataRevision, setRefreshVersion] = useState(0);
  const analyticsActive = role === "admin" && active === "analytics";
  const readScope = active === "overview" || analyticsActive ? "current" : "history";
  const readKey = `${user?.id}/${role}/${readScope}`;
  const [loadedScope, setLoadedScope] = useState<string>(demoMode ? readKey : "");
  const [courseSnapshot, setCourseSnapshot] = useState<CoursePortalSnapshot | null>(null);
  const courseSnapshotRef = useRef<CoursePortalSnapshot | null>(null);
  const attendanceRevisionRef = useRef(0);
  const [loadError, setLoadError] = useState("");
  const [portalLoading, setPortalLoading] = useState(!demoMode);
  const [hasLoaded, setHasLoaded] = useState(demoMode);
  const courseReview = useCourseActionReview(
    () => setRefreshVersion((value) => value + 1),
    courseSnapshot,
  );
  const [classes, setClasses] = useState(() => (demoMode ? demoClasses : []));
  const [students, setStudents] = useState(() => (demoMode ? demoStudents : []));
  const [teachers, setTeachers] = useState(() => (demoMode ? demoTeachers : []));
  const [attendanceRecords, setAttendanceRecords] = useState(() =>
    demoMode ? demoAttendanceRecords : [],
  );
  const [monthlyClasswork, setMonthlyClasswork] = useState(() =>
    demoMode ? demoMonthlyClasswork : [],
  );
  const [homeworkRecords, setHomeworkRecords] = useState(() =>
    demoMode ? createHomeworkRecords(demoClasses, demoStudents) : [],
  );
  const [homeworkLoading, setHomeworkLoading] = useState(!demoMode);
  const [hasLoadedHomework, setHasLoadedHomework] = useState(demoMode);
  const [homeworkError, setHomeworkError] = useState("");
  const [homeworkRetry, setHomeworkRetry] = useState(0);
  const homeworkMutationRevision = useRef(0);
  const homeworkSavedMarks = useRef(
    new Map<string, { revision: number; status: HomeworkStatus }>(),
  );
  const retryHomework = () => setHomeworkRetry((value) => value + 1);
  const [announcements, setAnnouncements] = useState<Announcement[]>(() =>
    demoMode ? loadAnnouncements() : [],
  );
  const [studentBilling, setStudentBilling] = useState(() =>
    demoMode ? createStudentBilling(demoStudents) : [],
  );
  const [teacherTerms, setTeacherTerms] = useState(() =>
    demoMode ? createTeacherPaymentTerms(demoTeachers, demoClasses) : [],
  );
  const [lessonEarnings, setLessonEarnings] = useState(() =>
    demoMode
      ? createLessonEarnings(
          demoClasses,
          demoTeachers,
          createTeacherPaymentTerms(demoTeachers, demoClasses),
        )
      : [],
  );
  const [selectedClassId, setSelectedClassId] = useState(() => (demoMode ? demoClasses[0].id : ""));
  const [classTab, setClassTab] = useState("overview");
  const [demoCohortSetup, setDemoCohortSetup] = useState(false);
  const [demoCohortEditing, setDemoCohortEditing] = useState(false);
  const attendanceBatchSaveRef = useRef<(marks: AttendanceMark[]) => Promise<void>>(async () => {});
  const [enqueueAttendance] = useState(() =>
    createAttendanceSaveQueue((marks) => attendanceBatchSaveRef.current(marks)),
  );
  useEffect(() => {
    if (demoMode || analyticsActive) return;
    // Navigation uses the loaded workspace. Saves and notification/focus refreshes
    // invalidate it through dataRevision/dataVersion without refetching on every tab.
    let alive = true;
    setLoadError("");
    setPortalLoading(true);
    // Courses supply the authoritative cohorts and attendance for both staff roles.
    Promise.all([
      loadStaffData(role === "teacher", {
        courseManaged: true,
        includeHomework: false,
        scope: readScope,
      }),
      loadCourses(readScope),
    ])
      .then(([data, snapshot]) => {
        if (!alive) return;
        if (snapshot && data) {
          if (
            snapshot.state.revision < attendanceRevisionRef.current &&
            (!courseSnapshotRef.current ||
              courseSnapshotRef.current.state.revision < attendanceRevisionRef.current)
          ) {
            setRefreshVersion((value) => value + 1);
            return;
          }
          // A reload started before an attendance commit must not undo that save.
          if (
            courseSnapshotRef.current &&
            courseSnapshotRef.current.state.revision > snapshot.state.revision
          )
            snapshot = courseSnapshotRef.current;
          courseSnapshotRef.current = snapshot;
          setCourseSnapshot(snapshot);
          data.classes = portalClasses(snapshot);
          data.attendanceRecords = portalAttendance(snapshot);
          data.students = data.students.map((student) => ({
            ...student,
            cohortIds: data.classes
              .filter((c) => c.studentIds.includes(student.id))
              .map((c) => c.id),
          }));
        }
        if (!data) return;
        setClasses(data.classes);
        setStudents(data.students);
        setTeachers(data.teachers);
        setAttendanceRecords(data.attendanceRecords);
        setMonthlyClasswork(data.monthlyClasswork);
        const loadedTerms = data.teacherTerms;
        setStudentBilling(data.studentBilling);
        setTeacherTerms(loadedTerms);
        setLessonEarnings(data.lessonEarnings);
        setAnnouncements(data.announcements);
        setHasLoaded(true);
        setLoadedScope(readKey);
      })
      .catch((error) => {
        if (!alive) return;
        const failure = portalRequestError(error, "Staff portal");
        console.error("Portal data refresh failed", failure);
        setLoadError(failure.message);
      })
      .finally(() => {
        if (alive) setPortalLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [demoMode, role, user?.id, dataVersion, dataRevision, readScope, readKey, analyticsActive]);
  useEffect(() => {
    if (demoMode || analyticsActive) return;
    let alive = true;
    const startedBeforeRevision = homeworkMutationRevision.current;
    setHomeworkLoading(true);
    setHomeworkError("");
    void loadStaffHomework(readScope)
      .then((records) => {
        if (!alive) return;
        setHomeworkRecords(
          records.map((record) => {
            const saved = homeworkSavedMarks.current.get(record.id);
            return saved && saved.revision > startedBeforeRevision
              ? { ...record, status: saved.status }
              : record;
          }),
        );
        setHasLoadedHomework(true);
      })
      .catch((error) => {
        if (alive) setHomeworkError(portalRequestError(error, "Homework").message);
      })
      .finally(() => {
        if (alive) setHomeworkLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [demoMode, role, user?.id, dataVersion, dataRevision, homeworkRetry, readScope, analyticsActive]);
  // Reconcile independently loaded history with the latest cohort snapshot.
  // Cancellations/enrollment changes must take effect even if homework is late.
  const workspaceHomework = useMemo(() => {
    if (demoMode || !courseSnapshot) return homeworkRecords;
    const eligible = new Set(
      attendanceRecords.map((record) => `${record.lessonId}/${record.studentId}`),
    );
    return homeworkRecords.filter((record) =>
      eligible.has(`${record.lessonId}/${record.studentId}`),
    );
  }, [demoMode, courseSnapshot, attendanceRecords, homeworkRecords]);
  useEffect(() => {
    if (!demoMode) return;
    const generated = createHomeworkRecords(classes, students);
    setHomeworkRecords((current) =>
      generated.map((record) => current.find((item) => item.id === record.id) ?? record),
    );
  }, [classes, demoMode, students]);
  const nav = useMemo(
    () =>
      role === "admin"
        ? [
            baseNav[0],
            { id: "analytics", label: "Analytics", icon: BarChart3 },
            baseNav[1],
            { id: "students", label: tr("Students"), icon: Users },
            { id: "teachers", label: tr("Teachers"), icon: ShieldCheck },
            {
              id: "live-exams",
              label: intlLocale.startsWith("ru") ? "Экзамены" : "Exams",
              icon: CalendarDays,
            },
            ...baseNav.slice(2),
            {
              id: "cohorts",
              label: tr("Cohort management"),
              icon: Settings2,
              widget: '[data-widget-open="classes"]',
            },
          ]
        : [
            baseNav[0],
            { ...baseNav[1], widget: '[data-widget-open="classes"]' },
            { id: "students", label: tr("My students"), icon: Users },
            {
              id: "live-exams",
              label: intlLocale.startsWith("ru") ? "Экзамены" : "Exams",
              icon: CalendarDays,
            },
            ...baseNav.slice(2),
            { id: "cohorts", label: tr("My cohorts"), icon: Settings2 },
          ],
    [role, tr, intlLocale],
  );
  const visibleClasses = useMemo(() => {
    if (role === "admin" || (!demoMode && courseSnapshot)) return classes;
    const teacher = teachers.find((item) => item.id === user?.id || item.name === user?.name);
    return teacher ? classes.filter((item) => item.teacherIds.includes(teacher.id)) : [];
  }, [classes, role, teachers, user?.id, user?.name, demoMode, courseSnapshot]);
  const visibleClassIds = useMemo(
    () => new Set(visibleClasses.map((item) => item.id)),
    [visibleClasses],
  );
  const visibleStudents = useMemo(
    () =>
      role === "admin"
        ? students
        : students
            .filter((item) => item.cohortIds.some((id) => visibleClassIds.has(id)))
            .map((item) => ({
              ...item,
              cohortIds: item.cohortIds.filter((id) => visibleClassIds.has(id)),
            })),
    [role, students, visibleClassIds],
  );
  const visibleAttendanceRecords = useMemo(
    () =>
      attendanceRecords.filter(
        (item) =>
          item.lessonStatus !== "cancelled" &&
          (role === "admin" || visibleClassIds.has(item.classId)),
      ),
    [attendanceRecords, role, visibleClassIds],
  );
  const createClass = async (value: CohortDetailsInput) => {
    const result = await createClassRecord(value);
    const created: ClassRecord = {
      ...value,
      id: result.id,
      studentIds: [],
      teacherIds: [],
      subjects: [],
    };
    setClasses((items) => [...items, created]);
    setSelectedClassId(result.id);
    setClassTab("overview");
    setDemoCohortEditing(true);
    setActive("cohorts");
  };
  const editClass = async (item: ClassRecord, value: CohortDetailsInput) => {
    await updateClassRecord(item.id, value);
    setClasses((items) =>
      items.map((current) => (current.id === item.id ? { ...current, ...value } : current)),
    );
  };
  const openClass = (item: ClassRecord, tab = "overview") => {
    setSelectedClassId(item.id);
    setClassTab(tab);
    setActive("class");
  };
  const setCohortStudent = async (classId: string, studentId: string, active: boolean) => {
    await setClassStudentMembership(classId, studentId, active);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              studentIds: active
                ? [...new Set([...item.studentIds, studentId])]
                : item.studentIds.filter((id) => id !== studentId),
            }
          : item,
      ),
    );
    setStudents((items) =>
      items.map((item) =>
        item.id === studentId
          ? {
              ...item,
              cohortIds: active
                ? [...new Set([...item.cohortIds, classId])]
                : item.cohortIds.filter((id) => id !== classId),
            }
          : item,
      ),
    );
  };
  const setCohortTeacher = async (classId: string, teacherId: string, active: boolean) => {
    await setClassTeacherMembership(classId, teacherId, active);
    const classRecord = classes.find((item) => item.id === classId);
    if (!active && classRecord) {
      const assignments = classTeachingAssignments(classRecord).filter(
        (assignment) => assignment.teacherId === teacherId && assignment.status === "active",
      );
      await Promise.all(
        assignments.map((assignment) =>
          updateTeachingAssignment({ ...assignment, status: "inactive" }),
        ),
      );
    }
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              teacherIds: active
                ? [...new Set([...item.teacherIds, teacherId])]
                : item.teacherIds.filter((id) => id !== teacherId),
              subjects: active
                ? item.subjects
                : item.subjects.map((subject) => ({
                    ...subject,
                    assignments: subject.assignments.map((assignment) =>
                      assignment.teacherId === teacherId
                        ? { ...assignment, status: "inactive" }
                        : assignment,
                    ),
                  })),
            }
          : item,
      ),
    );
    setTeachers((items) =>
      items.map((item) => {
        if (item.id !== teacherId) return item;
        const cohortIds = active
          ? [...new Set([...item.cohortIds, classId])]
          : item.cohortIds.filter((id) => id !== classId);
        return { ...item, cohortIds, classCount: cohortIds.length };
      }),
    );
    if (active) {
      setTeacherTerms((items) =>
        items.map((terms) =>
          terms.teacherId === teacherId
            ? {
                ...terms,
                cohortRates: {
                  ...terms.cohortRates,
                  [classId]: terms.cohortRates[classId] ?? { amount: 0, currency: "USD" },
                },
              }
            : terms,
        ),
      );
    }
  };
  const addCohortSubject = async (classId: string, subject: CohortSubject) => {
    await createClassSubject(classId, subject);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId ? { ...item, subjects: [...item.subjects, subject] } : item,
      ),
    );
  };
  const removeCohortSubject = async (classId: string, subjectId: string) => {
    await archiveClassSubject(subjectId);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? { ...item, subjects: item.subjects.filter((subject) => subject.id !== subjectId) }
          : item,
      ),
    );
    toast.success(tr("Subject removed from the active cohort plan"));
  };
  const addCohortAssignment = async (
    classId: string,
    subjectId: string,
    assignment: TeachingAssignment,
  ) => {
    await createTeachingAssignment(subjectId, assignment);
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? { ...subject, assignments: [...subject.assignments, assignment] }
                  : subject,
              ),
            }
          : item,
      ),
    );
  };
  const removeCohortAssignment = async (
    classId: string,
    subjectId: string,
    assignment: TeachingAssignment,
  ) => {
    await updateTeachingAssignment({ ...assignment, status: "inactive" });
    setClasses((items) =>
      items.map((item) =>
        item.id === classId
          ? {
              ...item,
              subjects: item.subjects.map((subject) =>
                subject.id === subjectId
                  ? {
                      ...subject,
                      assignments: subject.assignments.map((current) =>
                        current.id === assignment.id ? { ...current, status: "inactive" } : current,
                      ),
                    }
                  : subject,
              ),
            }
          : item,
      ),
    );
    toast.success(tr("Teaching assignment ended; its history is preserved"));
  };
  attendanceBatchSaveRef.current = async (marks) => {
    const { lessonId } = marks[0];
    const record = attendanceRecords.find((item) => item.lessonId === lessonId);
    const classRecord = classes.find((item) => item.id === record?.classId);
    if (classRecord?.engineId) {
      // Preview/apply already load authoritative state on the server. The local
      // snapshot is only needed to resolve stable lesson/course identities.
      const snapshot = courseSnapshotRef.current;
      if (!snapshot) throw new Error(tr("Refresh the portal to reload this lesson"));
      const lesson = snapshot.state.sessions.find(
        (item) =>
          item.courseId === classRecord.engineId && snapshot.identities[item.id] === lessonId,
      );
      if (!lesson) throw new Error(tr("Refresh the portal to reload this lesson"));
      let commands = marks.map(({ studentId, status }) => ({
        id: crypto.randomUUID(),
        type: "session.attendance",
        courseId: lesson.courseId,
        reason: `${students.find((student) => student.id === studentId)?.name ?? "Student"}: ${status}`,
        data: {
          id: lesson.id,
          studentId,
          status,
          ...(lesson.startsAt <= new Date().toISOString() ? { historical: true } : {}),
        },
      }));
      let review;
      try {
        review = await reviewCourses(commands);
      } catch (error) {
        if (
          commands.every((command) => command.data.historical) ||
          !isHistoricalCorrectionError(error)
        )
          throw error;
        commands = commands.map((command) => ({
          ...command,
          data: { ...command.data, historical: true },
        }));
        review = await reviewCourses(commands);
      }
      const result = await applyCourses(commands, review.token, false);
      attendanceRevisionRef.current = Math.max(
        attendanceRevisionRef.current,
        result.state.revision,
      );
      const nextSnapshot = { ...snapshot, state: result.state, balances: result.balances };
      // Concurrent course changes can introduce identities absent from the
      // cached snapshot. Reload those mappings only when they are needed.
      if (
        result.state.courses.some(
          (course) =>
            !snapshot.identities[course.id] ||
            course.subjects.some((subject) => !snapshot.identities[`${course.id}/${subject.id}`]),
        ) ||
        result.state.sessions.some((session) => !snapshot.identities[session.id])
      ) {
        // The save succeeded. Refresh new mappings in the background so a
        // failed refresh cannot incorrectly roll back the saved mark in the UI.
        setRefreshVersion((value) => value + 1);
        const savedLesson = result.state.sessions.find((session) => session.id === lesson.id)!;
        setAttendanceRecords((records) =>
          records.map((record) =>
            record.lessonId === lessonId
              ? {
                  ...record,
                  status: savedLesson.attendance?.[record.studentId]?.status ?? null,
                  lessonStatus: savedLesson.status === "delivered" ? "completed" : "scheduled",
                }
              : record,
          ),
        );
        return;
      }
      if (
        !courseSnapshotRef.current ||
        nextSnapshot.state.revision >= courseSnapshotRef.current.state.revision
      )
        courseSnapshotRef.current = nextSnapshot;
      const latestSnapshot = courseSnapshotRef.current;
      setCourseSnapshot(latestSnapshot);
      setClasses(portalClasses(latestSnapshot));
      setAttendanceRecords(portalAttendance(latestSnapshot));
      return;
    }
    const statuses = Object.fromEntries(marks.map((mark) => [mark.studentId, mark.status]));
    await saveAttendance(lessonId, statuses, user!.id);
    // Legacy cohorts do not return financial state with their attendance write.
    if (!demoMode) setRefreshVersion((value) => value + 1);
    setAttendanceRecords((records) =>
      records.map((record) =>
        record.lessonId === lessonId && statuses[record.studentId]
          ? { ...record, status: statuses[record.studentId] }
          : record,
      ),
    );
  };
  const renderAttendanceLessonActions = (record: LessonAttendanceRecord, disabled: boolean) => {
    const cohort = visibleClasses.find((item) => item.id === record.classId);
    if (demoMode || !cohort) return null;
    return (
      <AttendanceLessonCancellation
        key={record.lessonId}
        record={record}
        cohort={cohort}
        teachers={teachers}
        snapshot={courseSnapshot}
        canManage={role === "admin"}
        disabled={disabled}
        onReview={courseReview.run}
        onSaved={() => setRefreshVersion((value) => value + 1)}
      />
    );
  };
  const saveLessonAttendance = (lessonId: string, studentId: string, status: AttendanceStatus) =>
    enqueueAttendance({ lessonId, studentId, status });
  const saveClassworkScore = async (
    classId: string,
    subjectId: string,
    studentId: string,
    month: string,
    score: number,
    note: string,
    submit: boolean,
  ) => {
    await saveMonthlyClasswork(classId, subjectId, studentId, month, score, user!.id, note, submit);
    setMonthlyClasswork((records) => [
      ...records.filter(
        (record) =>
          !(
            record.classId === classId &&
            record.subjectId === subjectId &&
            record.studentId === studentId &&
            record.month === month
          ),
      ),
      {
        classId,
        subjectId,
        studentId,
        month,
        score,
        note,
        submittedAt: submit ? new Date().toISOString() : null,
      },
    ]);
  };
  const createStudent = async (value: { name: string; email: string; password: string }) => {
    const result = await createManagedAccount({
      role: "student",
      fullName: value.name,
      email: value.email,
      password: value.password,
    });
    setStudents((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        cohortIds: [],
        level: "—",
        paidThrough: tr("Not set"),
        status: "active",
      },
    ]);
    setStudentBilling((items) => [
      ...items,
      {
        studentId: result.id,
        defaultLessonPrice: 0,
        discountedLessonPrice: 0,
        currency: "USD",
        discountPercent: 0,
        paidThrough: "",
        status: "not_set",
      },
    ]);
  };
  const createTeacher = async (value: { name: string; email: string; password: string }) => {
    const result = await createManagedAccount({
      role: "teacher",
      fullName: value.name,
      email: value.email,
      password: value.password,
    });
    setTeachers((items) => [
      ...items,
      {
        id: result.id,
        name: value.name,
        email: value.email,
        cohortIds: [],
        classCount: 0,
        status: "active",
      },
    ]);
    setTeacherTerms((items) => [
      ...items,
      {
        teacherId: result.id,
        cohortRates: {},
        nextPayDate: "2026-09-30",
        status: "active",
      },
    ]);
  };
  const editStudent = async (
    item: StudentRecord,
    value: {
      name: string;
      email?: string;
      password?: string;
      status?: StudentRecord["status"];
    },
  ) => {
    const email = value.email ?? item.email;
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email,
      password: value.password || undefined,
      status: value.status ?? item.status,
    });
    setStudents((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email,
              status: value.status ?? current.status,
            }
          : current,
      ),
    );
  };
  const editTeacher = async (
    item: TeacherRecord,
    value: {
      name: string;
      email: string;
      password?: string;
      status?: TeacherRecord["status"];
    },
  ) => {
    await updateManagedAccount(item.id, {
      fullName: value.name,
      email: value.email,
      password: value.password || undefined,
      status: value.status ?? item.status,
    });
    setTeachers((items) =>
      items.map((current) =>
        current.id === item.id
          ? {
              ...current,
              name: value.name,
              email: value.email,
              status: value.status ?? current.status,
            }
          : current,
      ),
    );
    if (value.status) {
      setTeacherTerms((items) =>
        items.map((terms) =>
          terms.teacherId === item.id
            ? { ...terms, status: value.status === "active" ? "active" : "on_hold" }
            : terms,
        ),
      );
    }
  };
  const deleteStudent = async (item: StudentRecord) => {
    await deleteManagedAccount(item.id);
    setStudents((items) => items.filter((student) => student.id !== item.id));
    setClasses((items) =>
      items.map((classRecord) => ({
        ...classRecord,
        studentIds: classRecord.studentIds.filter((studentId) => studentId !== item.id),
      })),
    );
    setStudentBilling((items) => items.filter((account) => account.studentId !== item.id));
    setAttendanceRecords((items) => items.filter((record) => record.studentId !== item.id));
    setMonthlyClasswork((items) => items.filter((record) => record.studentId !== item.id));
    setHomeworkRecords((items) => items.filter((record) => record.studentId !== item.id));
  };
  const deleteTeacher = async (item: TeacherRecord) => {
    await deleteManagedAccount(item.id);
    const deletedAssignmentIds = new Set(
      classes.flatMap((classRecord) =>
        classRecord.subjects.flatMap((subject) =>
          subject.assignments
            .filter((assignment) => assignment.teacherId === item.id)
            .map((assignment) => assignment.id),
        ),
      ),
    );
    setTeachers((items) => items.filter((teacher) => teacher.id !== item.id));
    setClasses((items) =>
      items.map((classRecord) => ({
        ...classRecord,
        teacherIds: classRecord.teacherIds.filter((teacherId) => teacherId !== item.id),
        subjects: classRecord.subjects.map((subject) => ({
          ...subject,
          assignments: subject.assignments.filter((assignment) => assignment.teacherId !== item.id),
          scheduleSlots: subject.scheduleSlots.map((slot) =>
            slot.teachingAssignmentId && deletedAssignmentIds.has(slot.teachingAssignmentId)
              ? { ...slot, teachingAssignmentId: undefined }
              : slot,
          ),
        })),
      })),
    );
    setTeacherTerms((items) => items.filter((terms) => terms.teacherId !== item.id));
    setLessonEarnings((items) => items.filter((earning) => earning.teacherId !== item.id));
  };
  const changeHomework = async (recordIds: string[], status: HomeworkStatus) => {
    const targets = new Set(recordIds);
    const changedRecords = homeworkRecords
      .filter((record) => targets.has(record.id))
      .map((record) => ({ ...record, status }));
    await saveHomeworkStatuses(changedRecords, user!.id);
    const revision = ++homeworkMutationRevision.current;
    for (const record of changedRecords)
      homeworkSavedMarks.current.set(record.id, { revision, status });
    setHomeworkRecords((records) =>
      records.map((record) => (targets.has(record.id) ? { ...record, status } : record)),
    );
  };
  const publishAnnouncement = async (announcement: Announcement) => {
    await publishAnnouncementRecord(announcement, user!.id);
    setAnnouncements((items) => [announcement, ...items]);
  };
  const updateTeacherTerms = async (nextTerms: TeacherPaymentTerms) => {
    await saveTeacherPaymentProfile(nextTerms);
    setRefreshVersion((value) => value + 1);
    setTeacherTerms((items) =>
      items.map((item) => (item.teacherId === nextTerms.teacherId ? nextTerms : item)),
    );
    setLessonEarnings((items) =>
      items.map((item) =>
        item.teacherId === nextTerms.teacherId && item.status === "scheduled"
          ? {
              ...item,
              amount:
                Math.round(
                  (nextTerms.cohortRates[item.classId]?.amount ?? 0) *
                    (item.durationMinutes / 60) *
                    100,
                ) / 100,
              currency: nextTerms.cohortRates[item.classId]?.currency ?? item.currency,
            }
          : item,
      ),
    );
  };
  const updateStudentBilling = async (
    nextBilling: StudentBilling,
    options?: StudentBillingSaveOptions,
  ) => {
    nextBilling = await saveStudentBilling(nextBilling, options);
    setRefreshVersion((value) => value + 1);
    setStudentBilling((items) =>
      items.map((item) =>
        item.studentId === nextBilling.studentId && item.classId === nextBilling.classId
          ? nextBilling
          : item,
      ),
    );
    setStudents((items) =>
      items.map((item) =>
        item.id === nextBilling.studentId
          ? {
              ...item,
              paidThrough: item.cohortIds.length > 1 ? tr("By cohort") : nextBilling.paidThrough,
            }
          : item,
      ),
    );
  };
  const selectedClass =
    visibleClasses.find((item) => item.id === selectedClassId) ?? visibleClasses[0];
  const retryWorkspace = () => setRefreshVersion((value) => value + 1);
  const workspaceStatus: WidgetStatus = {
    ready: hasLoaded && (demoMode || loadedScope === readKey),
    error: portalLoading ? undefined : loadError,
    onRetry: retryWorkspace,
  };
  const content = analyticsActive ? (
    <Suspense fallback={<div role="status" className="p-6 text-sm text-slate-600">Opening analytics…</div>}>
      <AdminAnalytics key={user?.id} demoMode={demoMode} onNavigate={setActive} />
    </Suspense>
  ) : demoMode && active === "cohorts" && demoCohortSetup && role === "admin" ? (
      <CohortSetup
        students={students}
        teachers={teachers}
        timezone={browserTimezone()}
        onClose={() => setDemoCohortSetup(false)}
        onAccountCreated={(person) =>
          setStudents((items) => [
            ...items,
            {
              id: person.id,
              name: person.name,
              email: person.email ?? "",
              status: "active",
              cohortIds: [],
              level: "—",
              paidThrough: "Not set",
            },
          ])
        }
        onReview={async (commands) => {
          const { next: _next, ...review } = preview(
            emptyState(),
            commands,
            { id: user!.id, role: "admin", active: true },
            new Date().toISOString(),
          );
          return { ...review, token: "preview-only" };
        }}
        onSave={async (commands, review, _acknowledged, draft) => {
          const state = execute(
            emptyState(),
            commands,
            { id: user!.id, role: "admin", active: true },
            review.at,
            0,
          );
          const course = state.courses[0];
          const created: ClassRecord = {
            id: course.id,
            name: course.name,
            term: "",
            startsOn: course.start,
            endsOn: course.end ?? "",
            status: course.status,
            language: courseLanguageName(course.languageCode),
            level: course.level ?? "",
            color: course.color ?? "#74a9d8",
            studentIds: draft.students.map((student) => student.id),
            teacherIds: [...new Set(draft.timetables.flatMap((t) => t.teachers))],
            hasSchedulePlan: state.plans.length > 0,
            subjects: course.subjects.map((subject) => ({
              ...subject,
              color: course.color ?? "#74a9d8",
              assignments: [
                ...new Set(
                  state.plans.filter((p) => p.subjectId === subject.id).flatMap((p) => p.teachers),
                ),
              ].map((id) => ({
                id: `${subject.id}/${id}`,
                teacherId: id,
                hourlyRate: Number(draft.rates[id]?.amount || 0),
                status: "active" as const,
              })),
              scheduleSlots: state.plans
                .filter((p) => p.subjectId === subject.id)
                .flatMap((p) =>
                  p.days.map((day) => ({
                    id: `${p.id}/${day}`,
                    subjectId: subject.id,
                    dayOfWeek: day,
                    startTime: p.time,
                    durationMinutes: p.minutes,
                    timezone: p.timezone,
                    repeatWeeks: p.every,
                  })),
                ),
            })),
          };
          setClasses((items) => [...items, created]);
          setStudents((items) =>
            items.map((item) =>
              draft.students.some((s) => s.id === item.id)
                ? {
                    ...item,
                    cohortIds: [...item.cohortIds, course.id],
                    level: course.level || item.level,
                  }
                : item,
            ),
          );
          setTeachers((items) =>
            items.map((item) =>
              created.teacherIds.includes(item.id)
                ? {
                    ...item,
                    cohortIds: [...item.cohortIds, course.id],
                    classCount: item.classCount + 1,
                  }
                : item,
            ),
          );
          setStudentBilling((items) => [
            ...items,
            ...draft.students.map((student) => {
              const price = Number(student.amount.trim() || draft.amount);
              const balance = review.after.find(
                (a) => a.studentId === student.id && a.courseId === course.id,
              );
              return {
                classId: course.id,
                className: course.name,
                studentId: student.id,
                defaultLessonPrice: Number(draft.amount),
                discountedLessonPrice: price,
                discountPercent: discountFromPrices(Number(draft.amount), price),
                currency: draft.currency,
                paidThrough: balance?.paidThrough ?? "",
                status: balance?.status ?? "not_set",
              };
            }),
          ]);
          const identities = Object.fromEntries(
            [
              course.id,
              ...course.subjects.map((s) => `${course.id}/${s.id}`),
              ...state.sessions.map((s) => s.id),
            ].map((id) => [id, id]),
          );
          setAttendanceRecords((items) => [
            ...items,
            ...portalAttendance({
              state,
              balances: review.after,
              now: review.at,
              identities,
              people: draft.students.map((s) => ({ ...s, role: "student" })),
            }),
          ]);
          setTeacherTerms((items) =>
            items.map((terms) => {
              const rate = draft.rates[terms.teacherId];
              return rate?.amount.trim()
                ? {
                    ...terms,
                    cohortRates: {
                      ...terms.cohortRates,
                      [course.id]: { amount: Number(rate.amount), currency: rate.currency },
                    },
                  }
                : terms;
            }),
          );
          setSelectedClassId(course.id);
          setClassTab("overview");
          setDemoCohortEditing(true);
          setActive("cohorts");
          setDemoCohortSetup(false);
          toast.success("Cohort created in preview mode");
        }}
      />
    ) : role === "teacher" && active === "cohorts" ? (
      <TeacherCohorts
        key={user?.id}
        demoMode={demoMode}
        demoStudents={students}
        onChanged={() => setRefreshVersion((value) => value + 1)}
      />
    ) : !demoMode && role === "admin" && active === "cohorts" ? (
      <CoursePlatform view={active} students={students} teachers={teachers} />
    ) : active === "live-exams" ? (
      <ExamWorkspace classes={visibleClasses} students={students} />
    ) : active === "overview" ? (
      <Overview
        status={workspaceStatus}
        role={role}
        courseSnapshot={courseSnapshot}
        students={visibleStudents}
        classes={visibleClasses}
        pendingPayment={
          courseSnapshot
            ? "View earnings"
            : formatPriceTotals(
                lessonEarnings
                  .filter((earning) => {
                    if (earning.status !== "earned") return false;
                    if (role === "admin") return true;
                    const teacher = teachers.find((item) => item.name === user?.name);
                    return earning.teacherId === teacher?.id;
                  })
                  .map((earning) => ({ amount: earning.amount, currency: earning.currency })),
                intlLocale,
              )
        }
        attendanceRecords={visibleAttendanceRecords}
        classworkRecords={monthlyClasswork}
        homeworkRecords={workspaceHomework.filter((record) => visibleClassIds.has(record.classId))}
        homeworkLoading={homeworkLoading}
        homeworkError={homeworkError}
        onRetryHomework={retryHomework}
        announcements={announcements}
        navigate={setActive}
        openClass={openClass}
      />
    ) : active === "classes" || (active === "cohorts" && role === "admin" && !demoCohortEditing) ? (
      <CohortsView
        role={role}
        canManage={role === "admin" && active === "cohorts"}
        classes={visibleClasses}
        teachers={teachers}
        onCreate={createClass}
        onSetup={() => setDemoCohortSetup(true)}
        onOpen={(cohort) => {
          if (active === "cohorts") {
            setSelectedClassId(cohort.id);
            setClassTab("overview");
            setDemoCohortEditing(true);
          } else {
            openClass(cohort);
          }
        }}
      />
    ) : active === "students" ? (
      <StudentsView
        role={role}
        courseSnapshot={courseSnapshot}
        students={
          demoMode
            ? visibleStudents
            : visibleStudents.map((student) => ({ ...student, paidThrough: "See course account" }))
        }
        classes={visibleClasses}
        onCreate={createStudent}
        onEdit={editStudent}
        onDelete={deleteStudent}
      />
    ) : active === "teachers" && role === "admin" ? (
      <TeachersView
        teachers={teachers}
        classes={classes}
        onCreate={createTeacher}
        onEdit={editTeacher}
        onDelete={deleteTeacher}
      />
    ) : active === "attendance" ? (
      <AttendanceManager
        records={visibleAttendanceRecords}
        onSave={saveLessonAttendance}
        renderLessonActions={renderAttendanceLessonActions}
      />
    ) : active === "assignments" ? (
      <StaffHomework
        loading={homeworkLoading}
        hasLoaded={hasLoadedHomework}
        error={homeworkError}
        onRetry={retryHomework}
        classes={visibleClasses}
        records={workspaceHomework.filter((record) => visibleClassIds.has(record.classId))}
        onChange={changeHomework}
      />
    ) : active === "performance" ? (
      <PerformanceWorkspace
        classes={visibleClasses}
        students={visibleStudents}
        records={monthlyClasswork}
        onSave={saveClassworkScore}
      />
    ) : active === "payments" && courseSnapshot ? (
      <CourseEarnings snapshot={courseSnapshot} role={role} />
    ) : active === "payments" ? (
      <PaymentsWorkspace
        role={role}
        currentTeacherId={role === "teacher" ? user?.id : undefined}
        classes={classes}
        teachers={teachers}
        students={students}
        terms={teacherTerms}
        earnings={lessonEarnings}
        billing={studentBilling}
        onUpdateTeacherTerms={updateTeacherTerms}
        onUpdateStudentBilling={updateStudentBilling}
        onBillingRefresh={(account) => {
          setStudentBilling((items) =>
            items.map((item) =>
              item.studentId === account.studentId && item.classId === account.classId
                ? account
                : item,
            ),
          );
          setStudents((items) =>
            items.map((item) =>
              item.id === account.studentId
                ? {
                    ...item,
                    paidThrough:
                      item.cohortIds.length > 1 ? "By cohort" : account.paidThrough || "Not set",
                  }
                : item,
            ),
          );
        }}
      />
    ) : (active === "class" ||
        (demoMode && role === "admin" && active === "cohorts" && demoCohortEditing)) &&
      selectedClass ? (
      <CohortWorkspace
        role={role}
        canManage={role === "admin" && active === "cohorts"}
        cohort={selectedClass}
        teachers={teachers}
        students={role === "admin" ? students : visibleStudents}
        tab={classTab}
        onTab={setClassTab}
        onBack={() => {
          if (active === "cohorts") setDemoCohortEditing(false);
          else setActive("classes");
        }}
        onUpdateDetails={(value) => editClass(selectedClass, value)}
        onUpdateDates={async (startsOn, endsOn) => {
          await setCohortDates(selectedClass.id, startsOn, endsOn);
          setClasses((items) =>
            items.map((item) =>
              item.id === selectedClass.id ? { ...item, startsOn, endsOn } : item,
            ),
          );
          setRefreshVersion((value) => value + 1);
        }}
        onSetStudent={(studentId, isActive) =>
          setCohortStudent(selectedClass.id, studentId, isActive)
        }
        onSetTeacher={(teacherId, isActive) =>
          setCohortTeacher(selectedClass.id, teacherId, isActive)
        }
        onAddSubject={(subject) => addCohortSubject(selectedClass.id, subject)}
        onRemoveSubject={(subjectId) => removeCohortSubject(selectedClass.id, subjectId)}
        onAddAssignment={(subjectId, assignment) =>
          addCohortAssignment(selectedClass.id, subjectId, assignment)
        }
        onRemoveAssignment={(subjectId, assignment) =>
          removeCohortAssignment(selectedClass.id, subjectId, assignment)
        }
        onScheduleChanged={() => setRefreshVersion((value) => value + 1)}
        schedule={
          courseSnapshot && selectedClass.engineId ? (
            <CourseLessonSchedule
              key={selectedClass.id}
              snapshot={courseSnapshot}
              courseId={selectedClass.engineId}
              onReview={courseReview.run}
            />
          ) : undefined
        }
        attendance={
          visibleAttendanceRecords.some((record) => record.classId === selectedClass.id) ? (
            <AttendanceManager
              records={visibleAttendanceRecords.filter(
                (record) => record.classId === selectedClass.id,
              )}
              onSave={saveLessonAttendance}
              renderLessonActions={renderAttendanceLessonActions}
              embedded
            />
          ) : (
            <Panel>
              <p className="text-sm font-semibold">{tr("No scheduled lessons yet")}</p>
              <p className="mt-2 text-sm text-slate-500">
                {tr("Add weekly lessons and cohort dates to populate the attendance schedule.")}
              </p>
            </Panel>
          )
        }
        homework={
          <StaffHomework
            loading={homeworkLoading}
            hasLoaded={hasLoadedHomework}
            error={homeworkError}
            onRetry={retryHomework}
            classes={[selectedClass]}
            records={workspaceHomework.filter((record) => record.classId === selectedClass.id)}
            onChange={changeHomework}
            embedded
          />
        }
        performance={
          <PerformanceEditor
            classRecord={selectedClass}
            students={visibleStudents.filter((student) =>
              student.cohortIds.includes(selectedClass.id),
            )}
            records={monthlyClasswork}
            onSave={(subjectId, studentId, month, score, note, submit) =>
              saveClassworkScore(selectedClass.id, subjectId, studentId, month, score, note, submit)
            }
          />
        }
      />
    ) : (
      <AnnouncementsWorkspace
        role={role}
        author={user?.name ?? "Aura team"}
        classes={visibleClasses}
        announcements={announcements}
        onPublish={publishAnnouncement}
      />
    );
  return (
    <PortalShell
      active={active === "class" ? "classes" : active}
      motionKey={active === "class" ? `${selectedClass?.id}:${classTab}` : undefined}
      onNavigate={(view, options) => {
        setDemoCohortSetup(false);
        setDemoCohortEditing(false);
        setActive(view, options);
      }}
      nav={nav}
    >
      {!analyticsActive && loadError && hasLoaded && (
        <BackgroundRefreshNotice error={loadError} onRetry={retryWorkspace} />
      )}
      {active === "overview" || analyticsActive ? (
        content
      ) : (
        <WidgetBoundary
          {...workspaceStatus}
          label={nav.find((item) => item.id === active)?.label ?? "Classes"}
        >
          {content}
        </WidgetBoundary>
      )}
      {courseReview.dialog}
    </PortalShell>
  );
}
