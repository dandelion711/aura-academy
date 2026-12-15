import { usePortalI18n } from "@/i18n/PortalI18n";
import { localDateKey } from "@/lib/course-platform/portal-adapter";
import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, MinusCircle } from "lucide-react";
import { toast } from "sonner";
import type { ClassRecord } from "@/lib/portal-data";
import type { HomeworkRecord, HomeworkStatus } from "@/lib/portal-workflows";
import { AttendanceCalendar } from "./AttendanceCalendar";
import { Button } from "@/components/ui/button";
import { GlassButton } from "@/components/ui/portal-glass";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

import { statusMeta, formatLessonDate } from "./homework-shared";
import { Panel } from "./HomeworkPanel";
import { useStudentGlass } from "./StudentPortalShared";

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
  const glass = useStudentGlass();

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
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const [bulkPendingStatus, setBulkPendingStatus] = useState<HomeworkStatus | null>(null);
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
    const isBulk = Boolean(successMessage);
    if (isBulk) setBulkPendingStatus(status);
    setPendingIds((current) => {
      const next = new Set(current);
      recordIds.forEach((id) => next.add(id));
      return next;
    });
    try {
      await onChange(recordIds, status);
      if (successMessage) toast.success(successMessage);
    } catch (error) {
      toast.error(tr(error instanceof Error ? error.message : tr("Could not update homework")));
    } finally {
      if (isBulk) setBulkPendingStatus(null);
      setPendingIds((current) => {
        const next = new Set(current);
        recordIds.forEach((id) => next.delete(id));
        return next;
      });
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
        <div data-motion-enter className="portal-page-heading mb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            {tr("Lesson follow-through")}
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            {tr("Homework tracker")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {tr("Select a lesson on the calendar to update homework status.")}
          </p>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
        <Panel className="h-fit">
          {!embedded && (
            <div className="mb-5 border-b border-slate-100 pb-5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {tr("Cohort")}
              </p>
              <Popover open={classPickerOpen} onOpenChange={setClassPickerOpen}>
                <PopoverTrigger asChild>
                  {glass ? (
                    <button
                      type="button"
                      role="combobox"
                      aria-expanded={classPickerOpen}
                      className="aura-glass aura-glass-field-trigger w-full"
                    >
                      <span className="truncate">{activeClass?.name ?? tr("Choose a cohort")}</span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                    </button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={classPickerOpen}
                      className="h-11 w-full justify-between rounded-xl bg-white px-4 font-normal"
                    >
                      <span className="truncate">{activeClass?.name ?? tr("Choose a cohort")}</span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" />
                    </Button>
                  )}
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className={`w-[var(--radix-popover-trigger-width)] p-0 ${
                    glass ? "aura-glass aura-glass-popover" : ""
                  }`}
                >
                  <Command>
                    <CommandInput placeholder={tr("Search cohorts…")} />
                    <CommandList>
                      <CommandEmpty>{tr("No cohort found.")}</CommandEmpty>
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
              label: tr("{value0} · {value1} not completed", {
                value0: group[0].subjectName,
                value1: group.filter(
                  (item) => item.status === "incomplete" || item.status === "poor",
                ).length,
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
                {selectedDayGroups.map((group) => {
                  const label = `${group[0].subjectName} · ${new Date(
                    group[0].startsAt,
                  ).toLocaleTimeString(intlLocale, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`;
                  const isSelected = selectedLessonId === group[0].lessonId;
                  return glass ? (
                    <GlassButton
                      key={group[0].lessonId}
                      type="button"
                      size="sm"
                      variant={isSelected ? "filled" : "glass"}
                      className="min-h-11"
                      onClick={() => setSelectedLessonId(group[0].lessonId)}
                    >
                      {label}
                    </GlassButton>
                  ) : (
                    <button
                      type="button"
                      key={group[0].lessonId}
                      onClick={() => setSelectedLessonId(group[0].lessonId)}
                      className={`rounded-full px-3 py-2 text-[10px] font-semibold transition ${isSelected ? "bg-[#173c5a] text-white" : "bg-slate-100 text-slate-500"}`}
                    >
                      {label}
                    </button>
                  );
                })}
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
                {glass ? (
                  <>
                    <GlassButton
                      type="button"
                      variant="glass"
                      size="md"
                      className="min-h-11"
                      loading={bulkPendingStatus === "completed"}
                      disabled={bulkPendingStatus !== null}
                      icon={<Check className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => {
                        void updateStatus(
                          selected.map((item) => item.id),
                          "completed",
                          tr("Everyone marked completed"),
                        );
                      }}
                    >
                      {tr("All completed")}
                    </GlassButton>
                    <GlassButton
                      type="button"
                      variant="glass"
                      size="md"
                      className="min-h-11"
                      loading={bulkPendingStatus === "not_assigned"}
                      disabled={bulkPendingStatus !== null}
                      icon={<MinusCircle className="h-4 w-4" aria-hidden="true" />}
                      onClick={() => {
                        void updateStatus(
                          selected.map((item) => item.id),
                          "not_assigned",
                          tr("Marked as no homework"),
                        );
                      }}
                    >
                      {tr("No homework")}
                    </GlassButton>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        void updateStatus(
                          selected.map((item) => item.id),
                          "completed",
                          tr("Everyone marked completed"),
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
                          tr("Marked as no homework"),
                        );
                      }}
                      className="rounded-full"
                    >
                      <MinusCircle className="mr-1 h-4 w-4" /> {tr("No homework")}
                    </Button>
                  </>
                )}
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
                          : tr(statusMeta[record.status].label)}
                      </p>
                    </div>
                  </div>
                  <div
                    aria-busy={pendingIds.has(record.id) || undefined}
                    className={`grid grid-cols-2 gap-1 rounded-2xl p-1 sm:grid-cols-4 ${
                      glass
                        ? "border border-[var(--lg-separator)] bg-[var(--lg-within)]"
                        : "bg-slate-100"
                    }`}
                  >
                    {(Object.keys(statusMeta) as HomeworkStatus[]).map((status) => {
                      const option = statusMeta[status];
                      return (
                        <button
                          type="button"
                          key={status}
                          aria-pressed={record.status === status}
                          disabled={pendingIds.has(record.id)}
                          onClick={() => void updateStatus([record.id], status)}
                          className={`min-h-11 rounded-xl px-3 py-2 text-xs font-semibold transition-[transform,background-color,color] duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:cursor-wait disabled:opacity-60 ${
                            record.status === status
                              ? option.style
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          }`}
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
                {tr("Select a date on the calendar to update homework.")}
              </p>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
