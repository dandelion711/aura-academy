import { canUseSupabase, supabase } from "./supabase";
import type { ScheduleChange, ScheduleLesson, SchedulePreview, ScheduleSeries } from "./schedule";

function client() {
  if (!canUseSupabase() || !supabase)
    throw new Error(
      "Schedule actions require a connected staff account. Preview data is read-only.",
    );
  return supabase;
}

export async function loadCohortSchedule(classId: string) {
  const db = client();
  const { data, error } = await db
    .from("subject_schedule_slots")
    .select(
      "*,schedule_changes(id,revision,effective_from,effective_until,settings,reason,created_at)",
    )
    .eq("class_id", classId)
    .order("effective_from");
  if (error) throw new Error(error.message);
  return data as ScheduleSeries[];
}

export async function loadScheduleLessons(slotId: string, from: string, until: string) {
  const { data, error } = await client()
    .from("lessons")
    .select(
      "id,subject_schedule_slot_id,occurrence_on,starts_at,duration_minutes,teaching_assignment_id,status,schedule_override",
    )
    .eq("subject_schedule_slot_id", slotId)
    .gte("occurrence_on", from)
    .lte("occurrence_on", until)
    .order("occurrence_on");
  if (error) throw new Error(error.message);
  return data as ScheduleLesson[];
}

export async function previewScheduleChange(slotId: string, change: ScheduleChange) {
  const { data, error } = await client().rpc("preview_schedule_change", {
    p_slot: slotId,
    p_change: change,
  });
  if (error) throw new Error(error.message);
  return data as SchedulePreview;
}

export async function saveScheduleChange(
  slotId: string,
  change: ScheduleChange,
  requestId: string,
  token: string,
) {
  const { error } = await client().rpc("save_schedule_change", {
    p_slot: slotId,
    p_change: change,
    p_request_id: requestId,
    p_expected_token: token,
  });
  if (error) throw new Error(error.message);
}

export type CancellationPreview = {
  token: string;
  lesson_id: string;
  old_starts_at: string;
  old_ends_on: string | null;
  new_ends_on: string | null;
  replacement: {
    starts_at: string;
    timezone: string;
    duration_minutes: number;
    teaching_assignment_id: string;
  };
};

export async function loadCancellableLessons(classId: string, teacherId?: string) {
  const { data, error } = await client()
    .from("lessons")
    .select(
      "id,title,starts_at,status,makeup_for_lesson_id,lesson_teachers(teacher_id),subject_schedule_slots(timezone)",
    )
    .eq("class_id", classId)
    .in("status", ["scheduled", "completed"])
    .order("starts_at");
  if (error) throw new Error(error.message);
  return (data ?? []).filter(
    (lesson) =>
      !teacherId || lesson.lesson_teachers.some((teacher) => teacher.teacher_id === teacherId),
  );
}

export async function previewLessonCancellation(lessonId: string, reason: string) {
  const { data, error } = await client().rpc("preview_lesson_cancellation", {
    p_lesson: lessonId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
  return data as CancellationPreview;
}

export async function cancelLessonWithMakeup(
  lessonId: string,
  reason: string,
  requestId: string,
  token: string,
) {
  const { error } = await client().rpc("cancel_lesson_with_makeup", {
    p_lesson: lessonId,
    p_reason: reason,
    p_request_id: requestId,
    p_expected_token: token,
  });
  if (error) throw new Error(error.message);
}

export type LessonChangePreview = {
  token: string;
  lesson_id: string;
  action: "cancel" | "reschedule";
  old_starts_at: string;
  new_starts_at: string | null;
  timezone: string;
  duration_minutes: number;
};

export async function previewLessonChange(
  lessonId: string,
  action: "cancel" | "reschedule",
  reason: string,
  newStartsAt: string | null,
) {
  const { data, error } = await client().rpc("preview_lesson_change", {
    p_lesson: lessonId,
    p_action: action,
    p_reason: reason,
    p_new_starts_at: newStartsAt,
  });
  if (error) throw new Error(error.message);
  return data as LessonChangePreview;
}

export async function saveLessonChange(
  review: LessonChangePreview,
  reason: string,
  requestId: string,
) {
  const { error } = await client().rpc("save_lesson_change", {
    p_lesson: review.lesson_id,
    p_action: review.action,
    p_reason: reason,
    p_new_starts_at: review.new_starts_at,
    p_request_id: requestId,
    p_expected_token: review.token,
  });
  if (error) throw new Error(error.message);
}
