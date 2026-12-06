import NumberFlow, { type NumberFlowProps } from "@number-flow/react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  Clock3,
  Sparkles,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import "./student-overview-widgets.css";

export type RollingNumberProps = {
  value: number;
  locales?: string;
  format?: Intl.NumberFormatOptions;
  className?: string;
  respectMotionPreference?: boolean;
};

/** SSR-safe rolling number powered by @number-flow/react. */
export function RollingNumber({
  value,
  locales,
  format,
  className,
  respectMotionPreference = true,
}: RollingNumberProps) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return (
    <NumberFlow
      value={safeValue}
      locales={locales}
      format={format as NumberFlowProps["format"]}
      respectMotionPreference={respectMotionPreference}
      className={cn("student-rolling-number", className)}
    />
  );
}

export type RollingPercentProps = {
  value: number;
  locales?: string;
  format?: Intl.NumberFormatOptions;
  className?: string;
  respectMotionPreference?: boolean;
};

/** Animated numeric percentage paired with a lighter, scaled `%` glyph. */
export function RollingPercent({
  value,
  locales,
  format,
  className,
  respectMotionPreference = true,
}: RollingPercentProps) {
  return (
    <span className={cn("student-rolling-percent", className)}>
      <RollingNumber
        value={value}
        locales={locales}
        format={format}
        respectMotionPreference={respectMotionPreference}
      />
      <span className="student-metric-percent-sign">%</span>
    </span>
  );
}

export type MetricRingSegment = {
  key: string;
  value: number;
  color: string;
};

export type MetricRingProps = {
  size?: number;
  strokeWidth?: number;
  segments: MetricRingSegment[];
  percent: number | null;
  locale?: string;
  ariaLabel: string;
  className?: string;
};

/** Compact segmented SVG circular gauge with a clean numeric percentage center. */
export function MetricRing({
  size = 92,
  strokeWidth = 8,
  segments,
  percent,
  locale,
  ariaLabel,
  className,
}: MetricRingProps) {
  const center = size / 2;
  const radius = Math.max(1, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;

  const nonZeroSegments = segments.filter(
    (segment) => Number.isFinite(segment.value) && segment.value > 0,
  );
  const total = nonZeroSegments.reduce((sum, segment) => sum + segment.value, 0);

  // When multiple segments exist, reserve space for round stroke caps + ~3.5px clear gaps.
  const hasMultiple = nonZeroSegments.length > 1;
  const capAndGapUnits = hasMultiple
    ? Math.min(((strokeWidth + 3.5) / circumference) * 100, 72 / nonZeroSegments.length)
    : 0;

  let runningStart = 0;
  const arcs = nonZeroSegments.map((segment) => {
    const share = total > 0 ? (segment.value / total) * 100 : 0;
    const startAt = hasMultiple
      ? share > capAndGapUnits
        ? runningStart + capAndGapUnits / 2
        : runningStart + share / 2
      : 0;
    const drawnLength = hasMultiple
      ? share > capAndGapUnits
        ? share - capAndGapUnits
        : 0.01
      : 100;
    runningStart += share;
    return {
      ...segment,
      startAt,
      drawnLength,
    };
  });

  return (
    <div
      className={cn("student-metric-ring", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={ariaLabel}
    >
      <svg
        className="student-metric-ring-svg"
        viewBox={`0 0 ${size} ${size}`}
        width={size}
        height={size}
        aria-hidden="true"
      >
        <circle
          className="student-metric-ring-track"
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
        />
        {arcs.map((arc) =>
          arc.color === "transparent" ? null : (
            <circle
              key={arc.key}
              className="student-metric-ring-segment"
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${arc.drawnLength} ${100 - arc.drawnLength}`}
              strokeDashoffset={arc.startAt === 0 ? 0 : 100 - arc.startAt}
            />
          ),
        )}
      </svg>
      <div className="student-metric-ring-center" aria-hidden="true">
        {percent !== null ? (
          <RollingPercent value={percent} locales={locale} />
        ) : (
          <span className="student-metric-ring-empty">—</span>
        )}
      </div>
    </div>
  );
}

export type AttentionChipItem = {
  id: string;
  dateLabel: string;
  tone: "red" | "amber";
  icon: "incomplete" | "poor" | "absent" | "late";
  ariaLabel: string;
};

export type AttentionStatusChipsProps = {
  state: "empty" | "healthy" | "attention";
  emptyLabel?: string;
  healthyLabel?: string;
  items?: AttentionChipItem[];
  overflowLabel?: string;
  className?: string;
};

function AttentionIcon({ icon }: { icon: AttentionChipItem["icon"] }) {
  switch (icon) {
    case "incomplete":
      return <XCircle aria-hidden="true" className="student-attention-pill-icon" />;
    case "absent":
      return <CircleAlert aria-hidden="true" className="student-attention-pill-icon" />;
    case "poor":
      return <AlertTriangle aria-hidden="true" className="student-attention-pill-icon" />;
    case "late":
      return <Clock3 aria-hidden="true" className="student-attention-pill-icon" />;
  }
}

/** Compact attention-only status chips for Homework and Attendance overview tiles. */
export function AttentionStatusChips({
  state,
  emptyLabel,
  healthyLabel,
  items = [],
  overflowLabel,
  className,
}: AttentionStatusChipsProps) {
  if (state === "empty") {
    if (!emptyLabel) return null;
    return (
      <div className={cn("student-attention-chips", className)}>
        <span className="student-attention-pill" data-tone="empty">
          <span className="student-attention-pill-label">{emptyLabel}</span>
        </span>
      </div>
    );
  }

  if (state === "healthy") {
    if (!healthyLabel) return null;
    return (
      <div className={cn("student-attention-chips", className)}>
        <span className="student-attention-pill" data-tone="healthy">
          <CheckCircle2 aria-hidden="true" className="student-attention-pill-icon" />
          <span className="student-attention-pill-label">{healthyLabel}</span>
        </span>
      </div>
    );
  }

  const visibleItems = items.slice(0, 3);
  const showOverflow = items.length > 3 && Boolean(overflowLabel);

  if (visibleItems.length === 0) return null;

  return (
    <div className={cn("student-attention-chips", className)}>
      {visibleItems.map((item) => (
        <span key={item.id} className="student-attention-pill" data-tone={item.tone}>
          <span className="sr-only">{item.ariaLabel}</span>
          <span className="inline-flex min-w-0 items-center gap-1" aria-hidden="true">
            <AttentionIcon icon={item.icon} />
            <span className="student-attention-pill-label">{item.dateLabel}</span>
          </span>
        </span>
      ))}
      {showOverflow && (
        <span className="student-attention-pill" data-tone="overflow">
          <span className="student-attention-pill-label">{overflowLabel}</span>
        </span>
      )}
    </div>
  );
}

export type MiniWeekStripDay = {
  key: string;
  weekdayShort: string;
  dayNum: string;
  dots: number;
  isToday: boolean;
  isPast: boolean;
  isNext: boolean;
};

export type MiniWeekStripProps = {
  headerLabel: string;
  nextTimeLabel: string;
  days: MiniWeekStripDay[];
  className?: string;
};

/** 7-column Mon–Sun week timeline embedded inside the Up Next hero tile. */
export function MiniWeekStrip({ headerLabel, nextTimeLabel, days, className }: MiniWeekStripProps) {
  return (
    <div className={cn("student-mini-week", className)}>
      <div className="student-mini-week-header">
        <span className="student-mini-week-title">{headerLabel}</span>
        {nextTimeLabel ? <span className="student-mini-week-time">{nextTimeLabel}</span> : null}
      </div>
      <div className="student-mini-week-grid">
        {days.map((day) => {
          const dotCount = Math.min(3, Math.max(0, Math.round(day.dots)));
          return (
            <div
              key={day.key}
              className="student-mini-week-day"
              data-today={day.isToday ? "true" : undefined}
              data-past={day.isPast && !day.isToday && !day.isNext ? "true" : undefined}
              data-next={day.isNext ? "true" : undefined}
            >
              <span className="student-mini-week-weekday">{day.weekdayShort}</span>
              <span className="student-mini-week-num">{day.dayNum}</span>
              <span className="student-mini-week-dots" aria-hidden="true">
                {Array.from({ length: dotCount }, (_, index) => (
                  <span key={index} className="student-mini-week-dot" />
                ))}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type PerformancePillarItem = {
  key: "attendance" | "homework" | "classwork";
  label: string;
  value: number | null;
  color: string;
};

export type PerformanceIconPillarsProps = {
  metrics: PerformancePillarItem[];
  locale?: string;
  compact?: boolean;
  className?: string;
};

function PillarIcon({ kind }: { kind: PerformancePillarItem["key"] }) {
  switch (kind) {
    case "attendance":
      return <CheckCircle2 aria-hidden="true" className="student-pillar-icon" />;
    case "homework":
      return <BookOpenCheck aria-hidden="true" className="student-pillar-icon" />;
    case "classwork":
      return <Sparkles aria-hidden="true" className="student-pillar-icon" />;
  }
}

/** Vertical icon-anchored equalizer pillars for single and multi-cohort Performance cards. */
export function PerformanceIconPillars({
  metrics,
  locale,
  compact = false,
  className,
}: PerformanceIconPillarsProps) {
  return (
    <div
      className={cn("student-performance-pillars", className)}
      data-compact={compact ? "true" : undefined}
    >
      {metrics.map((metric) => {
        const hasValue = metric.value !== null && Number.isFinite(metric.value);
        const clamped = hasValue ? Math.min(100, Math.max(0, metric.value!)) : 0;
        const fillHeight = clamped > 0 ? Math.max(12, clamped) : 0;
        const tooltip = `${metric.label}: ${hasValue ? `${metric.value}%` : "—"}`;
        return (
          <div key={metric.key} className="student-pillar-col" title={tooltip}>
            <span className="sr-only">{tooltip}</span>
            {!compact && (
              <span className="student-pillar-value" aria-hidden="true">
                {hasValue ? (
                  <RollingNumber value={metric.value!} locales={locale} />
                ) : (
                  <span className="student-pillar-empty">—</span>
                )}
              </span>
            )}
            <div className="student-pillar-track" aria-hidden="true">
              {fillHeight > 0 && (
                <div
                  className="student-pillar-fill"
                  style={{
                    height: `${fillHeight}%`,
                    backgroundColor: metric.color,
                  }}
                />
              )}
            </div>
            {compact ? (
              <span className="student-pillar-compact-foot" aria-hidden="true">
                <span style={{ color: metric.color }}>
                  <PillarIcon kind={metric.key} />
                </span>
                <span className="student-pillar-compact-val">{hasValue ? metric.value : "—"}</span>
              </span>
            ) : (
              <span
                className="student-pillar-icon-wrap"
                style={{ color: metric.color }}
                aria-hidden="true"
              >
                <PillarIcon kind={metric.key} />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export type TuitionRunwayCapsuleState = "covered" | "partial" | "uncovered";

export type TuitionRunwayBarProps = {
  capsules: TuitionRunwayCapsuleState[];
  ariaLabel: string;
  compact?: boolean;
  className?: string;
};

/** 8-capsule horizontal tuition coverage runway bar. */
export function TuitionRunwayBar({
  capsules,
  ariaLabel,
  compact = false,
  className,
}: TuitionRunwayBarProps) {
  return (
    <div
      className={cn("student-tuition-runway", className)}
      data-compact={compact ? "true" : undefined}
      role="img"
      aria-label={ariaLabel}
      style={
        capsules.length > 0 && capsules.length !== 8
          ? { gridTemplateColumns: `repeat(${capsules.length}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {capsules.map((state, index) => (
        <span
          key={index}
          className="student-tuition-capsule"
          data-state={state}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export type PendingEvaluationItem = {
  id: string;
  classId: string;
  className: string;
  component: "midterm" | "final";
  title: string;
  label: string;
};

export type PendingEvaluationNoticeProps = {
  items: PendingEvaluationItem[];
  heading: string;
  description: string;
  actionLabel: string;
  countBadge?: string;
  glass: boolean;
  onSelect: (item: PendingEvaluationItem) => void;
  className?: string;
};

/** Prominent student overview notice prompting completion of pending teacher evaluations. */
export function PendingEvaluationNotice({
  items,
  heading,
  description,
  actionLabel,
  countBadge,
  glass,
  onSelect,
  className,
}: PendingEvaluationNoticeProps) {
  if (items.length === 0) return null;

  return (
    <section
      className={cn("student-eval-notice", className)}
      data-glass={glass ? "true" : undefined}
      data-attention-glow="amber"
      aria-label={heading}
    >
      <div className="student-eval-notice-main">
        <span className="student-eval-notice-icon" aria-hidden="true">
          <ClipboardCheck className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <div className="student-eval-notice-copy">
          <div className="student-eval-notice-heading-row">
            <h2 className="student-eval-notice-heading">{heading}</h2>
            {countBadge ? <span className="student-eval-notice-badge">{countBadge}</span> : null}
          </div>
          <p className="student-eval-notice-description">{description}</p>
        </div>
      </div>

      <div className="student-eval-notice-actions">
        {items.length === 1 ? (
          <button
            type="button"
            className="student-eval-notice-cta"
            onClick={() => onSelect(items[0])}
          >
            <span>{actionLabel}</span>
            <ArrowRight aria-hidden="true" className="student-eval-notice-arrow" />
          </button>
        ) : (
          <div className="student-eval-notice-chips">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="student-eval-notice-chip"
                onClick={() => onSelect(item)}
              >
                <span className="student-eval-notice-chip-label">{item.label}</span>
                <ArrowRight aria-hidden="true" className="student-eval-notice-arrow" />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export type NextLessonTimeCardProps = {
  timeRange: string;
  dateLabel: string;
  className?: string;
};

/** Prominent tabular start–end time and short date callout inside the Up Next hero widget. */
export function NextLessonTimeCard({ timeRange, dateLabel, className }: NextLessonTimeCardProps) {
  return (
    <div className={cn("student-next-time-card", className)}>
      <span className="student-next-time-range">{timeRange}</span>
      <span className="student-next-time-date">{dateLabel}</span>
    </div>
  );
}

export type UpcomingLessonQueueItem = {
  id: string;
  subject: string;
  dayTimeLabel: string;
  durationLabel: string;
  accentIndex: number;
};

export type UpcomingLessonQueueProps = {
  items: UpcomingLessonQueueItem[];
  className?: string;
};

const UPCOMING_ACCENTS = ["#38bdf8", "#34d399", "#a78bfa"] as const;

/** Compact upcoming lessons queue filling the desktop Up Next hero card cleanly. */
export function UpcomingLessonQueue({ items, className }: UpcomingLessonQueueProps) {
  if (items.length === 0) return null;
  return (
    <div className={cn("student-upcoming-queue", className)}>
      {items.slice(0, 3).map((item) => {
        const accent = UPCOMING_ACCENTS[item.accentIndex % UPCOMING_ACCENTS.length];
        return (
          <div key={item.id} className="student-upcoming-row">
            <span
              aria-hidden="true"
              className="student-upcoming-accent"
              style={{ backgroundColor: accent }}
            />
            <span className="student-upcoming-subject">{item.subject}</span>
            <span className="student-upcoming-meta">
              <span className="student-upcoming-when">{item.dayTimeLabel}</span>
              <span className="student-upcoming-dur">{item.durationLabel}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
