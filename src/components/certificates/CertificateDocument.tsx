import { usePortalI18n } from "@/i18n/PortalI18n";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { Award, ShieldCheck, Download } from "lucide-react";
import { GlassButton } from "@/components/ui/portal-glass";
import { CopyVerification } from "./CertificateShell";
import type { Certificate } from "@/lib/certificates/domain";

import {
  certificateBackground,
  certificateLanguageName,
  certificateVerificationUrl,
} from "@/lib/certificates/presentation";
import { createCertificatePdf, certificatePdfFilename } from "@/lib/certificates/download";

const builtIn = new Set([
  "student_name",
  "institution",
  "institution_address",
  "awarding_organization",
  "qualification",
  "starts_on",
  "ends_on",
  "hours",
  "issue_place",
  "issue_date",
  "issuer_position",
  "issuer_email",
  "issuer_phone",
  "course_name",
  "template_name",
  "statement",
  "final_score",
  "midterm_score",
  "exam_score",
  "performance_score",
  "midterm_weight",
  "final_weight",
  "performance_weight",
  "learning_features",
]);
export function CertificateDocument({ certificate: c }: { certificate: Certificate }) {
  const { tr } = usePortalI18n();
  const documentRef = useRef<HTMLElement>(null);
  const [pdfUrl, setPdfUrl] = useState("");
  const [retry, setRetry] = useState(0);
  const [downloadError, setDownloadError] = useState("");
  useEffect(() => {
    if (!documentRef.current || !c.details) return;
    let active = true;
    const controller = new AbortController();
    let objectUrl = "";
    setPdfUrl("");
    setDownloadError("");
    createCertificatePdf(
      documentRef.current,
      c.credential_code,
      c.verification_token,
      controller.signal,
    )
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      })
      .catch(() => {
        if (active) setDownloadError("Could not download the certificate. Please try again.");
      });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [c, retry]);
  const d = c.details;
  if (!d)
    return (
      <p className="cert-card">
        {tr(
          "This historical certificate has no online document. Contact the academy for assistance.",
        )}
      </p>
    );
  const url = certificateVerificationUrl(c.verification_token);
  return (
    <div className="cert-result space-y-6">
      <div className="cert-card flex flex-wrap items-center justify-between gap-3 print:hidden">
        <span
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm ${c.revoked_at ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}
        >
          <ShieldCheck size={16} />
          {c.revoked_at ? tr("Revoked certificate") : tr("Verified academy record")}
        </span>
        <div className="cert-actions">
          {!c.revoked_at && <CopyVerification token={c.verification_token} />}
          {pdfUrl ? (
            <a
              className="cert-link"
              href={pdfUrl}
              download={certificatePdfFilename(c.credential_code)}
            >
              <Download size={16} /> {tr("Download PDF")}
            </a>
          ) : (
            <GlassButton
              variant="filled"
              disabled={!downloadError}
              onClick={() => setRetry((v) => v + 1)}
            >
              <Download size={16} /> {downloadError ? tr("Retry") : tr("Preparing PDF…")}
            </GlassButton>
          )}
        </div>
      </div>
      {downloadError && (
        <p role="alert" className="cert-card text-sm text-red-800">
          {tr(downloadError)}
        </p>
      )}
      <article
        ref={documentRef}
        className="certificate-document relative overflow-hidden text-center shadow-sm"
        lang="en"
      >
        <img
          src={certificateBackground(c.language_code)}
          alt=""
          className="certificate-art"
          aria-hidden="true"
        />
        <div className="certificate-content relative">
          {c.revoked_at && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900"
            >
              <strong>Revoked on {new Date(c.revoked_at).toLocaleDateString("en-GB")}</strong>
              <p>{c.revocation_reason}</p>
            </div>
          )}
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#82704d]">
            {d.awarding_organization ?? d.institution}
          </p>
          <Award className="mx-auto my-7 text-[#ad9160]" size={44} strokeWidth={1.2} />
          <h1 className="certificate-title font-serif text-3xl text-[#17324b] sm:text-5xl">
            {c.title}
          </h1>
          <p className="mx-auto mt-7 max-w-xl text-sm leading-7 text-slate-500">{d.statement}</p>
          <p className="certificate-student my-7 font-serif text-3xl text-[#17324b] sm:text-4xl">
            {d.student_name}
          </p>
          <p className="text-lg font-medium text-slate-800" data-certificate-course>
            {d.course_name} · {certificateLanguageName(c.language_code)}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {d.qualification} · {d.hours} study hours
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {d.starts_on} — {d.ends_on}
          </p>
          {d.final_score != null && (
            <div className="mx-auto my-8 max-w-lg border-y border-[#e6dfcf] py-5">
              <p className="text-xs uppercase tracking-widest text-slate-500">Final score</p>
              <p className="mt-1 font-serif text-4xl text-[#17324b]">
                {Math.round(Number(d.final_score))}
                <span className="text-xl"> / 100</span>
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-xs text-slate-600">
                {d.midterm_score != null && (
                  <p>
                    Midterm · {d.midterm_weight}%
                    <strong className="mt-1 block text-base">{d.midterm_score}</strong>
                  </p>
                )}
                {d.exam_score != null && (
                  <p>
                    Final exam · {d.final_weight}%
                    <strong className="mt-1 block text-base">{d.exam_score}</strong>
                  </p>
                )}
                {d.performance_score != null && (
                  <p>
                    Performance · {d.performance_weight}%
                    <strong className="mt-1 block text-base">{d.performance_score}</strong>
                  </p>
                )}
              </div>
            </div>
          )}
          {Object.entries(d)
            .filter(([key]) => !builtIn.has(key))
            .map(([key, value]) => (
              <p key={key} className="my-2 text-sm">
                <span className="text-slate-500">{key.replaceAll("_", " ")}:</span> {String(value)}
              </p>
            ))}
          <div className="certificate-footer mt-8 flex items-end justify-between gap-6 text-left text-xs text-slate-500">
            <div className="min-w-0 space-y-2">
              <p className="text-[10px] uppercase tracking-widest">Issued by</p>
              <p className="font-medium text-slate-800">
                {c.issuer?.name} · {c.issuer?.position || d.issuer_position}
              </p>
              <p className="break-words">{c.issuer?.email || d.issuer_email}</p>
              {(c.issuer?.phone || d.issuer_phone) && <p>{c.issuer?.phone || d.issuer_phone}</p>}
              <p>
                Issued {d.issue_date ?? new Date(c.issued_at).toLocaleDateString("en-GB")}
                {d.issue_place ? ` · ${d.issue_place}` : ""}
              </p>
              {d.institution_address && <p>{d.institution_address}</p>}
              <p className="font-mono tracking-wider">{c.credential_code}</p>
              <p>Course language: {certificateLanguageName(c.language_code)} · Document: English</p>
            </div>
            <a href={url} data-verification-link className="shrink-0 text-center text-[10px]">
              <QRCodeSVG value={url} size={100} marginSize={4} level="M" />
              <span>Scan to verify</span>
            </a>
          </div>
        </div>
      </article>
    </div>
  );
}
