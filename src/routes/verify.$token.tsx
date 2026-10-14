import { createFileRoute } from "@tanstack/react-router";
import { PublicVerification } from "@/components/certificates/PublicVerification";
export const Route = createFileRoute("/verify/$token")({
  head: () => ({
    meta: [
      { title: "Verify a certificate — Aura Academy" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "theme-color", content: "#f4f6f8" },
    ],
  }),
  component: Page,
});
function Page() {
  const { token } = Route.useParams();
  return <PublicVerification token={token} />;
}
