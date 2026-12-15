import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import type {
  AttendanceStatus,
  ClassRecord,
  LessonAttendanceRecord,
  MonthlyClassworkRecord,
  StudentRecord,
} from "@/lib/portal-data";
import { GlassButton } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { PerformanceEditor } from "./MonthlyEvaluations";
import { classesByNextLesson, fieldClass, PageHeader, Panel } from "./StaffPortalPrimitives";
import { useStudentGlass } from "./StudentPortalShared";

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
  glass,
}: {
  status: AttendanceStatus | null;
  onChange: (status: AttendanceStatus) => void;
  saving: boolean;
  glass: boolean;
}) {
  const { tr } = usePortalI18n();

  const options: AttendanceStatus[] = ["present", "late", "absent", "excused"];
  const activeTone: Record<AttendanceStatus, string> = {
    present: "bg-emerald-600 text-white shadow-sm",
    late: "bg-amber-500 text-slate-950 shadow-sm",
    absent: "bg-red-600 text-white shadow-sm",
    excused: "bg-sky-600 text-white shadow-sm",
  };
  return (
    <div
      className={`grid grid-cols-4 gap-1 rounded-2xl p-1 ${
        glass ? "border border-[var(--lg-separator)] bg-[var(--lg-within)]" : "bg-slate-100"
      }`}
    >
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={status === option}
          disabled={saving}
          onClick={() => onChange(option)}
          className={`min-h-11 rounded-xl px-2.5 py-2 text-xs font-semibold capitalize transition-[transform,background-color,color] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:cursor-wait disabled:opacity-60 ${
            status === option
              ? activeTone[option]
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          }`}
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
  glass,
}: {
  records: LessonAttendanceRecord[];
  onSave: (lessonId: string, studentId: string, status: AttendanceStatus) => Promise<void>;
  renderLessonActions?: (record: LessonAttendanceRecord, disabled: boolean) => ReactNode;
  glass: boolean;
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
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
              {record.studentName
                .split(" ")
                .map((word) => word[0])
                .join("")}
            </span>
            <div>
              <p className="text-sm font-medium text-slate-800">{record.studentName}</p>
              <p className="text-xs text-slate-400">
                {record.level} · {tr(lessonDate(intlLocale, record.startsAt))}
              </p>
            </div>
          </div>
          <StatusButtons
            status={statuses[record.studentId] ?? null}
            saving={savingStudents.has(record.studentId)}
            glass={glass}
            onChange={(status) => void selectStatus(record, status)}
          />
        </div>
      ))}
    </Panel>
  );
}

export function AttendanceManager({
  records,
  onSave,
  renderLessonActions,
  calendarAction,
  embedded = false,
}: {
  records: LessonAttendanceRecord[];
  onSave: (lessonId: string, studentId: string, status: AttendanceStatus) => Promise<void>;
  renderLessonActions?: (record: LessonAttendanceRecord, disabled: boolean) => ReactNode;
  calendarAction?: ReactNode;
  embedded?: boolean;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const lessonGroups = useMemo(() => {
    const groups = new Map<string, LessonAttendanceRecord[]>();
    for (const record of records) {
      let list = groups.get(record.lessonId);
      if (!list) {
        list = [];
        groups.set(record.lessonId, list);
      }
      list.push(record);
    }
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
      {!embedded && <PageHeader eyebrow={tr("Lesson history")} title={tr("Attendance")} />}
      {lessonGroups.length ? (
        <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
          <Panel className="h-fit">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{tr("Register calendar")}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {tr("Blue dates are scheduled lessons. Amber dates still need marking.")}
                </p>
              </div>
              {calendarAction}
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
                    {selectedDayGroups.map((group) => {
                      const label = `${group[0].className} · ${new Date(
                        group[0].startsAt,
                      ).toLocaleTimeString(intlLocale, {
                        hour: "2-digit",
                        minute: "2-digit",
                        timeZoneName: "short",
                      })}`;
                      const isSelected = selectedLesson === group[0].lessonId;
                      return glass ? (
                        <GlassButton
                          key={group[0].lessonId}
                          type="button"
                          size="sm"
                          variant={isSelected ? "filled" : "glass"}
                          className="min-h-11"
                          onClick={() => setSelectedLesson(group[0].lessonId)}
                        >
                          {label}
                        </GlassButton>
                      ) : (
                        <button
                          type="button"
                          key={group[0].lessonId}
                          onClick={() => setSelectedLesson(group[0].lessonId)}
                          className={`rounded-full px-3 py-2 text-[10px] font-semibold transition ${isSelected ? "bg-[#173c5a] text-white" : "bg-slate-100 text-slate-500"}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </Panel>
              )}
              <LessonRegister
                key={selected[0].lessonId}
                records={selected}
                onSave={onSave}
                renderLessonActions={renderLessonActions}
                glass={glass}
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
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{tr("No scheduled lessons yet")}</p>
              <p className="mt-2 text-sm text-slate-500">
                {tr("Registers appear here once lessons are scheduled.")}
              </p>
            </div>
            {calendarAction}
          </div>
        </Panel>
      )}
    </>
  );
}

export function PerformanceWorkspace({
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
  const glass = useStudentGlass();

  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? "");
  const selectedClass =
    classes.find((classRecord) => classRecord.id === selectedClassId) ?? classes[0];
  const classStudents = selectedClass
    ? students.filter((student) => student.cohortIds.includes(selectedClass.id))
    : [];

  if (!selectedClass) {
    return (
      <>
        <PageHeader eyebrow={tr("Academic progress")} title={tr("Performance")} />
        <Panel>
          <p className="text-sm font-semibold">{tr("No cohorts available")}</p>
          <p className="mt-2 text-sm text-slate-500">
            {tr("Performance records will appear after a cohort is assigned.")}
          </p>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={tr("Academic progress")}
        title={tr("Performance")}
        action={
          glass ? (
            <label className="student-heading-class">
              <span>{tr("Choose a cohort")}</span>
              <GlassClassSelect
                label={tr("Choose a cohort")}
                value={selectedClass.id}
                onValueChange={setSelectedClassId}
                options={classesByNextLesson(classes).map((classRecord) => ({
                  value: classRecord.id,
                  label: `${classRecord.name} · ${classRecord.level}`,
                }))}
              />
            </label>
          ) : undefined
        }
      />
      {!glass && (
        <Panel className="mb-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-semibold">{tr("Choose a cohort")}</p>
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
      )}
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
