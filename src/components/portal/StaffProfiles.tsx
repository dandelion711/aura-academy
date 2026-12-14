import { useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { loadStudentAssessments } from "@/lib/certificates/api";
import { evaluationLocked, labels, type Assessment } from "@/lib/certificates/domain";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import { formatCourseMoney } from "@/lib/course-platform/portal-adapter";
import { addDays } from "@/lib/course-platform/time";
import { formatDisplayDate } from "@/lib/date-time";
import type { LessonAttendanceRecord, MonthlyClassworkRecord } from "@/lib/portal-data";
import type { HomeworkRecord } from "@/lib/portal-workflows";
import { studentLessons, type StudentEntry, type TeacherEntry } from "@/lib/staff-directory";
import { statusMeta } from "./homework-shared";
import { TeacherStudentBilling } from "./TeacherStudentBilling";

export type StaffRecords = {
  role: "admin" | "teacher";
  snapshot: CoursePortalSnapshot | null;
  attendance: LessonAttendanceRecord[];
  homework: HomeworkRecord[];
  homeworkLoading: boolean;
  homeworkError: string;
  retryHomework: () => void;
  classwork: MonthlyClassworkRecord[];
};
type ProfileProps = { entry: StudentEntry; records: StaffRecords };

const rowClass = "border-b border-[var(--portal-line)] py-4 last:border-0";
const muted = "text-xs leading-5 text-slate-600";
const marked = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" };
function lessonTime(value: string, locale: string) {
  return new Date(value).toLocaleString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

function Lessons({ entry, records }: ProfileProps) {
  const { tr, intlLocale, number } = usePortalI18n();
  const { attendance, homework, homeworkLoading, homeworkError, retryHomework } = records;
  const { past, upcoming } = useMemo(
    () =>
      studentLessons(
        entry.person.id,
        entry.cohorts,
        attendance,
        homework,
        Date.now(),
        !records.snapshot,
      ),
    [entry, attendance, homework, records.snapshot],
  );
  const [filter, setFilter] = useState("past");
  const [limit, setLimit] = useState(8);
  const next = upcoming[0];
  const hasHomework = entry.cohorts.some((c) => c.learningFeatures?.homework !== false);
  const filters = [
    { id: "past", label: tr("Past lessons"), rows: past },
    { id: "absent", label: tr("Absent"), rows: past.filter((l) => l.status === "absent") },
    { id: "late", label: tr("Late"), rows: past.filter((l) => l.status === "late") },
    ...(hasHomework
      ? [
          {
            id: "homework",
            label: tr("Homework to review"),
            rows: past.filter((l) => l.homework === "incomplete" || l.homework === "poor"),
          },
        ]
      : []),
  ];
  const rows =
    filter === "upcoming" ? upcoming : (filters.find((item) => item.id === filter)?.rows ?? past);
  return (
    <>
      {next && (
        <button
          aria-pressed={filter === "upcoming"}
          onClick={() => {
            setFilter(filter === "upcoming" ? "past" : "upcoming");
            setLimit(8);
          }}
          className="mt-4 grid w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 rounded-2xl bg-sky-50 p-4 text-left text-sky-900 hover:ring-1 aria-pressed:ring-1 @[28rem]:grid-cols-[auto_1fr_auto]"
        >
          <CalendarDays className="hidden size-5 @[28rem]:block" aria-hidden />
          <span className="col-span-2 min-w-0 @[28rem]:col-span-1">
            <span className="block text-xs font-semibold">
              {tr("Next lesson")} · {lessonTime(next.startsAt, intlLocale)}
            </span>
            <span className="mt-1 block font-medium">
              {next.lessonTitle} · {next.className}
            </span>
          </span>
          <span className="text-xs font-medium">
            {tr("Upcoming")} ({number(upcoming.length)})
          </span>
        </button>
      )}
      <div
        className={`mt-4 grid gap-2 ${hasHomework ? "grid-cols-2 @[28rem]:grid-cols-4" : "grid-cols-3"}`}
      >
        {filters.map((item) => (
          <button
            key={item.id}
            aria-pressed={filter === item.id}
            onClick={() => {
              setFilter(item.id);
              setLimit(8);
            }}
            className={`flex flex-col rounded-xl border px-3 py-2 text-left ${filter === item.id ? "border-sky-600 bg-sky-50 text-sky-900" : "border-[var(--portal-line)] hover:bg-slate-50"}`}
          >
            <span className="text-xl font-semibold tabular-nums">
              {item.id === "homework" && (homeworkLoading || homeworkError)
                ? "—"
                : number(item.rows.length)}
            </span>
            <span className="text-xs font-medium">{item.label}</span>
          </button>
        ))}
      </div>
      {hasHomework &&
        (homeworkError ? (
          <p role="alert" className="mt-3">
            {tr("Could not load homework. Try again.")}{" "}
            <button className="min-h-11 text-sky-700 underline" onClick={retryHomework}>
              {tr("Retry homework")}
            </button>
          </p>
        ) : (
          homeworkLoading && (
            <p role="status" className="mt-3">
              {tr("Loading homework…")}
            </p>
          )
        ))}
      {filter === "homework" && (
        <p className="mt-3 text-xs text-slate-600">{tr("Not completed or below expectations")}</p>
      )}
      <h3 className="mt-5 font-semibold">
        {filter === "upcoming" ? tr("Upcoming lessons") : tr("Lesson history")}
      </h3>
      {rows.slice(0, limit).map((lesson) => (
        <div
          key={lesson.lessonId}
          className={`${rowClass} flex flex-wrap items-start gap-x-4 gap-y-2`}
        >
          <div className="min-w-0 flex-1 basis-48">
            <p className={muted}>{lessonTime(lesson.startsAt, intlLocale)}</p>
            <p className="font-medium">{lesson.lessonTitle}</p>
            <p className={muted}>{lesson.className}</p>
          </div>
          {filter !== "upcoming" && (
            <div className="flex flex-wrap gap-3">
              <div className="min-w-20">
                <p className={muted}>{tr("Attendance")}</p>
                <p
                  className={
                    lesson.status === "absent"
                      ? "font-medium text-red-700"
                      : lesson.status === "late"
                        ? "font-medium text-amber-800"
                        : "font-medium"
                  }
                >
                  {lesson.status ? tr(marked[lesson.status]) : tr("Unmarked")}
                </p>
              </div>
              {lesson.homeworkEnabled && (
                <div className="min-w-24">
                  <p className={muted}>{tr("Homework")}</p>
                  <p
                    className={
                      lesson.homework === "poor" || lesson.homework === "incomplete"
                        ? "font-medium text-amber-800"
                        : "font-medium"
                    }
                  >
                    {lesson.homework ? tr(statusMeta[lesson.homework].shortLabel) : "—"}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      {!rows.length && !(filter === "homework" && (homeworkLoading || homeworkError)) && (
        <p className="py-4 text-slate-600">{tr("No lessons match this filter.")}</p>
      )}
      {rows.length > limit && (
        <button
          className="min-h-11 text-sky-800 hover:underline"
          onClick={() => setLimit(limit + 8)}
        >
          {tr("Show {count} more", { count: Math.min(8, rows.length - limit) })}
        </button>
      )}
    </>
  );
}

function Performance({ entry, records }: ProfileProps) {
  const { tr, intlLocale, number } = usePortalI18n();
  const [exams, setExams] = useState<Assessment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const enabled =
    !!records.snapshot && entry.cohorts.some((c) => c.learningFeatures?.exams !== false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setFailed(false);
    setExams(null);
    const ids = entry.cohorts.filter((c) => c.learningFeatures?.exams !== false).map((c) => c.id);
    void loadStudentAssessments(entry.person.id, ids)
      .then((data) => {
        if (live) setExams(data.filter((a) => ids.includes(a.class_id)));
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [enabled, entry, retry]);
  const scores = records.classwork
    .filter(
      (r) =>
        r.studentId === entry.person.id &&
        entry.cohorts.some((c) => c.id === r.classId && c.learningFeatures?.classwork !== false),
    )
    .sort((a, b) => b.month.localeCompare(a.month));
  const results = exams?.flatMap((exam) =>
    (["midterm", "final"] as const).flatMap((key) => {
      const score = exam[`${key}_score`];
      const locked = evaluationLocked(exam, key);
      if (!locked && score == null) return [];
      return (
        <div className={rowClass} key={exam.class_id + key}>
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-medium">{tr(labels[key])}</span>
            <strong>{locked ? tr("Awaiting evaluation") : `${number(Number(score))}%`}</strong>
          </div>
          <p className={muted}>{entry.cohorts.find((c) => c.id === exam.class_id)?.name}</p>
        </div>
      );
    }),
  );
  return (
    <>
      <h3 className="mt-5 font-semibold">{tr("Classwork scores")}</h3>
      {!scores.length && <p className="mt-3 text-slate-600">{tr("No classwork scores yet.")}</p>}
      {scores.map((row) => {
        const cohort = entry.cohorts.find((c) => c.id === row.classId)!;
        return (
          <div key={row.classId + row.subjectId + row.month} className={rowClass}>
            <div className="flex justify-between gap-2 font-medium">
              <span>
                {cohort.subjects.find((s) => s.id === row.subjectId)?.name ?? tr("Classwork")}
              </span>
              <strong>{number(row.score)}%</strong>
            </div>
            <p className={muted}>
              {formatDisplayDate(row.month + "-01", intlLocale, { month: "long", year: "numeric" })}{" "}
              · {cohort.name}
            </p>
            {row.note && <p className="mt-2 whitespace-pre-wrap">{row.note}</p>}
          </div>
        );
      })}
      {enabled && (
        <>
          <h3 className="mt-5 font-semibold">{tr("Exams")}</h3>
          {failed ? (
            <p role="alert">
              {tr("Could not load exam results.")}{" "}
              <button
                className="min-h-11 text-sky-700 underline"
                onClick={() => setRetry(retry + 1)}
              >
                {tr("Try again")}
              </button>
            </p>
          ) : !results ? (
            <p role="status">{tr("Loading {section}…", { section: tr("Exams") })}</p>
          ) : results.length ? (
            results
          ) : (
            <p className="mt-3 text-slate-600">{tr("No exam results yet.")}</p>
          )}
        </>
      )}
    </>
  );
}

function Billing({ entry, records }: ProfileProps) {
  const { tr, intlLocale } = usePortalI18n();
  const { snapshot, role } = records;
  const money = (value: number, currency: string) => formatCourseMoney(value, currency, intlLocale);
  if (role === "teacher")
    return entry.cohorts.map((c) => {
      const accounts = snapshot?.studentBilling?.filter(
        (a) => a.studentId === entry.person.id && a.courseId === c.engineId,
      );
      return accounts?.length ? (
        <div key={c.id} className={rowClass}>
          <h3 className="font-semibold">{c.name}</h3>
          <TeacherStudentBilling accounts={accounts} />
        </div>
      ) : null;
    });
  if (!snapshot)
    return (
      <p className="mt-4">
        {tr("Paid through")} · {entry.person.paidThrough}
      </p>
    );
  if (!entry.billing.length) return <p className="mt-4">{tr("No billing activity yet.")}</p>;
  return (
    <>
      <div className="mt-4 rounded-2xl bg-sky-50 p-4">
        <h3 className="font-semibold">{tr("Current balance")}</h3>
        {entry.totals.map((b) => (
          <p key={b.currency} className="my-1 text-2xl font-semibold text-sky-800 tabular-nums">
            {money(b.amount, b.currency)}
          </p>
        ))}
        <p className={muted}>
          {tr(
            "Current balance includes prepaid tuition across all cohorts in the same currency. Amounts cover priced tuition only.",
          )}
        </p>
      </div>
      {entry.billing.map((account) => (
        <div className={rowClass} key={account.courseId + account.currency}>
          <h3 className="font-medium">
            {snapshot.state.courses.find((c) => c.id === account.courseId)?.name ?? tr("Cohort")} ·{" "}
            {account.currency}
          </h3>
          <dl className="mt-3 grid gap-3 @[25rem]:grid-cols-3">
            <div>
              <dt className={muted}>{tr("Due now")}</dt>
              <dd className={account.dueNow > 0 ? "font-semibold text-amber-800" : "font-semibold"}>
                {money(account.dueNow, account.currency)}
              </dd>
            </div>
            <div>
              <dt className={muted}>{tr("Unpaid tuition")}</dt>
              <dd>{money(account.outstanding, account.currency)}</dd>
            </div>
            <div>
              <dt className={muted}>{tr("Paid through")}</dt>
              <dd>
                {account.paidThrough
                  ? formatDisplayDate(account.paidThrough, intlLocale)
                  : tr("No covered tuition")}
              </dd>
            </div>
          </dl>
        </div>
      ))}
    </>
  );
}

function Enrollments({ entry, records }: ProfileProps) {
  const { tr, intlLocale } = usePortalI18n();
  const range = (p: { from: string; until: string | null }) =>
    `${formatDisplayDate(p.from, intlLocale)} – ${p.until ? formatDisplayDate(addDays(p.until, -1), intlLocale) : tr("Ongoing")}`;
  if (!entry.cohorts.length) return <p className="mt-4">{tr("Unassigned")}</p>;
  return entry.cohorts.map((c) => {
    const enrollments = records.snapshot?.state.enrollments.filter(
      (e) => e.studentId === entry.person.id && e.courseId === c.engineId,
    );
    return (
      <div className={rowClass} key={c.id}>
        <h3 className="font-semibold">{c.name}</h3>
        <p className={muted}>
          {[c.language, c.level, ...c.subjects.map((s) => s.name)].filter(Boolean).join(" · ")}
        </p>
        {enrollments?.map((e) => (
          <div className="mt-2" key={e.id}>
            <p>{range(e)}</p>
            {e.pauses.map((p) => (
              <p key={p.from} className="text-amber-800">
                {tr("Pause")} · {range(p)}
              </p>
            ))}
          </div>
        ))}
      </div>
    );
  });
}

export function StaffStudentProfile({ entry, records }: ProfileProps) {
  const { tr } = usePortalI18n();
  const [tab, setTab] = useState("Lessons");
  const billing =
    records.role === "admin" ||
    records.snapshot?.studentBilling?.some(
      (a) =>
        a.studentId === entry.person.id && entry.cohorts.some((c) => c.engineId === a.courseId),
    );
  const sections = ["Lessons", "Performance", "Cohorts", ...(billing ? ["Billing"] : [])];
  return (
    <div className="@container">
      <div className="mt-4 flex flex-wrap gap-x-2 border-b border-[var(--portal-line)] text-xs @[19rem]:gap-x-4 @[19rem]:text-sm">
        {sections.map((section) => (
          <button
            key={section}
            aria-pressed={tab === section}
            onClick={() => setTab(section)}
            className="min-h-11 border-b-2 border-transparent font-medium text-slate-600 hover:text-sky-800 aria-pressed:border-sky-600 aria-pressed:text-sky-800"
          >
            {tr(section)}
          </button>
        ))}
      </div>
      {tab === "Performance" ? (
        <Performance entry={entry} records={records} />
      ) : tab === "Cohorts" ? (
        <Enrollments entry={entry} records={records} />
      ) : tab === "Billing" && billing ? (
        <Billing entry={entry} records={records} />
      ) : (
        <Lessons entry={entry} records={records} />
      )}
    </div>
  );
}

export function TeacherProfile({
  entry,
  snapshot,
}: {
  entry: TeacherEntry;
  snapshot: CoursePortalSnapshot | null;
}) {
  const { tr, count, intlLocale } = usePortalI18n();
  const next = new Map<string, string>();
  for (const lesson of snapshot?.state.sessions ?? []) {
    if (
      lesson.status !== "planned" ||
      !lesson.teachers.includes(entry.person.id) ||
      Date.parse(lesson.startsAt) < Date.now()
    )
      continue;
    const current = next.get(lesson.courseId);
    if (!current || Date.parse(lesson.startsAt) < Date.parse(current))
      next.set(lesson.courseId, lesson.startsAt);
  }
  return (
    <div className="mt-5">
      <h3 className="font-semibold">
        {count("cohorts", entry.cohorts.length)} ·{" "}
        {count(
          "subjects",
          [...entry.subjects.values()].reduce((n, s) => n + s.size, 0),
        )}
      </h3>
      {!entry.cohorts.length && (
        <p className="mt-4 text-slate-600">{tr("No subject assignments yet")}</p>
      )}
      {entry.cohorts.map((c) => {
        const startsAt = next.get(c.engineId ?? "");
        const manager = snapshot?.state.courses
          .find((course) => course.id === c.engineId)
          ?.managerIds?.includes(entry.person.id);
        return (
          <div key={c.id} className={rowClass}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="font-semibold">{c.name}</h4>
              <span className={muted}>{count("students", c.studentIds.length)}</span>
            </div>
            {manager && <p className="text-sky-800">{tr("Cohort manager")}</p>}
            <p>{[...entry.subjects.get(c)!].join(" · ") || tr("No subject assignments yet")}</p>
            {startsAt && (
              <p className={muted}>
                {tr("Next lesson")} · {lessonTime(startsAt, intlLocale)}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
