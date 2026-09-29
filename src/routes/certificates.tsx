import { createFileRoute } from "@tanstack/react-router";
import { CertificatePortal } from "@/components/certificates/CertificatePortal";
export const Route = createFileRoute("/certificates")({
  head: () => ({
    meta: [
      { title: "Certificate portal — Aura Academy" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: CertificatePortal,
});
