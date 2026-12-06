import type { ReactNode } from "react";
import { classScheduleSlots, type ClassRecord } from "@/lib/portal-data";
import { OverviewWidgetMaterial } from "./OverviewWidgetMaterial";
import { useStudentGlass } from "./StudentPortalShared";
import { WidgetBoundary, type WidgetStatus } from "./WidgetBoundary";

export const fieldClass = "h-11 rounded-xl border-slate-200 bg-white/80 shadow-none";

export function classesByNextLesson(classes: ClassRecord[], now = new Date()) {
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

export function PageHeader({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow: string;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  const heading = (
    <div data-motion-enter className="portal-page-heading mb-7">
      <p className="text-[11px] font-semibold uppercase tracking-[0.19em] text-sky-700">
        {eyebrow}
      </p>
      <h1 className="mt-2 font-serif text-3xl font-light tracking-tight text-slate-900 sm:text-4xl">
        {title}
      </h1>
      {body && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{body}</p>}
    </div>
  );
  return action ? (
    <div className="student-page-heading">
      {heading}
      {action}
    </div>
  ) : (
    heading
  );
}

export function Panel({
  className = "",
  children,
  status,
  label = "Overview",
  overview = false,
}: {
  className?: string;
  children: ReactNode;
  status?: WidgetStatus;
  label?: string;
  overview?: boolean;
}) {
  const glass = useStudentGlass();
  const overviewGlass = overview && glass;
  const overviewClass = overviewGlass ? "portal-overview-widget relative isolate" : "";
  if (status)
    return (
      <WidgetBoundary
        {...status}
        label={label}
        className={`portal-card rounded-[22px] p-5 sm:p-6 ${overviewClass} ${className}`.trim()}
      >
        {overviewGlass && <OverviewWidgetMaterial />}
        {children}
      </WidgetBoundary>
    );
  return (
    <div
      data-motion-enter
      className={`portal-card rounded-[22px] p-5 sm:p-6 ${overviewClass} ${className}`.trim()}
    >
      {overviewGlass && <OverviewWidgetMaterial />}
      {children}
    </div>
  );
}
