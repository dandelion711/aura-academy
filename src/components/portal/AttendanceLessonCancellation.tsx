import { useState } from "react";
import { Button } from "@/components/ui/button";
import { GlassButton } from "@/components/ui/portal-glass";
import { usePortalI18n } from "@/i18n/PortalI18n";
import type { CoursePortalSnapshot } from "@/lib/course-platform/api";
import type { Command } from "@/lib/course-platform/domain";
import type { ClassRecord, LessonAttendanceRecord, TeacherRecord } from "@/lib/portal-data";
import { CourseLessonCancellation } from "./CourseLessonCancellation";
import { LessonCancellation } from "./LessonCancellation";
import { useStudentGlass } from "./StudentPortalShared";

export function AttendanceLessonCancellation({
  record,
  cohort,
  teachers,
  snapshot,
  canManage,
  disabled,
  onReview,
  onSaved,
}: {
  record: LessonAttendanceRecord;
  cohort: ClassRecord;
  teachers: TeacherRecord[];
  snapshot: CoursePortalSnapshot | null;
  canManage: boolean;
  disabled: boolean;
  onReview: (commands: Command[]) => Promise<void>;
  onSaved: () => void;
}) {
  const { tr } = usePortalI18n();
  const glass = useStudentGlass();
  const [open, setOpen] = useState(false);
  const lesson = snapshot?.state.sessions.find(
    (item) => snapshot.identities[item.id] === record.lessonId,
  );
  if (cohort.status !== "active" || record.lessonStatus === "cancelled") return null;
  if (cohort.engineId && (!snapshot || !lesson)) return null;
  return (
    <div className="mb-4 space-y-4">
      {!open &&
        (glass ? (
          <GlassButton
            type="button"
            size="md"
            className="min-h-11"
            disabled={disabled}
            onClick={() => setOpen(true)}
          >
            {tr("Change lesson")}
          </GlassButton>
        ) : (
          <Button type="button" variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
            {tr("Change lesson")}
          </Button>
        ))}
      {open &&
        (snapshot && lesson ? (
          <CourseLessonCancellation
            snapshot={snapshot}
            courseId={lesson.courseId}
            lessonId={lesson.id}
            onReview={onReview}
            onClose={() => setOpen(false)}
          />
        ) : (
          <LessonCancellation
            cohort={cohort}
            teachers={teachers}
            canManage={canManage}
            initialLessonId={record.lessonId}
            onClose={() => setOpen(false)}
            onSaved={onSaved}
          />
        ))}
    </div>
  );
}
