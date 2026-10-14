import { createFileRoute } from "@tanstack/react-router";
import { StudentLinkPage } from "@/components/auth/StudentLinkPage";

export const Route = createFileRoute("/sign-in_/browser")({
  head: () => ({
    meta: [
      { title: "Your sign-in link — Aura Academy" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
      { name: "theme-color", content: "#eef4f2" },
    ],
  }),
  component: () => <StudentLinkPage browserDestination />,
});
