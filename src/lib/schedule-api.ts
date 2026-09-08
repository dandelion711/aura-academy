import { canUseSupabase, supabase } from "./supabase";
import type { ScheduleChange, ScheduleLesson, SchedulePreview, ScheduleSeries } from "./schedule";

function client() {
  if (!canUseSupabase() || !supabase)
    throw new Error(
      "Schedule changes require a connected administrator account. Preview data is read-only.",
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
