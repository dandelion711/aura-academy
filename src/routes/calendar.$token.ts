import { createFileRoute } from "@tanstack/react-router";
import { createCalendarFeedProxy } from "@/lib/calendar-feed-server";

const handle = createCalendarFeedProxy({
  url: import.meta.env.VITE_SUPABASE_URL?.trim() ?? "",
});

export const Route = createFileRoute("/calendar/$token")({
  server: {
    handlers: {
      GET: ({ request, params }) => handle(request, params.token),
      HEAD: ({ request, params }) => handle(request, params.token),
    },
  },
});
