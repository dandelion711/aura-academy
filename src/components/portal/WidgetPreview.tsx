import { BookOpenCheck, CalendarDays, CheckCircle2, ChevronRight } from "lucide-react";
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

/** Reuse the portal's demo records as a visual preview, never as the user's loaded data. */
export function WidgetPreview({ label }: { label: string }) {
  const { tr, number } = usePortalI18n();
  const lesson = label === "Up next" || label === "Today’s teaching plan";
  const performance = label === "Your performance" || label === "Performance";
  const updates = label === "Announcements";
  return (
    <div
      className="widget-preview"
      data-preview={lesson ? "lesson" : "records"}
      aria-hidden="true"
      inert
    >
      {lesson ? (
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
          <span className="widget-preview-action">
            {tr("View schedule")} <ChevronRight size={14} />
          </span>
        </>
      ) : label === "Attendance" ? (
        <>
          <CheckCircle2 size={28} strokeWidth={1.5} />
          <strong className="widget-preview-metric">
            {number(weightedAttendanceRate(attendance))}%
          </strong>
          <p>{tr("Attendance rate")}</p>
          <span className="widget-preview-eyebrow">{classes[0].name}</span>
        </>
      ) : updates ? (
        <>
          <h3 className="widget-preview-title">{demoAnnouncements[0].title}</h3>
          <p className="widget-preview-description">{demoAnnouncements[0].body}</p>
          <span className="widget-preview-eyebrow">{demoAnnouncements[0].author}</span>
        </>
      ) : (
        <div className="widget-preview-rows">
          {(performance ? scores : classes).slice(0, 3).map((record, index) => {
            const cohort =
              "score" in record ? demoClasses.find((item) => item.id === record.classId)! : record;
            return (
              <div className="widget-preview-row" key={index}>
                <span className="widget-preview-icon">
                  <BookOpenCheck size={18} strokeWidth={1.5} />
                </span>
                <div className="widget-preview-copy">
                  <strong>{cohort.name}</strong>
                  <p>{cohort.subjects[0].name}</p>
                </div>
                <span className="widget-preview-value">
                  {"score" in record ? `${number(record.score)}%` : cohort.level}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
