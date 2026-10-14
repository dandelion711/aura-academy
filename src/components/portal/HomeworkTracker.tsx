import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpenCheck,
  Check,
  ChevronsUpDown,
  CircleAlert,
  MinusCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { ClassRecord } from "@/lib/portal-data";
import type { HomeworkRecord, HomeworkStatus } from "@/lib/portal-workflows";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { StatusMixChart, type StatusMixItem } from "./StatusMixChart";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const statusMeta: Record<
  HomeworkStatus,
  { label: string; shortLabel: string; style: string; icon: typeof Check }
> = {
  completed: {
    label: "Completed",
    shortLabel: "Done",
    style: "bg-emerald-100 text-emerald-700",
    icon: Check,
  },
  incomplete: {
    label: "Not completed",
    shortLabel: "Not done",
    style: "bg-red-100 text-red-700",
    icon: CircleAlert,
  },
  poor: {
    label: "Completed poorly",
    shortLabel: "Poor",
    style: "bg-amber-100 text-amber-700",
    icon: CircleAlert,
  },
  not_assigned: {
    label: "No homework assigned",
    shortLabel: "None set",
    style: "bg-slate-200 text-slate-600",
    icon: MinusCircle,
  },
};

function formatLessonDate(intlLocale: string, value: string) {
  return new Intl.DateTimeFormat(intlLocale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`portal-card rounded-[26px] p-5 sm:p-6 ${className}`}>{children}</div>;
}

export function HomeworkTracker({
  classes,
  records,
  onChange,
  embedded = false,
}: {
  classes: ClassRecord[];
  records: HomeworkRecord[];
  onChange: (recordIds: string[], status: HomeworkStatus) => Promise<void>;
  embedded?: boolean;
}) {
  const { tr, intlLocale, count } = usePortalI18n();

  const lessonGroups = useMemo(() => {
    const groups = new Map<string, HomeworkRecord[]>();
    records
      .filter((record) => classes.some((item) => item.id === record.classId))
      .forEach((record) =>
        groups.set(record.lessonId, [...(groups.get(record.lessonId) ?? []), record]),
      );
    return [...groups.values()].sort(
      (a, b) => new Date(b[0].startsAt).getTime() - new Date(a[0].startsAt).getTime(),
    );
  }, [classes, records]);
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id ?? "");
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activeClassId = embedded ? classes[0]?.id : selectedClassId;
  const activeClass = classes.find((classRecord) => classRecord.id === activeClassId) ?? classes[0];
  const visibleLessonGroups = lessonGroups.filter((group) => group[0].classId === activeClass?.id);
  const selected = visibleLessonGroups.find((group) => group[0].lessonId === selectedLessonId);
  const selectedDayGroups = selectedDate
    ? visibleLessonGroups.filter((group) => localDateKey(group[0].startsAt) === selectedDate)
    : [];
  const updateStatus = async (
    recordIds: string[],
    status: HomeworkStatus,
    successMessage?: string,
  ) => {
    try {
      await onChange(recordIds, status);
      if (successMessage) toast.success(successMessage);
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not update homework")));
    }
  };

  if (!lessonGroups.length) {
    return (
      <Panel>
        <p className="text-sm font-semibold">{tr("No scheduled lessons yet")}</p>
        <p className="mt-2 text-sm text-slate-500">
          {tr("Homework registers are created automatically as lessons appear on the schedule.")}
        </p>
      </Panel>
    );
  }

  return (
    <>
      {!embedded && (
        <div className="mb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {tr("Lesson follow-through")}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {tr("Homework tracker")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {tr(
              "A register is created from every scheduled lesson. Upcoming lessons are shown as scheduled. Record completion exceptions after class.",
            )}
          </p>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
        <Panel className="h-fit">
          {!embedded && (
            <div className="mb-5 border-b border-slate-100 pb-5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {tr("Class")}
              </p>
              <Popover open={classPickerOpen} onOpenChange={setClassPickerOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={classPickerOpen}
                    className="h-11 w-full justify-between rounded-xl bg-white px-4 font-normal"
                  >
                    <span className="truncate">{activeClass?.name ?? tr("Choose a class")}</span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-[var(--radix-popover-trigger-width)] p-0"
                >
                  <Command>
                    <CommandInput placeholder={tr("Search every class…")} />
                    <CommandList>
                      <CommandEmpty>{tr("No class found.")}</CommandEmpty>
                      <CommandGroup>
                        {classes.map((classRecord) => (
                          <CommandItem
                            key={classRecord.id}
                            value={`${classRecord.name} ${classRecord.level} ${classRecord.language}`}
                            onSelect={() => {
                              setSelectedClassId(classRecord.id);
                              setSelectedDate(null);
                              setSelectedLessonId("");
                              setClassPickerOpen(false);
                            }}
                          >
                            <Check
                              className={`h-4 w-4 ${activeClass?.id === classRecord.id ? "opacity-100" : "opacity-0"}`}
                            />
                            <span className="min-w-0 flex-1 truncate">{classRecord.name}</span>
                            <span className="text-[10px] text-slate-400">{classRecord.level}</span>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          )}
          <div className="mb-5">
            <p className="text-sm font-semibold">{tr("Homework calendar")}</p>
            <p className="mt-1 text-xs text-slate-400">
              {tr("Select a lesson day to review completion and record exceptions.")}
            </p>
          </div>
          <AttendanceCalendar
            mode="homework"
            selectedDate={selectedDate}
            entries={visibleLessonGroups.map((group) => ({
              date: group[0].startsAt,
              status:
                Date.parse(group[0].startsAt) > Date.now()
                  ? "scheduled"
                  : group.every((item) => item.status === "not_assigned")
                    ? "neutral"
                    : group.some((item) => item.status === "incomplete" || item.status === "poor")
                      ? "incomplete"
                      : "complete",
              label: tr("{value0} · Exceptions: {value1}", {
                value0: group[0].subjectName,
                value1: group.filter((item) => item.status !== "completed").length,
              }),
            }))}
            onDateSelect={(date) => {
              const dayGroups = visibleLessonGroups.filter(
                (group) => localDateKey(group[0].startsAt) === date,
              );
              setSelectedDate(date);
              setSelectedLessonId(dayGroups[0]?.[0].lessonId ?? "");
            }}
          />
        </Panel>
        {selected ? (
          <Panel>
            {selectedDayGroups.length > 1 && (
              <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-100 pb-4">
                {selectedDayGroups.map((group) => (
                  <button
                    type="button"
                    key={group[0].lessonId}
                    onClick={() => setSelectedLessonId(group[0].lessonId)}
                    className={`rounded-full px-3 py-2 text-[10px] font-semibold transition ${selectedLessonId === group[0].lessonId ? "bg-[#173c5a] text-white" : "bg-slate-100 text-slate-500"}`}
                  >
                    {group[0].subjectName} ·{" "}
                    {new Date(group[0].startsAt).toLocaleTimeString(intlLocale, {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </button>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">{selected[0].subjectName}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {selected[0].className} · {tr(formatLessonDate(intlLocale, selected[0].startsAt))}{" "}
                  · {count("students", selected.length)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void updateStatus(
                      selected.map((item) => item.id),
                      "completed",
                      "Everyone marked completed",
                    );
                  }}
                  className="rounded-full"
                >
                  <Check className="mr-1 h-4 w-4" /> {tr("All completed")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void updateStatus(
                      selected.map((item) => item.id),
                      "not_assigned",
                      "Lesson marked as no homework assigned",
                    );
                  }}
                  className="rounded-full"
                >
                  <MinusCircle className="mr-1 h-4 w-4" /> {tr("No homework")}
                </Button>
              </div>
            </div>

            <div>
              {selected.map((record) => (
                <div
                  key={record.id}
                  className="flex flex-col gap-3 border-b border-slate-100 py-4 last:border-0 last:pb-0 lg:flex-row lg:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[11px] font-semibold text-sky-700">
                      {record.studentName
                        .split(" ")
                        .map((word) => word[0])
                        .join("")}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{record.studentName}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {Date.parse(record.startsAt) > Date.now()
                          ? tr("Scheduled")
                          : statusMeta[record.status].label}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-4">
                    {(Object.keys(statusMeta) as HomeworkStatus[]).map((status) => {
                      const option = statusMeta[status];
                      return (
                        <button
                          type="button"
                          key={status}
                          aria-pressed={record.status === status}
                          onClick={() => void updateStatus([record.id], status)}
                          className={`rounded-lg px-2.5 py-2 text-[10px] font-semibold transition-colors ${record.status === status ? option.style : "text-slate-500 hover:bg-white/70"}`}
                        >
                          {tr(option.shortLabel)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        ) : (
          <Panel className="flex min-h-64 items-center justify-center text-center">
            <div>
              <p className="text-sm font-semibold">{tr("Choose a lesson")}</p>
              <p className="mt-2 text-xs text-slate-400">
                {tr("Select a date on the calendar to update homework exceptions.")}
              </p>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}

export function StudentHomeworkHistory({
  records,
  summaryRecords,
}: {
  records: HomeworkRecord[];
  summaryRecords: HomeworkRecord[];
}) {
  const { tr, intlLocale } = usePortalI18n();

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const visible = [...records].sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );
  const now = Date.now();
  const mix: StatusMixItem[] = [
    { status: "completed", label: tr("Completed"), color: "#52a982", count: 0 },
    { status: "incomplete", label: tr("Not completed"), color: "#ef4444", count: 0 },
    { status: "poor", label: tr("Completed poorly"), color: "#f59e0b", count: 0 },
  ];
  for (const record of summaryRecords) {
    if (Date.parse(record.startsAt) > now || record.status === "not_assigned") continue;
    const item = mix.find((item) => item.status === record.status);
    if (item) item.count += 1;
  }
  const selectedRecords = selectedDate
    ? visible
        .filter((record) => localDateKey(record.startsAt) === selectedDate)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    : [];
  return (
    <>
      <div className="mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
          {tr("Learning habits")}
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
          {tr("Homework history")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          {tr("Nothing to upload or hunt for. This is your lesson-by-lesson completion record.")}
        </p>
      </div>
      <div className="mb-5 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <Panel>
          <p className="mb-1 text-sm font-semibold">{tr("Homework calendar")}</p>
          <p className="mb-5 text-xs text-slate-400">
            {tr("Select a lesson day to review homework across every subject.")}
          </p>
          <AttendanceCalendar
            mode="homework"
            selectedDate={selectedDate}
            onDateSelect={setSelectedDate}
            entries={visible.map((record) => ({
              date: record.startsAt,
              status:
                Date.parse(record.startsAt) > Date.now()
                  ? "scheduled"
                  : record.status === "not_assigned"
                    ? "neutral"
                    : record.status === "incomplete" || record.status === "poor"
                      ? "incomplete"
                      : "complete",
              label: `${record.subjectName} · ${
                Date.parse(record.startsAt) > Date.now()
                  ? tr("Scheduled")
                  : tr(statusMeta[record.status].label)
              }`,
            }))}
          />
        </Panel>
        <Panel>
          {selectedDate ? (
            <>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  aria-label={tr("Back to homework summary")}
                  title={tr("Back to homework summary")}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-slate-600 transition hover:bg-white hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div>
                  <p className="font-serif text-xl text-slate-900">
                    {new Date(`${selectedDate}T12:00:00`).toLocaleDateString(intlLocale, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {selectedRecords.length} {tr("subject")}
                    {selectedRecords.length === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <div className="mt-5 divide-y divide-slate-100">
                {selectedRecords.map((record) => {
                  const meta =
                    Date.parse(record.startsAt) > Date.now()
                      ? {
                          label: tr("Scheduled"),
                          icon: BookOpenCheck,
                          style: "bg-sky-50 text-sky-700",
                        }
                      : statusMeta[record.status];
                  return (
                    <div
                      key={record.id}
                      className="flex items-start justify-between gap-4 py-4 first:pt-1 last:pb-0"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{record.subjectName}</p>
                        <p className="mt-1 text-xs text-slate-400">
                          {new Date(record.startsAt).toLocaleTimeString(intlLocale, {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                          <span aria-hidden="true"> · </span>
                          {record.className}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-semibold ${meta.style}`}
                      >
                        {tr(meta.label)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">{tr("Homework mix")}</p>
              <p className="mt-1 text-xs text-slate-400">
                {tr("Homework states across past lessons with homework.")}
              </p>
              <StatusMixChart
                items={mix}
                totalLabel={tr("Lessons")}
                ariaLabel={tr("Homework mix: {value0}", {
                  value0: mix.map((item) => `${item.count} ${item.label}`).join(", "),
                })}
                emptyMessage={tr("No past lessons with homework yet")}
              />
            </>
          )}
        </Panel>
      </div>
      <ExpandableDataSection
        title={tr("Recent lessons")}
        description={tr("Homework completion history")}
        total={visible.length}
        initialCount={5}
        renderContent={(visibleCount) => (
          <div>
            {visible.slice(0, visibleCount).map((record) => {
              const meta =
                Date.parse(record.startsAt) > Date.now()
                  ? { label: tr("Scheduled"), icon: BookOpenCheck, style: "bg-sky-50 text-sky-700" }
                  : statusMeta[record.status];
              const Icon = meta.icon;
              return (
                <div
                  data-record-reveal
                  key={record.id}
                  className="flex items-center gap-4 border-b border-slate-100 py-4 last:border-0"
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.style}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{record.className}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {tr(formatLessonDate(intlLocale, record.startsAt))}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-semibold ${meta.style}`}
                  >
                    {tr(meta.label)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      />
    </>
  );
}
