import { BookOpenCheck, CalendarDays } from "lucide-react";
import { usePortalI18n } from "@/i18n/PortalI18n";
import {
  demoAttendanceRecords,
  demoClasses,
  demoMonthlyClasswork,
  demoStudents,
} from "@/lib/portal-data";
import { demoAnnouncements } from "@/lib/portal-workflows";
import { weightedAttendanceRate } from "@/lib/student-performance";

const student = demoStudents[0];
const classes = demoClasses.filter((cohort) => student.cohortIds.includes(cohort.id));
const subject = classes[0].subjects[0];
const slot = subject.scheduleSlots[0];
const attendance = demoAttendanceRecords.filter((record) => record.studentId === student.id);
const scores = demoMonthlyClasswork.filter((record) => record.studentId === student.id);
const previewWeekDays = ["M", "T", "W", "T", "F", "S", "S"];

/** Reuse the portal's demo records as a visual preview, never as the user's loaded data. */
export function WidgetPreview({ label }: { label: string }) {
  const { tr, number } = usePortalI18n();
  const upNext = label === "Up next";
  const teachingPlan = label === "Today’s teaching plan";
  const ringTile = label === "Homework" || label === "Attendance";
  const performance = label === "Your performance" || label === "Performance";
  const updates = label === "Announcements";
  const billing = label === "Billing";
  const attendanceRate = weightedAttendanceRate(attendance);

  return (
    <div
      className="widget-preview"
      data-preview={upNext || teachingPlan ? "lesson" : "records"}
      aria-hidden="true"
      inert
    >
      {upNext ? (
        <>
          <div className="widget-preview-pills">
            <span className="widget-preview-pill">{classes[0].name}</span>
            <span className="widget-preview-pill">
              {number(slot.durationMinutes)} {tr("min")}
            </span>
          </div>
          <h3 className="widget-preview-title">{subject.name}</h3>
          <div className="widget-preview-week">
            {previewWeekDays.map((day, index) => (
              <div
                key={index}
                className="widget-preview-week-day"
                data-active={index === 2 ? "true" : undefined}
              >
                <span>{day}</span>
                <strong>{number(12 + index)}</strong>
              </div>
            ))}
          </div>
        </>
      ) : teachingPlan ? (
        <>
          <span className="widget-preview-eyebrow">{classes[0].name}</span>
          <h3 className="widget-preview-title">{subject.name}</h3>
          <div className="widget-preview-lesson">
            <CalendarDays size={46} strokeWidth={1.2} />
            <div>
              <strong>{slot.startTime}</strong>
              <p>
                {number(slot.durationMinutes)} {tr("min")}
              </p>
            </div>
          </div>
        </>
      ) : ringTile ? (
        <div className="widget-preview-ring-layout">
          <div className="widget-preview-ring">
            <span>{label === "Attendance" ? `${number(attendanceRate)}%` : `${number(92)}%`}</span>
          </div>
          <div className="widget-preview-chips">
            <span className="widget-preview-chip">
              {label === "Attendance" ? tr("All present") : tr("All completed")}
            </span>
          </div>
        </div>
      ) : performance ? (
        <div className="widget-preview-bars-layout">
          <div className="widget-preview-perf-head">
            <strong>{classes[0].name}</strong>
            <span>{number(scores[0]?.score ?? 88)}%</span>
          </div>
          <div className="widget-preview-bars">
            {[
              { label: tr("Att"), width: "94%" },
              { label: tr("HW"), width: "88%" },
              { label: tr("CW"), width: "85%" },
            ].map((bar) => (
              <div key={bar.label} className="widget-preview-bar-row">
                <div className="widget-preview-bar-head">
                  <span>{bar.label}</span>
                  <span>{bar.width}</span>
                </div>
                <div className="widget-preview-bar-track">
                  <div className="widget-preview-bar-fill" style={{ width: bar.width }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : updates ? (
        <>
          <h3 className="widget-preview-title">{demoAnnouncements[0].title}</h3>
          <p className="widget-preview-description">{demoAnnouncements[0].body}</p>
          <span className="widget-preview-eyebrow">{demoAnnouncements[0].author}</span>
        </>
      ) : billing ? (
        <div className="widget-preview-runway-layout">
          <div className="widget-preview-perf-head">
            <span>{tr("covered through")}</span>
            <strong>{number(8)}</strong>
          </div>
          <div className="widget-preview-runway">
            {Array.from({ length: 8 }, (_, index) => (
              <span
                key={index}
                className="widget-preview-capsule"
                data-covered={index < 5 ? "true" : undefined}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="widget-preview-rows">
          {classes.slice(0, 3).map((cohort, index) => (
            <div className="widget-preview-row" key={index}>
              <span className="widget-preview-icon">
                <BookOpenCheck size={18} strokeWidth={1.5} />
              </span>
              <div className="widget-preview-copy">
                <strong>{cohort.name}</strong>
                <p>{cohort.subjects[0].name}</p>
              </div>
              <span className="widget-preview-value">{cohort.level}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
