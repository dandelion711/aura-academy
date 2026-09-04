import { useMemo, useState } from "react";
import {
  Award,
  Bell,
  BookOpenCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Download,
  FileCheck2,
  Megaphone,
  TrendingUp,
  Video,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import {
  attendanceHistory,
  demoClasses,
  demoStudents,
  type AttendanceStatus,
} from "@/lib/portal-data";
import { createHomeworkRecords, loadAnnouncements } from "@/lib/portal-workflows";
import { PortalShell, type PortalNavItem } from "./PortalShell";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { StudentHomeworkHistory } from "./HomeworkTracker";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { Button } from "@/components/ui/button";

const nav: PortalNavItem[] = [
  { id: "overview", label: "Overview", icon: TrendingUp },
  { id: "schedule", label: "Schedule", icon: CalendarDays },
  { id: "assignments", label: "Homework", icon: BookOpenCheck },
  { id: "attendance", label: "Attendance", icon: CheckCircle2 },
  { id: "performance", label: "Performance", icon: Award },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "billing", label: "Billing", icon: CircleDollarSign },
];

const statusStyle: Record<AttendanceStatus, string> = {
  present: "bg-emerald-100 text-emerald-700",
  late: "bg-amber-100 text-amber-700",
  absent: "bg-red-100 text-red-700",
  excused: "bg-sky-100 text-sky-700",
};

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

function StudentOverview({ navigate }: { navigate: (id: string) => void }) {
  const { user } = useAuth();
  const firstName = user?.name.split(" ")[0] ?? "Student";
  return (
    <>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <Header
          eyebrow="Thursday · September 3"
          title={`Good afternoon, ${firstName}.`}
          body="Here’s everything you need for a confident week."
        />
        <div className="mb-7 flex items-center gap-2 rounded-full border border-white/70 bg-white/55 px-4 py-2 text-xs text-slate-600">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> English B2 · Spring
        </div>
      </div>

      <div className="grid auto-rows-[minmax(160px,auto)] grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Tile
          onClick={() => navigate("schedule")}
          className="relative overflow-hidden !bg-[#173c5a] text-white md:col-span-2 xl:row-span-2"
        >
          <div className="absolute -right-14 -top-14 h-52 w-52 rounded-full bg-sky-300/10" />
          <div className="absolute -bottom-20 right-20 h-52 w-52 rounded-full border border-white/10" />
          <div className="relative flex h-full min-h-[340px] flex-col">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-100">
                  Up next
                </span>
                <h2 className="mt-5 font-serif text-3xl font-light">Conversation Lab</h2>
                <p className="mt-2 text-sm text-slate-300">with Elena Rossi</p>
              </div>
              <CalendarDays className="h-6 w-6 text-sky-200" strokeWidth={1.5} />
            </div>
            <div className="mt-auto">
              <div className="mb-5 flex flex-wrap gap-4 text-sm text-slate-200">
                <span className="flex items-center gap-2">
                  <Clock3 className="h-4 w-4" /> Today, 17:00
                </span>
                <span className="flex items-center gap-2">
                  <Video className="h-4 w-4" /> Live room
                </span>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-[#173c5a]">
                Join class <ChevronRight className="h-4 w-4" />
              </span>
            </div>
          </div>
        </Tile>

        <Tile onClick={() => navigate("assignments")} className="xl:col-span-1">
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
              <BookOpenCheck className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
              ON TRACK
            </span>
          </div>
          <p className="mt-7 text-sm font-semibold text-slate-800">Homework</p>
          <p className="mt-1 text-xs text-slate-400">Lesson completion history</p>
          <p className="mt-4 text-xs font-medium text-emerald-700">
            Your latest lesson is complete →
          </p>
        </Tile>

        <Tile onClick={() => navigate("attendance")}>
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <ChevronRight className="h-4 w-4 text-slate-300" />
          </div>
          <p className="mt-7 text-4xl font-light tracking-tight text-slate-900">92%</p>
          <p className="mt-1 text-sm text-slate-500">Attendance rate</p>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full w-[92%] rounded-full bg-emerald-500" />
          </div>
        </Tile>

        <Tile onClick={() => navigate("performance")} className="md:col-span-2 xl:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-800">Your performance</p>
              <p className="mt-1 text-xs text-slate-400">Strong and steady this term</p>
            </div>
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-600">
              <TrendingUp className="h-3.5 w-3.5" /> 4.8%
            </span>
          </div>
          <div className="mt-7 flex justify-around gap-3">
            <CircularScore value={92} label="Attendance" color="#52a982" />
            <CircularScore value={86} label="Homework" color="#69a3ce" />
            <CircularScore value={90} label="Classwork" color="#a67bb8" />
          </div>
        </Tile>

        <Tile onClick={() => navigate("announcements")} className="md:col-span-1 xl:col-span-2">
          <div className="flex items-center justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
              <Megaphone className="h-5 w-5" />
            </span>
            <span className="text-[11px] text-slate-400">2 hours ago</span>
          </div>
          <p className="mt-5 text-sm font-semibold text-slate-800">Friday conversation club</p>
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-500">
            This week’s optional club is about travel stories. Bring one photo from a memorable
            trip.
          </p>
          <p className="mt-4 text-[11px] font-medium text-sky-700">From Elena Rossi</p>
        </Tile>

        <Tile onClick={() => navigate("billing")} className="md:col-span-1 xl:col-span-2">
          <div className="flex items-start justify-between">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
              <CircleDollarSign className="h-5 w-5" />
            </span>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
              PAID
            </span>
          </div>
          <p className="mt-7 text-sm text-slate-500">Lessons covered through</p>
          <p className="mt-1 font-serif text-2xl text-slate-900">October 31</p>
          <p className="mt-4 text-xs text-slate-400">$28 / lesson · 15% scholarship</p>
        </Tile>
      </div>
    </>
  );
}

function ScheduleView() {
  const lessons = [
    ["Today", "17:00", "Conversation Lab", "Elena Rossi", "Speaking"],
    ["Tomorrow", "17:00", "Grammar Workshop", "Daniel Kim", "Grammar"],
    ["Saturday", "11:00", "Listening Studio", "Elena Rossi", "Listening"],
    ["Monday", "17:00", "Conversation Lab", "Elena Rossi", "Speaking"],
  ];
  return (
    <>
      <Header
        eyebrow="Your week"
        title="Schedule"
        body="Live lessons, due dates, and study time — all in one view."
      />
      <div className="grid gap-5 xl:grid-cols-[1.4fr_.6fr]">
        <Tile>
          <div className="space-y-1">
            {lessons.map((lesson, index) => (
              <div
                key={`${lesson[0]}-${lesson[2]}`}
                className="grid grid-cols-[82px_58px_1fr_auto] items-center gap-3 border-b border-slate-100 py-4 last:border-0"
              >
                <span className="text-xs font-medium text-slate-500">{lesson[0]}</span>
                <span className="text-xs text-slate-400">{lesson[1]}</span>
                <div>
                  <p className="text-sm font-medium text-slate-800">{lesson[2]}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {lesson[3]} · {lesson[4]}
                  </p>
                </div>
                {index === 0 ? (
                  <Button size="sm" className="rounded-full bg-[#173c5a]">
                    Join
                  </Button>
                ) : (
                  <ChevronRight className="h-4 w-4 text-slate-300" />
                )}
              </div>
            ))}
          </div>
        </Tile>
        <Tile className="bg-[#dcecf5]/80">
          <CalendarDays className="h-6 w-6 text-sky-700" />
          <p className="mt-7 text-xs uppercase tracking-wider text-sky-700">Course rhythm</p>
          <p className="mt-2 font-serif text-2xl text-slate-900">3 live classes</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Every Monday, Wednesday, and Friday at 17:00 Dubai time.
          </p>
          <button className="mt-8 text-xs font-semibold text-sky-800">Add to calendar →</button>
        </Tile>
      </div>
    </>
  );
}

function AttendanceView() {
  const counts = useMemo(
    () =>
      attendanceHistory.reduce<Record<AttendanceStatus, number>>(
        (acc, row) => ({ ...acc, [row.status]: acc[row.status] + 1 }),
        { present: 0, late: 0, absent: 0, excused: 0 },
      ),
    [],
  );
  const total = attendanceHistory.length;
  const presentEnd = (counts.present / total) * 100;
  const lateEnd = presentEnd + (counts.late / total) * 100;
  const absentEnd = lateEnd + (counts.absent / total) * 100;
  return (
    <>
      <Header
        eyebrow="Course record"
        title="Attendance"
        body="A complete history of your participation in English B2 · Spring."
      />
      <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <Tile>
          <div className="mb-5">
            <p className="text-sm font-semibold">Attendance calendar</p>
            <p className="mt-1 text-xs text-slate-400">Every lesson, visible at a glance.</p>
          </div>
          <AttendanceCalendar
            entries={attendanceHistory.map((row) => ({
              date: row.dateKey,
              status: row.status,
              label: `${row.lesson} · ${row.status}`,
            }))}
          />
        </Tile>
        <Tile>
          <div>
            <p className="text-sm font-semibold">Attendance mix</p>
            <p className="mt-1 text-xs text-slate-400">Based on {total} completed lessons.</p>
          </div>
          <div className="mt-7 flex flex-col items-center gap-7 sm:flex-row sm:justify-center lg:flex-col xl:flex-row">
            <div
              className="relative flex h-44 w-44 shrink-0 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#52a982 0% ${presentEnd}%, #f2b84b ${presentEnd}% ${lateEnd}%, #ef6461 ${lateEnd}% ${absentEnd}%, #58a9dc ${absentEnd}% 100%)`,
              }}
              role="img"
              aria-label={`${counts.present} present, ${counts.late} late, ${counts.absent} absent, ${counts.excused} excused`}
            >
              <div className="flex h-28 w-28 flex-col items-center justify-center rounded-full bg-white/95 shadow-inner">
                <span className="text-3xl font-light text-slate-900">{counts.present}</span>
                <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Present
                </span>
              </div>
            </div>
            <div className="grid w-full grid-cols-2 gap-3">
              {(["present", "late", "absent", "excused"] as AttendanceStatus[]).map((status) => (
                <div key={status} className="rounded-2xl bg-white/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] capitalize text-slate-500">{status}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${status === "present" ? "bg-emerald-500" : status === "late" ? "bg-amber-400" : status === "absent" ? "bg-red-500" : "bg-sky-500"}`}
                    />
                  </div>
                  <p className="mt-2 text-xl font-light text-slate-900">
                    {counts[status]}
                    <span className="ml-1 text-[10px] text-slate-400">
                      {Math.round((counts[status] / total) * 100)}%
                    </span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Tile>
      </div>
      <ExpandableDataSection
        title="Lesson history"
        description="Attendance status by class date"
        total={attendanceHistory.length}
        initialCount={5}
        className="mt-5"
        renderContent={(visibleCount) => (
          <div>
            {attendanceHistory.slice(0, visibleCount).map((row) => (
              <div
                key={`${row.date}-${row.lesson}`}
                className="grid grid-cols-[72px_1fr_auto] items-center gap-3 border-b border-slate-100 py-4 last:border-0"
              >
                <span className="text-xs text-slate-400">{row.date}</span>
                <span className="text-sm text-slate-700">{row.lesson}</span>
                <span
                  className={`rounded-full px-3 py-1 text-[10px] font-semibold uppercase ${statusStyle[row.status]}`}
                >
                  {row.status}
                </span>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function BillingView() {
  const paymentHistory = [
    ["Aug 28, 2026", "September tuition · 12 lessons", "$336.00"],
    ["Jul 29, 2026", "August tuition · 12 lessons", "$336.00"],
    ["Jun 30, 2026", "July tuition · 8 lessons", "$224.00"],
  ];
  return (
    <>
      <Header
        eyebrow="Account"
        title="Billing & payments"
        body="Your current lesson price, coverage, and payment history."
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <Tile className="!bg-[#183d5b] text-white lg:col-span-2">
          <div className="flex flex-col justify-between gap-10 sm:flex-row">
            <div>
              <p className="text-xs uppercase tracking-wider text-sky-200">Paid through</p>
              <p className="mt-3 font-serif text-4xl">October 31, 2026</p>
              <p className="mt-3 text-sm text-slate-300">You’re covered for the next 24 lessons.</p>
            </div>
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10">
              <Check className="h-6 w-6 text-emerald-300" />
            </span>
          </div>
        </Tile>
        <Tile>
          <p className="text-xs text-slate-500">Current lesson price</p>
          <p className="mt-3 text-4xl font-light text-slate-900">$28</p>
          <p className="mt-2 text-xs text-slate-400 line-through">Standard price $33</p>
          <span className="mt-5 inline-block rounded-full bg-emerald-100 px-3 py-1 text-[10px] font-semibold text-emerald-700">
            15% AURA SCHOLARSHIP
          </span>
        </Tile>
      </div>
      <ExpandableDataSection
        title="Payment history"
        description="Tuition payments and covered lessons"
        total={paymentHistory.length}
        initialCount={3}
        className="mt-5"
        renderContent={(visibleCount) => (
          <div>
            {paymentHistory.slice(0, visibleCount).map((payment) => (
              <div
                key={payment[0]}
                className="grid grid-cols-[100px_1fr_auto] items-center gap-4 border-b border-slate-100 py-4 last:border-0"
              >
                <span className="text-xs text-slate-400">{payment[0]}</span>
                <span className="text-sm text-slate-700">{payment[1]}</span>
                <span className="text-sm font-medium text-slate-900">{payment[2]}</span>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

function PerformanceView() {
  return (
    <>
      <Header
        eyebrow="Learning profile"
        title="Performance & certificates"
        body="Your progress combines attendance, homework, and work completed in class."
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_.75fr]">
        <Tile>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">Overall performance</p>
              <p className="mt-1 text-xs text-slate-400">Updated after your latest class</p>
            </div>
            <p className="font-serif text-4xl text-slate-900">89%</p>
          </div>
          <div className="mt-9 grid grid-cols-3 gap-3">
            <CircularScore value={92} label="Attendance" color="#52a982" />
            <CircularScore value={86} label="Homework" color="#69a3ce" />
            <CircularScore value={90} label="Classwork" color="#a67bb8" />
          </div>
        </Tile>
        <Tile className="bg-violet-100/60">
          <Award className="h-7 w-7 text-violet-700" />
          <p className="mt-8 text-xs uppercase tracking-wider text-violet-700">Current level</p>
          <p className="mt-2 font-serif text-3xl text-slate-900">B2 · Upper Intermediate</p>
          <p className="mt-3 text-sm leading-6 text-slate-600">You’re 68% through the course.</p>
          <div className="mt-5 h-2 rounded-full bg-white/70">
            <div className="h-full w-[68%] rounded-full bg-violet-500" />
          </div>
        </Tile>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Tile>
          <p className="text-sm font-semibold">Exam results</p>
          {[
            ["B2 Mid-course exam", "88%", "A"],
            ["Unit 6 checkpoint", "84%", "B+"],
          ].map((exam) => (
            <div key={exam[0]} className="mt-4 flex items-center gap-4 rounded-2xl bg-white/60 p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                <FileCheck2 className="h-5 w-5" />
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium">{exam[0]}</p>
                <p className="mt-0.5 text-xs text-slate-400">Score {exam[1]}</p>
              </div>
              <span className="text-lg font-semibold text-slate-800">{exam[2]}</span>
            </div>
          ))}
        </Tile>
        <Tile>
          <p className="text-sm font-semibold">Certificates</p>
          <div className="mt-4 flex items-center gap-4 rounded-2xl bg-amber-50/80 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Award className="h-5 w-5" />
            </span>
            <div className="flex-1">
              <p className="text-sm font-medium">English B1 Certificate</p>
              <p className="mt-0.5 text-xs text-slate-400">Issued April 12, 2026</p>
            </div>
            <button aria-label="Download certificate">
              <Download className="h-4 w-4 text-slate-500" />
            </button>
          </div>
          <p className="mt-5 text-xs leading-5 text-slate-400">
            Your B2 certificate unlocks when you complete the course and final exam.
          </p>
        </Tile>
      </div>
    </>
  );
}

function HomeworkView() {
  const records = createHomeworkRecords(demoClasses, demoStudents).filter(
    (record) => record.studentId === "s1",
  );
  return <StudentHomeworkHistory records={records} />;
}

function AnnouncementsView() {
  const [announcements] = useState(loadAnnouncements);
  const studentAnnouncements = announcements.filter(
    (post) => post.audience === "students" && (!post.classId || post.classId === "class-b2"),
  );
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
        total={studentAnnouncements.length}
        initialCount={4}
        renderContent={(visibleCount) => (
          <div className="space-y-3 pt-2">
            {studentAnnouncements.slice(0, visibleCount).map((post, index) => (
              <div key={post.id} className="rounded-2xl border border-white bg-white/55 p-5">
                <div className="flex gap-4">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${index === 0 ? "bg-orange-100 text-orange-700" : index === 1 ? "bg-sky-100 text-sky-700" : "bg-violet-100 text-violet-700"}`}
                  >
                    {index === 0 ? <Megaphone className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h2 className="text-sm font-semibold text-slate-800">{post.title}</h2>
                      <span className="text-[11px] text-slate-400">
                        {new Date(post.createdAt).toLocaleDateString("en", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    </div>
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{post.body}</p>
                    <p className="mt-4 text-xs font-medium text-sky-700">{post.author}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      />
    </>
  );
}

export function StudentPortal() {
  const [active, setActive] = useState("overview");
  const content =
    active === "overview" ? (
      <StudentOverview navigate={setActive} />
    ) : active === "schedule" ? (
      <ScheduleView />
    ) : active === "attendance" ? (
      <AttendanceView />
    ) : active === "billing" ? (
      <BillingView />
    ) : active === "performance" ? (
      <PerformanceView />
    ) : active === "assignments" ? (
      <HomeworkView />
    ) : (
      <AnnouncementsView />
    );
  return (
    <PortalShell active={active} onNavigate={setActive} nav={nav}>
      {content}
    </PortalShell>
  );
}
