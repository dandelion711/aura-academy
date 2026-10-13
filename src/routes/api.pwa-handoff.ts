import { createFileRoute } from "@tanstack/react-router";
import { createHandoffProxy } from "@/lib/pwa-handoff-server";

const handle = createHandoffProxy({
  url: import.meta.env.VITE_SUPABASE_URL?.trim() ?? "",
  key:
    (
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY
    )?.trim() ?? "",
});

export const Route = createFileRoute("/api/pwa-handoff")({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
