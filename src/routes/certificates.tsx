import { createFileRoute } from "@tanstack/react-router";
import { CertificatePortal } from "@/components/certificates/CertificatePortal";
export const Route = createFileRoute("/certificates")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    tab?: "progress" | "certificates" | "requests" | "templates" | "evaluations";
    cohort?: string;
  } => ({
    tab: ["progress", "certificates", "requests", "templates", "evaluations"].includes(
      String(search.tab),
    )
      ? (search.tab as "progress" | "certificates" | "requests" | "templates" | "evaluations")
      : undefined,
    cohort:
      typeof search.cohort === "string" && search.cohort.length <= 80 ? search.cohort : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Certificate portal — Aura Academy" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "theme-color", content: "#f8faf9" },
    ],
  }),
  component: CertificatePortal,
});
