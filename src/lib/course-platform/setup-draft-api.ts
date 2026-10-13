import { canUseSupabase, supabase } from "../supabase";
import {
  setupPayloadSchema,
  setupSnapshotKey,
  type SavedSetupDraft,
  type SetupSnapshot,
} from "./setup-draft";

async function clientFor(ownerId: string) {
  if (!supabase || !canUseSupabase()) throw new Error("Sign in to save your cohort setup.");
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== ownerId)
    throw new Error("Sign in to the account that started this setup.");
  return supabase;
}
export async function listSetupDrafts(ownerId: string): Promise<SavedSetupDraft[]> {
  const client = await clientFor(ownerId);
  const { data, error } = await client
    .from("cohort_setup_drafts")
    .select("id,owner_id,payload,step,version,updated_at")
    .eq("owner_id", ownerId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ ...row, payload: setupPayloadSchema.parse(row.payload) }));
}
export async function writeSetupDraft(
  ownerId: string,
  snapshot: SetupSnapshot,
  version: number,
): Promise<number> {
  const client = await clientFor(ownerId);
  const id = snapshot.payload.draft.id;
  const { data, error } = await client.rpc("save_cohort_setup_draft", {
    p_owner: ownerId,
    p_id: id,
    p_payload: snapshot.payload,
    p_step: snapshot.step,
    p_version: version,
  });
  if (!error) return data as number;
  // Reconcile a lost response before retrying, without overwriting another tab's edits.
  const { data: saved } = await client
    .from("cohort_setup_drafts")
    .select("version,payload,step")
    .eq("owner_id", ownerId)
    .eq("id", id)
    .maybeSingle();
  if (
    saved &&
    saved.step === snapshot.step &&
    setupSnapshotKey({ payload: setupPayloadSchema.parse(saved.payload), step: saved.step }) ===
      setupSnapshotKey(snapshot)
  )
    return saved.version;
  throw new Error(error.message);
}
export async function discardSetupDraft(ownerId: string, id: string) {
  const client = await clientFor(ownerId);
  const { error } = await client
    .from("cohort_setup_drafts")
    .delete()
    .eq("owner_id", ownerId)
    .eq("id", id);
  if (error) throw new Error(error.message);
}
