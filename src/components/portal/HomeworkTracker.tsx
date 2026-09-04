import { useMemo, useState } from "react";
import { BookOpenCheck, Check, CircleAlert, MinusCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { ClassRecord } from "@/lib/portal-data";
import type { HomeworkRecord, HomeworkStatus } from "@/lib/portal-workflows";
import { ExpandableDataSection } from "./ExpandableDataSection";
import { Button } from "@/components/ui/button";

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

function formatLessonDate(value: string) {
  return new Intl.DateTimeFormat("en", {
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
  onChange: (recordIds: string[], status: HomeworkStatus) => void;
  embedded?: boolean;
}) {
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
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const selected = lessonGroups.find((group) => group[0].lessonId === selectedLessonId);

  if (!lessonGroups.length) {
    return (
      <Panel>
        <p className="text-sm font-semibold">No scheduled lessons yet</p>
        <p className="mt-2 text-sm text-slate-500">
          Homework registers are created automatically as lessons appear on the schedule.
        </p>
      </Panel>
    );
  }

  return (
    <>
      {!embedded && (
        <div className="mb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
            Lesson follow-through
          </p>
          <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
            Homework tracker
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            A register is created from every scheduled lesson. Everyone starts as completed—record
            only the exceptions after class.
          </p>
        </div>
      )}

      <Panel className="mb-5 !bg-[#e5f2ee]/80">
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-800">No setup or distribution needed</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              New lesson registers default every enrolled student to completed. “No homework” can be
              applied to the whole lesson in one click.
            </p>
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[330px_1fr]">
        <ExpandableDataSection
          title="Lesson registers"
          description="Open to browse recent lessons"
          total={lessonGroups.length}
          initialCount={5}
          className="h-fit"
          renderContent={(visibleCount) => (
            <div className="max-h-[620px] space-y-2 overflow-y-auto pt-2">
              {lessonGroups.slice(0, visibleCount).map((group) => {
                const lesson = group[0];
                const exceptions = group.filter((item) => item.status !== "completed").length;
                const isSelected = selected?.[0].lessonId === lesson.lessonId;
                return (
                  <button
                    type="button"
                    key={lesson.lessonId}
                    onClick={() => setSelectedLessonId(lesson.lessonId)}
                    className={`w-full rounded-2xl p-3 text-left transition ${isSelected ? "bg-[#173c5a] text-white" : "bg-white/60 hover:bg-white"}`}
                  >
                    <span className="block truncate text-xs font-semibold">{lesson.className}</span>
                    <span
                      className={`mt-1 block text-[11px] ${isSelected ? "text-sky-200" : "text-slate-400"}`}
                    >
                      {formatLessonDate(lesson.startsAt)}
                    </span>
                    <span
                      className={`mt-2 block text-[10px] ${exceptions ? "text-amber-500" : "text-emerald-500"}`}
                    >
                      {exceptions
                        ? `${exceptions} exception${exceptions === 1 ? "" : "s"}`
                        : "Everyone completed"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        />

        {selected ? (
          <Panel>
            <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">{selected[0].className}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {formatLessonDate(selected[0].startsAt)} · {selected.length} students
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onChange(
                      selected.map((item) => item.id),
                      "completed",
                    );
                    toast.success("Everyone marked completed");
                  }}
                  className="rounded-full"
                >
                  <Check className="mr-1 h-4 w-4" /> All completed
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onChange(
                      selected.map((item) => item.id),
                      "not_assigned",
                    );
                    toast.success("Lesson marked as no homework assigned");
                  }}
                  className="rounded-full"
                >
                  <MinusCircle className="mr-1 h-4 w-4" /> No homework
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
                        {statusMeta[record.status].label}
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
                          onClick={() => onChange([record.id], status)}
                          className={`rounded-lg px-2.5 py-2 text-[10px] font-semibold transition-colors ${record.status === status ? option.style : "text-slate-500 hover:bg-white/70"}`}
                        >
                          {option.shortLabel}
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
              <p className="text-sm font-semibold">Choose a lesson</p>
              <p className="mt-2 text-xs text-slate-400">
                Expand the register list to update homework exceptions.
              </p>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}

export function StudentHomeworkHistory({ records }: { records: HomeworkRecord[] }) {
  const visible = [...records].sort(
    (a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
  );
  const completed = visible.filter((item) => item.status === "completed").length;
  const assigned = visible.filter((item) => item.status !== "not_assigned").length;
  const completionRate = assigned ? Math.round((completed / assigned) * 100) : 100;
  return (
    <>
      <div className="mb-7">
        <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
          Learning habits
        </p>
        <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
          Homework history
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Nothing to upload or hunt for. This is your lesson-by-lesson completion record.
        </p>
      </div>
      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <Panel className="!bg-[#173c5a] text-white">
          <p className="text-xs uppercase tracking-wider text-sky-200">Completion rate</p>
          <p className="mt-3 font-serif text-4xl">{completionRate}%</p>
          <p className="mt-2 text-xs text-slate-300">Across {assigned} lessons with homework</p>
        </Panel>
        <Panel>
          <BookOpenCheck className="h-5 w-5 text-violet-700" />
          <p className="mt-5 text-sm font-semibold">Simple by design</p>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Your teacher records only exceptions after each class. There are no submissions or due
            date queues here.
          </p>
        </Panel>
      </div>
      <ExpandableDataSection
        title="Recent lessons"
        description="Homework completion history"
        total={visible.length}
        initialCount={5}
        renderContent={(visibleCount) => (
          <div>
            {visible.slice(0, visibleCount).map((record) => {
              const meta = statusMeta[record.status];
              const Icon = meta.icon;
              return (
                <div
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
                      {formatLessonDate(record.startsAt)}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[10px] font-semibold ${meta.style}`}
                  >
                    {meta.label}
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
