import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);
export const PREVIEW_SESSION_KEY = "aura-preview-session";

export function isPreviewSession() {
  return typeof window !== "undefined" && Boolean(window.localStorage.getItem(PREVIEW_SESSION_KEY));
}

export function canUseSupabase() {
  return isSupabaseConfigured && !isPreviewSession();
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
