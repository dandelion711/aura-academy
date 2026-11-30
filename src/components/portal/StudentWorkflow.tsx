import { TeacherEvaluationDialog } from "@/components/certificates/TeacherEvaluation";
import {
  GlassButton,
  GlassSearchField,
  GlassSegmentedControl,
  GlassSheet,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { useNotifications } from "@/context/NotificationProvider";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { useStudentView } from "@/hooks/use-student-view";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import { cohortPerformance, performanceClasses } from "@/lib/performance";
import { type StudentPortalData } from "@/lib/portal-api";
import { type AttendanceStatus, type LessonAttendanceRecord } from "@/lib/portal-data";
import { formatManualPrice } from "@/lib/portal-workflows";
import { studentOverviewData } from "@/lib/student-overview";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Award,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  FileCheck2,
  LockKeyhole,
  Megaphone,
  Search,
  WalletCards,
} from "lucide-react";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { CalendarSubscription } from "./CalendarSubscription";
import { CourseBilling } from "./CoursePortalFinance";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { MonthlyReports } from "./MonthlyReports";
import { StatusMixChart } from "./StatusMixChart";
import { BillingTotals, LessonCoverageList } from "./StudentBillingDetails";
import { StudentHomeworkHistory } from "./StudentHomeworkHistory";
import {
  Header,
  Tile,
  formatDate,
  useCompactViewport,
  useStudentGlass,
} from "./StudentPortalShared";
import { TeacherStudentBilling } from "./TeacherStudentBilling";
import { TuitionPrice } from "./TuitionPrice";

type LessonHistoryFilter = "all" | "upcoming" | "past";

function AttendanceView({ data }: { data: StudentPortalData }) {
  const { tr, intlLocale, count, number } = usePortalI18n();
  const { user, readOnly } = useStudentView();
  const glass = useStudentGlass();
  const compact = useCompactViewport();
  const activeClassIds = new Set(
    studentOverviewData(data, user?.id ?? "").classes.map((cohort) => cohort.id),
  );

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<LessonHistoryFilter>("all");
  const now = Date.now();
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
      Date.parse(row.startsAt) <= now,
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
  const selectedDateTitle = selectedDate
    ? tr(
        formatDate(intlLocale, selectedDate, {
          weekday: "long",
          day: "numeric",
          month: "long",
        }),
      )
    : "";
  const useMobileSheet = glass && compact;
  const filteredRows =
    !glass || historyFilter === "all"
      ? rows
      : rows.filter((row) => {
          const startsAt = Date.parse(row.startsAt);
          return historyFilter === "upcoming" ? startsAt > now : startsAt <= now;
        });
  const historyEmptyLabel =
    glass && rows.length > 0
      ? historyFilter === "upcoming"
        ? "No upcoming lessons"
        : historyFilter === "past"
          ? "No past lessons"
          : "No records yet"
      : "No records yet";

  const renderSelectedDayList = () => (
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
  );

  return (
    <>
      <Header eyebrow={tr("Course record")} title={tr("Attendance")} />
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
                  : (row.status ?? (Date.parse(row.startsAt) > now ? "scheduled" : "neutral")),
              label: `${row.lessonTitle} · ${tr(attendanceLabel(row))}`,
            }))}
          />
        </Tile>
        <Tile>
          {selectedDate && !useMobileSheet ? (
            <>
              <div className="flex items-center gap-3">
                {glass ? (
                  <GlassButton
                    type="button"
                    size="sm"
                    icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setSelectedDate(null)}
                    aria-label={tr("Back to attendance breakdown")}
                    title={tr("Back to attendance breakdown")}
                    className="aura-glass-icon portal-day-back"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    aria-label={tr("Back to attendance breakdown")}
                    title={tr("Back to attendance breakdown")}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-slate-600 transition hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <div>
                  <p className="font-serif text-xl text-slate-900">{selectedDateTitle}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {count("lessons", selectedRows.length)}
                  </p>
                </div>
              </div>
              {renderSelectedDayList()}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">{tr("Attendance breakdown")}</p>
              <p className="mt-1 text-xs text-slate-400">
                {tr("Marked lessons: {value0}", { value0: number(marked.length) })}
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
                    ariaLabel={tr("Attendance breakdown: {value0}", {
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
                  </div>
                </div>
              )}
            </>
          )}
        </Tile>
      </div>
      {useMobileSheet && (
        <GlassSheet
          open={Boolean(selectedDate)}
          onOpenChange={(open) => {
            if (!open) setSelectedDate(null);
          }}
          handle
          closeButton
          dismissible
          title={selectedDateTitle}
          className="portal-day-sheet"
        >
          <p className="text-xs text-slate-500">{count("lessons", selectedRows.length)}</p>
          {renderSelectedDayList()}
        </GlassSheet>
      )}
      <ExpandableDataSection
        title={tr("Lesson history")}
        icon={CalendarDays}
        total={filteredRows.length}
        initialCount={5}
        emptyLabel={historyEmptyLabel}
        className="mt-5"
        controls={
          glass && rows.length > 0 ? (
            <div className="portal-filter-bar">
              <GlassSegmentedControl
                size="sm"
                aria-label={tr("Filter lessons")}
                value={historyFilter}
                onValueChange={(value) => setHistoryFilter(value as LessonHistoryFilter)}
                items={[
                  { value: "all", label: tr("All") },
                  { value: "upcoming", label: tr("Upcoming") },
                  { value: "past", label: tr("Past") },
                ]}
                className="portal-segmented-filter"
              />
            </div>
          ) : undefined
        }
        renderContent={(visibleCount) => (
          <div>
            {filteredRows.slice(0, visibleCount).map((row) => (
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
                    : row.status
                      ? tr(attendanceMixConfig[row.status].label)
                      : Date.parse(row.startsAt) > now
                        ? tr("Scheduled")
                        : tr("Not marked")}
                </span>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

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

function BillingView({ data }: { data: StudentPortalData }) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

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
          "Same-currency balance is shared across your classes. Each class has its own lesson price.",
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
              : tr("Not covered yet")}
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
        icon={WalletCards}
        defaultOpen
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

function PerformanceView({ data, onUpdated }: { data: StudentPortalData; onUpdated: () => void }) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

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
      />
      {!selected ? (
        <Tile>
          <p className="text-sm text-slate-500">{tr("No classes yet")}</p>
        </Tile>
      ) : (
        <>
          {!glass && (
            <Tile className="mb-5">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold">{tr("Choose a class")}</p>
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
                    ? "Each graded area counts equally toward your overall score."
                    : "Performance scores aren’t used in this class.",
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
                  {tr("Your overall score appears once every graded area has a score.")}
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
                            {tr("Evaluate your teacher to see your result")}
                          </p>
                        )}
                      </div>
                      {exam.evaluationRequired ? (
                        glass ? (
                          <GlassButton
                            type="button"
                            variant="filled"
                            size="md"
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
                            className="portal-evaluate-button col-start-2 justify-self-start sm:col-start-auto"
                          >
                            {tr("Evaluate teacher")}
                          </GlassButton>
                        ) : (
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
                        )
                      ) : (
                        <span className="text-lg font-semibold tabular-nums text-slate-800">
                          {exam.score}%
                        </span>
                      )}
                      {exam.fileUrl && (
                        <a
                          href={exam.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={tr("Download {value0}", { value0: tr(exam.title) })}
                          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Download className="h-4 w-4" aria-hidden="true" />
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
              aria-label={tr("Certificates")}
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

function AnnouncementsView({
  announcements,
}: {
  announcements: StudentPortalData["announcements"];
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const filtered =
    glass && normalizedQuery
      ? announcements.filter((post) =>
          `${post.title} ${post.body} ${post.author}`.toLowerCase().includes(normalizedQuery),
        )
      : announcements;

  return (
    <>
      <Header eyebrow={tr("Stay in the loop")} title={tr("Announcements")} />
      <ExpandableDataSection
        title={tr("Updates")}
        defaultOpen
        icon={Megaphone}
        total={filtered.length}
        initialCount={4}
        controls={
          glass && announcements.length > 0 ? (
            <div className="portal-search-bar">
              <GlassSearchField
                size="lg"
                value={query}
                onValueChange={setQuery}
                placeholder={tr("Search announcements")}
                aria-label={tr("Search announcements")}
                enterKeyHint="search"
                clearable
                className="portal-announcements-search"
              />
            </div>
          ) : undefined
        }
        emptyContent={
          glass && normalizedQuery ? (
            <div className="portal-empty-search py-8 text-center">
              <Search aria-hidden="true" className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-600">
                {tr("No announcements match your search.")}
              </p>
              <GlassButton
                type="button"
                variant="glass"
                size="sm"
                className="mt-4"
                onClick={() => setQuery("")}
              >
                {tr("Clear search")}
              </GlassButton>
            </div>
          ) : undefined
        }
        renderContent={(visibleCount) => (
          <div className="space-y-3 pt-2">
            {filtered.slice(0, visibleCount).map((post, index) => (
              <article
                data-record-reveal
                key={post.id}
                className="portal-announcement-card rounded-2xl border border-white bg-white/55 p-5"
              >
                <div className="flex gap-4">
                  {index === 0 ? (
                    <Megaphone className="h-5 w-5 shrink-0 text-orange-700" />
                  ) : (
                    <Bell className="h-5 w-5 shrink-0 text-sky-700" />
                  )}
                  <div className="min-w-0">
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

export function StudentWorkflow({
  data,
  studentId,
  active,
  onUpdated,
}: {
  data: StudentPortalData | null;
  studentId: string;
  active: string;
  onUpdated: () => void;
}) {
  const { tr } = usePortalI18n();
  const { billingVisible } = useStudentView();
  if (!data) return null;
  if (active === "attendance") return <AttendanceView data={data} />;
  if (active === "billing" && !billingVisible)
    return (
      <>
        <Header
          eyebrow={tr("Account")}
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
