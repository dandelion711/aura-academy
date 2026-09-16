import { CourseBilling } from "./CoursePortalFinance";
import { loadCourses } from "@/lib/course-platform/api";
import { integrateStudent, localDateKey } from "@/lib/course-platform/portal-adapter";
import { BillingTotals, LessonCoverageList } from "./StudentBillingDetails";
import { MonthlyReports } from "./MonthlyReports";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { useNotifications } from "@/context/NotificationProvider";
import { useEffect, useMemo, useState } from "react";
import {
  Award,
  ArrowLeft,
  Bell,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Download,
  FileCheck2,
  Megaphone,
  TrendingUp,
  Video,
  WalletCards,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { Cell, Pie, PieChart } from "recharts";
import {
  demoAttendanceRecords,
  demoClasses,
  demoMonthlyClasswork,
  demoStudents,
  type AttendanceStatus,
  type LessonAttendanceRecord,
} from "@/lib/portal-data";
import { loadStudentData, type StudentLesson, type StudentPortalData } from "@/lib/portal-api";
import {
  createHomeworkRecords,
  createStudentBilling,
  formatManualPrice,
  loadAnnouncements,
} from "@/lib/portal-workflows";
import { PortalShell, type PortalNavItem } from "./PortalShell";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { StudentHomeworkHistory } from "./HomeworkTracker";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { weightedAttendanceRate } from "@/lib/student-performance";

const nav: PortalNavItem[] = [
  { id: "overview", label: "Overview", icon: TrendingUp },
  { id: "schedule", label: "Schedule", icon: CalendarDays },
  { id: "assignments", label: "Homework", icon: BookOpenCheck },
  { id: "attendance", label: "Attendance", icon: CheckCircle2 },
  { id: "performance", label: "Performance", icon: Award },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "billing", label: "Billing", icon: WalletCards },
];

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
} satisfies ChartConfig;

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

function Header({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <div className="mb-7">
      <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
        {eyebrow}
      </p>
      <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
        {title}
      </h1>
      {body && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{body}</p>}
    </div>
  );
}

function Tile({
  className = "",
  onClick,
  children,
}: {
  className?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const classes = `portal-card rounded-[26px] p-5 text-left sm:p-6 ${onClick ? "portal-card-hover cursor-pointer" : ""} ${className}`;
  return onClick ? (
    <button type="button" className={classes} onClick={onClick}>
      {children}
    </button>
  ) : (
    <div className={classes}>{children}</div>
  );
}

function CircularScore({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className="relative flex h-[74px] w-[74px] items-center justify-center rounded-full"
        style={{
          background: `conic-gradient(${color} ${value * 3.6}deg, rgba(148,163,184,.16) 0deg)`,
        }}
      >
        <div className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-white/90 text-sm font-semibold text-slate-800">
          {value}%
        </div>
      </div>
      <span className="text-[11px] text-slate-500">{label}</span>
    </div>
  );
}

function formatDate(value: string, options?: Intl.DateTimeFormatOptions) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return "Not set";
  return date.toLocaleDateString(
    "en-GB",
    options ?? { month: "short", day: "numeric", year: "numeric" },
  );
}

function attendanceRate(data: StudentPortalData) {
  return weightedAttendanceRate(data.attendanceRecords);
}

function homeworkRate(data: StudentPortalData) {
  const assigned = data.homeworkRecords.filter(
    (record) => record.status !== "not_assigned" && Date.parse(record.startsAt) <= Date.now(),
  );
  if (!assigned.length) return 100;
  return Math.round(
    (assigned.filter((record) => record.status === "completed").length / assigned.length) * 100,
  );
}

function classworkRate(data: StudentPortalData) {
  if (!data.performanceRecords.length) return 0;
  return Math.round(
    data.performanceRecords.reduce((sum, record) => sum + record.score, 0) /
      data.performanceRecords.length,
  );
}

function nextScheduledLesson(lessons: StudentLesson[]) {
  const now = Date.now();
  return lessons.find(
    (lesson) => lesson.status === "scheduled" && new Date(lesson.startsAt).getTime() >= now,
  );
}

function StudentOverview({
  data,
  navigate,
}: {
  data: StudentPortalData;
  navigate: (id: string) => void;
}) {
  const { user } = useAuth();
  const nextLesson = nextScheduledLesson(data.lessons);
  const latestAnnouncement = data.announcements[0];
  const billing = data.billing;
  const attendance = attendanceRate(data);
  const homework = homeworkRate(data);
  const classwork = classworkRate(data);
  const subjectCount = new Set(
    data.classes.flatMap((cohort) => cohort.subjects.map((subject) => subject.id)),
  ).size;
  const latestHomework = data.homeworkRecords[0];
  return (
    <>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <Header
          eyebrow={new Date().toLocaleDateString("en-GB", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
          title={`Good afternoon, ${user?.name.split(" ")[0] ?? "Student"}.`}
          body="Here’s everything you need for a confident week."
        />
        <div className="mb-7 flex items-center gap-2 rounded-full border border-white/70 bg-white/55 px-4 py-2 text-xs text-slate-600">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> {data.classes.length} cohorts ·{" "}
          {subjectCount} subjects
        </div>
      </div>

      <div className="grid auto-rows-[minmax(160px,auto)] grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Tile
          onClick={() => navigate("schedule")}
          className="relative overflow-hidden !bg-[#173c5a] text-white md:col-span-2 xl:row-span-2"
        >
          <div className="absolute -right-14 -top-14 h-52 w-52 rounded-full bg-sky-300/10" />
          <div className="relative flex h-full min-h-[340px] flex-col">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-100">
                  Up next
                </span>
                <h2 className="mt-5 font-serif text-3xl font-light">
                  {nextLesson?.subjectName ?? "No lesson scheduled"}
                </h2>
                <p className="mt-2 text-sm text-slate-300">
                  {nextLesson?.className ?? "Your next class will appear here"}
                </p>
              </div>
              <CalendarDays className="h-6 w-6 text-sky-200" strokeWidth={1.5} />
            </div>
            <div className="mt-auto">
              {nextLesson && (
                <div className="mb-5 flex flex-wrap gap-4 text-sm text-slate-200">
                  <span className="flex items-center gap-2">
                    <Clock3 className="h-4 w-4" />
                    {new Date(nextLesson.startsAt).toLocaleString("en-GB", {
                      weekday: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="flex items-center gap-2">
                    <Video className="h-4 w-4" /> {nextLesson.durationMinutes} min
                  </span>
                </div>
              )}
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#173c5a]">
                View schedule <ChevronRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </Tile>

        <Tile onClick={() => navigate("assignments")}>
          <BookOpenCheck className="h-5 w-5 text-violet-700" />
          <p className="mt-7 text-sm font-semibold text-slate-800">Homework</p>
          <p className="mt-1 text-xs text-slate-400">
            {data.homeworkRecords.length} lesson records
          </p>
          <p className="mt-4 text-xs font-medium text-emerald-700">
            {latestHomework
              ? `${latestHomework.subjectName}: ${latestHomework.status.replace("_", " ")}`
              : "No homework history yet"}
          </p>
        </Tile>

        <Tile onClick={() => navigate("attendance")}>
          <CheckCircle2 className="h-5 w-5 text-emerald-700" />
          <p className="mt-7 text-4xl font-light tracking-tight text-slate-900">{attendance}%</p>
          <p className="mt-1 text-sm text-slate-500">Attendance rate</p>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${attendance}%` }}
            />
          </div>
        </Tile>

        <Tile onClick={() => navigate("performance")} className="md:col-span-2 xl:col-span-2">
          <p className="text-sm font-semibold text-slate-800">Your performance</p>
          <div className="mt-7 flex justify-around gap-3">
            <CircularScore value={attendance} label="Attendance" color="#52a982" />
            <CircularScore value={homework} label="Homework" color="#69a3ce" />
            <CircularScore value={classwork} label="Classwork" color="#a67bb8" />
          </div>
        </Tile>

        <Tile onClick={() => navigate("announcements")} className="md:col-span-1 xl:col-span-2">
          <Megaphone className="h-5 w-5 text-orange-700" />
          <p className="mt-5 text-sm font-semibold text-slate-800">
            {latestAnnouncement?.title ?? "No announcements yet"}
          </p>
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">
            {latestAnnouncement?.body ?? "New university updates will appear here."}
          </p>
          {latestAnnouncement && (
            <p className="mt-4 text-[11px] font-medium text-sky-700">
              From {latestAnnouncement.author}
            </p>
          )}
        </Tile>

        <Tile onClick={() => navigate("billing")} className="md:col-span-1 xl:col-span-2">
          <WalletCards className="h-5 w-5 text-sky-700" />
          <p className="mt-7 text-sm text-slate-500">
            {data.courses ? "Your tuition accounts" : "Lessons covered through"}
          </p>
          <p className="mt-1 font-serif text-2xl text-slate-900">
            {data.courses
              ? `${data.courses.balances.length} account${data.courses.balances.length === 1 ? "" : "s"}`
              : data.billings.length > 1
                ? `${data.billings.length} cohort accounts`
                : billing?.paidThrough
                  ? formatDate(billing.paidThrough, { month: "long", day: "numeric" })
                  : "Not set"}
          </p>
          <p className="mt-4 text-xs text-slate-400">
            {data.courses
              ? "View balances, covered tuition, and payment history"
              : billing
                ? `${formatManualPrice({ amount: billing.discountedLessonPrice, currency: billing.currency })} / lesson · ${billing.discountPercent}% discount`
                : data.billings.length > 1
                  ? "View prices and covered lessons by cohort"
                  : "Billing terms are not configured"}
          </p>
        </Tile>
      </div>
    </>
  );
}

function ScheduleView({ lessons }: { lessons: StudentLesson[] }) {
  const [visibleCount, setVisibleCount] = useState(24);
  const history = lessons
    .filter((l) => l.status !== "scheduled" || Date.parse(l.startsAt) < Date.now())
    .slice()
    .reverse();
  const upcoming = lessons.filter((lesson) => lesson.status === "scheduled");
  const visible = upcoming.slice(0, visibleCount);
  return (
    <>
      <Header
        eyebrow="Your classes"
        title="Schedule"
        body="Upcoming lessons across all of your cohorts."
      />
      <Tile>
        {visible.length ? (
          visible.map((lesson, index) => (
            <div
              key={lesson.id}
              className="grid grid-cols-[92px_1fr_auto] items-center gap-4 border-b border-slate-100 py-4 last:border-0"
            >
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {formatDate(lesson.startsAt, { month: "short", day: "numeric" })}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {new Date(lesson.startsAt).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZoneName: "short",
                  })}
                </p>
              </div>
              <div>
                <p className="text-sm font-medium text-slate-800">{lesson.subjectName}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {lesson.className} · {lesson.durationMinutes} min
                </p>
              </div>
              {index === 0 && lesson.meetingUrl ? (
                <Button asChild size="sm" className="rounded-full bg-[#173c5a]">
                  <a href={lesson.meetingUrl} target="_blank" rel="noreferrer">
                    Join
                  </a>
                </Button>
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-300" />
              )}
            </div>
          ))
        ) : (
          <p className="py-8 text-center text-sm text-slate-500">
            No upcoming lessons are scheduled.
          </p>
        )}
      </Tile>
      {upcoming.length > visibleCount && (
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => setVisibleCount((count) => count + 24)}
        >
          Show more scheduled lessons
        </Button>
      )}
      <ExpandableDataSection
        className="mt-5"
        title="Lesson history"
        description="Completed, past, and cancelled lessons remain in your records."
        total={history.length}
        initialCount={8}
        renderContent={(count) => (
          <div>
            {history.slice(0, count).map((lesson) => (
              <div
                key={lesson.id}
                className="flex flex-wrap justify-between gap-3 border-b border-slate-100 py-4 last:border-0"
              >
                <div>
                  <p className="text-sm font-medium">
                    {lesson.subjectName} · {lesson.className}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(lesson.startsAt).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZoneName: "short",
                    })}{" "}
                    · {lesson.durationMinutes} min
                  </p>
                </div>
                <span className="h-fit rounded-full bg-slate-100 px-3 py-1 text-xs capitalize">
                  {lesson.status === "scheduled" ? "Past lesson" : lesson.status}
                </span>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function AttendanceView({ data }: { data: StudentPortalData }) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const lessonsById = new Map(data.lessons.map((lesson) => [lesson.id, lesson]));
  const attendanceLessonIds = new Set(data.attendanceRecords.map((row) => row.lessonId));
  const rows = [
    ...data.attendanceRecords.map((row) => ({
      ...row,
      lessonStatus: row.lessonStatus ?? lessonsById.get(row.lessonId)?.status,
    })),
    // The relational attendance register intentionally omits cancelled lessons.
    // Rehydrate those rows from the student's visible lesson history.
    ...data.lessons
      .filter((lesson) => lesson.status === "cancelled" && !attendanceLessonIds.has(lesson.id))
      .map((lesson) => ({
        lessonId: lesson.id,
        classId: lesson.classId,
        className: lesson.className,
        level: data.classes.find((cohort) => cohort.id === lesson.classId)?.level ?? "",
        lessonTitle: lesson.title,
        startsAt: lesson.startsAt,
        durationMinutes: lesson.durationMinutes,
        studentId: "",
        studentName: "",
        lessonStatus: "cancelled" as const,
        status: null,
      })),
  ];
  const marked = rows.filter(
    (row) =>
      row.lessonStatus !== "cancelled" && row.status && Date.parse(row.startsAt) <= Date.now(),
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
        eyebrow="Course record"
        title="Attendance"
        body="Scheduled lessons and attendance history across every cohort."
      />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <Tile>
          <p className="mb-5 text-sm font-semibold">Attendance calendar</p>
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
              label: `${row.lessonTitle} · ${
                row.lessonStatus === "cancelled"
                  ? "Cancelled"
                  : (row.status ??
                    (Date.parse(row.startsAt) > Date.now() ? "Scheduled" : "Not marked"))
              }`,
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
                  aria-label="Back to attendance mix"
                  title="Back to attendance mix"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-slate-600 transition hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div>
                  <p className="font-serif text-xl text-slate-900">
                    {formatDate(selectedDate, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {selectedRows.length} lesson{selectedRows.length === 1 ? "" : "s"}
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
                        {new Date(row.startsAt).toLocaleTimeString("en-GB", {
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
                      {attendanceLabel(row)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">Attendance mix</p>
              <p className="mt-1 text-xs text-slate-400">
                Based on {marked.length} marked lessons.
              </p>
              {chartData.length ? (
                <>
                  <div className="relative isolate mx-auto mt-4 max-w-52">
                    <ChartContainer
                      config={attendanceMixConfig}
                      className="relative z-10 mx-auto aspect-square h-52 w-full"
                      role="img"
                      aria-label={`Attendance mix: ${mix
                        .map((item) => `${item.count} ${item.status}`)
                        .join(", ")}`}
                    >
                      <PieChart>
                        <ChartTooltip
                          cursor={false}
                          wrapperStyle={{ zIndex: 30 }}
                          content={
                            <ChartTooltipContent
                              hideLabel
                              nameKey="status"
                              className="!bg-white shadow-xl"
                            />
                          }
                        />
                        <Pie
                          data={chartData}
                          dataKey="count"
                          nameKey="status"
                          innerRadius={52}
                          outerRadius={78}
                          paddingAngle={3}
                          strokeWidth={0}
                        >
                          {chartData.map((item) => (
                            <Cell
                              key={item.status}
                              fill={attendanceMixConfig[item.status].color}
                              className="outline-none"
                            />
                          ))}
                        </Pie>
                      </PieChart>
                    </ChartContainer>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center"
                    >
                      <span className="font-serif text-3xl text-slate-900">{marked.length}</span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        Marked
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
                    {mix.map((item) => (
                      <div
                        key={item.status}
                        className="flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="flex items-center gap-2 capitalize text-slate-500">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: attendanceMixConfig[item.status].color }}
                          />
                          {item.status}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-800">
                          {item.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="mt-6 flex min-h-52 items-center justify-center rounded-2xl bg-white/50 px-6 text-center">
                  <div>
                    <CheckCircle2 className="mx-auto h-7 w-7 text-slate-300" />
                    <p className="mt-3 text-sm font-medium text-slate-600">No attendance yet</p>
                    <p className="mt-1 text-xs leading-5 text-slate-400">
                      The chart will appear after a lesson is marked.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </Tile>
      </div>
      <ExpandableDataSection
        title="Lesson history"
        description="Attendance status by class date"
        total={rows.length}
        initialCount={5}
        className="mt-5"
        renderContent={(visibleCount) => (
          <div>
            {rows.slice(0, visibleCount).map((row) => (
              <div
                key={row.lessonId}
                className="grid grid-cols-[100px_1fr_auto] items-center gap-3 border-b border-slate-100 py-4 last:border-0"
              >
                <span className="text-xs text-slate-400">
                  {formatDate(row.startsAt, { month: "short", day: "numeric" })}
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
                    ? "Cancelled"
                    : (row.status ??
                      (Date.parse(row.startsAt) > Date.now() ? "Scheduled" : "Not marked"))}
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
  const { location, open } = usePortalLocation();
  const classId = location.cohort ?? data.billings[0]?.classId;
  const billing = data.billings.find((account) => account.classId === classId) ?? data.billings[0];
  const payments = data.payments.filter((payment) => payment.classId === billing?.classId);
  const lessons = data.lessonCoverage.filter((lesson) => lesson.classId === billing?.classId);
  const unassigned = data.payments.filter((payment) => !payment.classId);
  return (
    <>
      <Header
        eyebrow="Account"
        title="Billing & payments"
        body="Prices, coverage, and payment credit are separate for each cohort."
      />
      <label className="mb-5 block max-w-sm space-y-2 text-sm">
        Cohort
        <select
          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3"
          value={billing?.classId ?? ""}
          onChange={(e) => open({ ...location, view: "billing", cohort: e.target.value })}
        >
          {data.billings.map((account) => (
            <option key={account.classId} value={account.classId}>
              {account.className ??
                data.classes.find((cohort) => cohort.id === account.classId)?.name ??
                "Cohort"}
            </option>
          ))}
        </select>
      </label>
      {!!unassigned.length && (
        <div className="mb-5 rounded-xl bg-amber-50 p-4 text-sm">
          <p>These payments are waiting for your administrator to assign a cohort:</p>
          {unassigned.map((payment) => (
            <p key={payment.id}>
              {formatManualPrice(payment)} · {payment.description}
            </p>
          ))}
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-3">
        <Tile className="!bg-[#183d5b] text-white lg:col-span-2">
          <p className="text-xs uppercase tracking-wider text-sky-200">Paid through</p>
          <p className="mt-3 font-serif text-4xl">
            {billing?.paidThrough
              ? formatDate(billing.paidThrough, {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })
              : "Not set"}
          </p>
          <p className="mt-3 text-sm text-slate-300">
            Coverage is calculated from recorded payments and your enrolled lessons.
          </p>
        </Tile>
        <Tile>
          <p className="text-xs text-slate-500">Current lesson price</p>
          <p className="mt-3 text-4xl font-light text-slate-900">
            {billing
              ? formatManualPrice({
                  amount: billing.discountedLessonPrice,
                  currency: billing.currency,
                })
              : "—"}
          </p>
          {billing && billing.defaultLessonPrice !== billing.discountedLessonPrice && (
            <p className="mt-2 text-xs text-slate-400 line-through">
              Standard price{" "}
              {formatManualPrice({
                amount: billing.defaultLessonPrice,
                currency: billing.currency,
              })}
            </p>
          )}
          {billing && (
            <span className="mt-5 inline-block rounded-full bg-emerald-100 px-3 py-1 text-[10px] font-semibold text-emerald-700">
              {billing.discountPercent}% DISCOUNT
            </span>
          )}
        </Tile>
      </div>
      {billing && (
        <div className="mt-5 space-y-5">
          <BillingTotals details={{ billing, payments, lessons }} />
          <Tile>
            <h2 className="font-semibold">Lesson coverage</h2>
            <LessonCoverageList key={billing.classId} lessons={lessons} />
          </Tile>
        </div>
      )}
      <ExpandableDataSection
        title="Payment history"
        description="Recorded tuition payments"
        total={payments.length}
        initialCount={5}
        className="mt-5"
        renderContent={(visibleCount) => (
          <div>
            {payments.slice(0, visibleCount).map((payment) => (
              <div
                key={payment.id}
                className="grid grid-cols-[110px_1fr_auto] items-center gap-4 border-b border-slate-100 py-4 last:border-0"
              >
                <span className="text-xs text-slate-400">
                  {formatDate(payment.paidAt, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
                <span className="text-sm text-slate-700">{payment.description}</span>
                <span className="text-sm font-medium text-slate-900">
                  {formatManualPrice({ amount: payment.amount, currency: payment.currency })}
                </span>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function PerformanceView({ data }: { data: StudentPortalData }) {
  const attendance = attendanceRate(data);
  const homework = homeworkRate(data);
  const classwork = classworkRate(data);
  const overall = Math.round((attendance + homework + classwork) / 3);
  return (
    <>
      <Header
        eyebrow="Learning profile"
        title="Performance & certificates"
        body="Your progress combines attendance, homework, and work completed in class."
      />
      <MonthlyReports />
      <div className="grid gap-5 lg:grid-cols-[1fr_.75fr]">
        <Tile>
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Overall performance</p>
            <p className="font-serif text-4xl text-slate-900">{overall}%</p>
          </div>
          <div className="mt-9 grid grid-cols-3 gap-3">
            <CircularScore value={attendance} label="Attendance" color="#52a982" />
            <CircularScore value={homework} label="Homework" color="#69a3ce" />
            <CircularScore value={classwork} label="Classwork" color="#a67bb8" />
          </div>
        </Tile>
        <Tile className="bg-violet-100/60">
          <Award className="h-7 w-7 text-violet-700" />
          <p className="mt-8 text-xs uppercase tracking-wider text-violet-700">Current cohorts</p>
          <p className="mt-2 font-serif text-3xl text-slate-900">
            {data.classes.map((cohort) => cohort.level).join(" · ") || "Not assigned"}
          </p>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            {data.performanceRecords.length} monthly subject scores recorded.
          </p>
        </Tile>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Tile>
          <p className="text-sm font-semibold">Exam results</p>
          {data.exams.length ? (
            data.exams.map((exam) => (
              <div
                key={exam.id}
                className="mt-4 flex items-center gap-4 rounded-2xl bg-white/60 p-4"
              >
                <FileCheck2 className="h-5 w-5 text-sky-700" />
                <div className="flex-1">
                  <p className="text-sm font-medium">{exam.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {exam.className} · {exam.score}%
                  </p>
                </div>
                <span className="text-lg font-semibold text-slate-800">{exam.grade}</span>
              </div>
            ))
          ) : (
            <p className="mt-5 text-sm text-slate-500">No exam results recorded yet.</p>
          )}
        </Tile>
        <Tile>
          <p className="text-sm font-semibold">Certificates</p>
          {data.certificates.length ? (
            data.certificates.map((certificate) => (
              <div
                key={certificate.id}
                className="mt-4 flex items-center gap-4 rounded-2xl bg-amber-50/80 p-4"
              >
                <Award className="h-5 w-5 text-amber-700" />
                <div className="flex-1">
                  <p className="text-sm font-medium">{certificate.title}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Issued {formatDate(certificate.issuedAt)}
                  </p>
                </div>
                {certificate.fileUrl && (
                  <a
                    href={certificate.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Download ${certificate.title}`}
                  >
                    <Download className="h-4 w-4 text-slate-500" />
                  </a>
                )}
              </div>
            ))
          ) : (
            <p className="mt-5 text-sm text-slate-500">No certificates issued yet.</p>
          )}
        </Tile>
      </div>
    </>
  );
}

function AnnouncementsView({
  announcements,
}: {
  announcements: StudentPortalData["announcements"];
}) {
  return (
    <>
      <Header
        eyebrow="Stay in the loop"
        title="Announcements"
        body="Updates from your teachers and the Aura team."
      />
      <ExpandableDataSection
        title="Updates"
        description="Messages from your teachers and Aura team"
        total={announcements.length}
        initialCount={4}
        renderContent={(visibleCount) => (
          <div className="space-y-3 pt-2">
            {announcements.slice(0, visibleCount).map((post, index) => (
              <article key={post.id} className="rounded-2xl border border-white bg-white/55 p-5">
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
                      {formatDate(post.createdAt, { month: "short", day: "numeric" })}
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

function previewData(studentId: string): StudentPortalData {
  const student = demoStudents.find((record) => record.id === studentId) ?? demoStudents[0];
  const classes = demoClasses.filter((cohort) => student.cohortIds.includes(cohort.id));
  const now = new Date();
  const lessons = classes.flatMap((cohort) =>
    cohort.subjects.flatMap((subject) =>
      subject.scheduleSlots.map((slot) => {
        const date = new Date(now);
        const offset = (slot.dayOfWeek - date.getDay() + 7) % 7;
        date.setDate(date.getDate() + offset);
        const [hours, minutes] = slot.startTime.split(":").map(Number);
        date.setHours(hours, minutes, 0, 0);
        if (date.getTime() < now.getTime()) date.setDate(date.getDate() + 7);
        return {
          id: `preview-${slot.id}`,
          classId: cohort.id,
          className: cohort.name,
          subjectName: subject.name,
          title: subject.name,
          startsAt: date.toISOString(),
          durationMinutes: slot.durationMinutes,
          status: "scheduled" as const,
        };
      }),
    ),
  );
  return {
    classes,
    lessons: lessons.sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
    ),
    attendanceRecords: demoAttendanceRecords.filter((record) => record.studentId === student.id),
    homeworkRecords: createHomeworkRecords(classes, [student]).filter(
      (record) => record.studentId === student.id,
    ),
    performanceRecords: demoMonthlyClasswork.filter((record) => record.studentId === student.id),
    announcements: loadAnnouncements().filter(
      (post) =>
        post.audience === "students" && (!post.classId || student.cohortIds.includes(post.classId)),
    ),
    billing: student.cohortIds.length === 1 ? createStudentBilling([student])[0] : null,
    billings: createStudentBilling([student]),
    lessonCoverage: [],
    payments: [
      {
        id: "preview-payment-1",
        classId: student.cohortIds[0],
        amount: 336,
        currency: "USD",
        description: "September tuition · 12 lessons",
        paidAt: "2026-08-28T10:00:00Z",
      },
    ],
    exams: [
      {
        id: "preview-exam-1",
        title: "B2 Mid-course exam",
        score: 88,
        grade: "A",
        takenOn: "2026-08-20",
        className: classes[0]?.name ?? "English",
      },
    ],
    certificates: [
      {
        id: "preview-certificate-1",
        title: "English B1 Certificate",
        issuedAt: "2026-04-12T10:00:00Z",
        className: "English B1",
      },
    ],
  };
}

export function StudentPortal() {
  const { user, demoMode } = useAuth();
  const { active, setActive } = usePortalLocation();
  const { refreshVersion } = useNotifications();
  const [data, setData] = useState<StudentPortalData | null>(() =>
    demoMode && user ? previewData(user.id) : null,
  );
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user || demoMode) return;
    let alive = true;
    setError("");
    Promise.all([loadStudentData(user.id, true), loadCourses()])
      .then(([result, snapshot]) => {
        if (alive && result) setData(integrateStudent(result, snapshot, user.id));
      })
      .catch(
        (caught) =>
          alive &&
          setError(caught instanceof Error ? caught.message : "Could not load portal data"),
      );
    return () => {
      alive = false;
    };
  }, [demoMode, user, refreshVersion, active]);

  const content = useMemo(() => {
    if (!data) return null;
    if (active === "overview") return <StudentOverview data={data} navigate={setActive} />;
    if (active === "schedule") return <ScheduleView lessons={data.lessons} />;
    if (active === "attendance") return <AttendanceView data={data} />;
    if (active === "billing")
      return data.courses ? <CourseBilling snapshot={data.courses} /> : <BillingView data={data} />;
    if (active === "performance") return <PerformanceView data={data} />;
    if (active === "assignments") return <StudentHomeworkHistory records={data.homeworkRecords} />;
    return <AnnouncementsView announcements={data.announcements} />;
  }, [active, data, setActive, demoMode]);

  return (
    <PortalShell active={active} onNavigate={setActive} nav={nav}>
      {error ? (
        <Tile>
          <p className="text-sm font-semibold text-red-700">Portal data could not be loaded</p>
          <p className="mt-2 text-sm text-slate-500">{error}</p>
        </Tile>
      ) : content ? (
        content
      ) : (
        <div className="flex min-h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-sky-700" />
        </div>
      )}
    </PortalShell>
  );
}
