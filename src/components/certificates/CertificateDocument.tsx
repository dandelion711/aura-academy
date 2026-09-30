import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { Award, ShieldCheck, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Certificate } from "@/lib/certificates/domain";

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
]);
export function CertificateDocument({ certificate: c }: { certificate: Certificate }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const d = c.details;
  if (!d)
    return (
      <p>This historical certificate has no online document. Contact the academy for assistance.</p>
    );
  const url = `${origin}/verify/${c.verification_token}`;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <span
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm ${c.revoked_at ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}
        >
          <ShieldCheck size={16} />
          {c.revoked_at ? "Revoked certificate" : "Verified academy record"}
        </span>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer size={16} /> Print / Save PDF
        </Button>
      </div>
      {c.revoked_at && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
          <strong>Revoked on {new Date(c.revoked_at).toLocaleDateString("en-GB")}</strong>
          <p>{c.revocation_reason}</p>
        </div>
      )}
      <article
        className="certificate-document relative overflow-hidden border border-[#d4c9ab] bg-[#fffefb] p-6 text-center shadow-sm sm:p-12"
        lang="en"
      >
        <div className="pointer-events-none absolute inset-3 border border-[#e6dfcf]" />
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#82704d]">
            {d.awarding_organization ?? d.institution}
          </p>
          <Award className="mx-auto my-7 text-[#ad9160]" size={44} strokeWidth={1.2} />
          <h1 className="font-serif text-3xl text-[#17324b] sm:text-5xl">{c.title}</h1>
          <p className="mx-auto mt-7 max-w-xl text-sm leading-7 text-slate-500">{d.statement}</p>
          <p className="my-7 font-serif text-3xl text-[#17324b] sm:text-4xl">{d.student_name}</p>
          <p className="text-lg font-medium text-slate-800">{d.course_name}</p>
          <p className="mt-2 text-sm text-slate-500">
            {d.qualification} · {d.hours} study hours
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {d.starts_on} — {d.ends_on}
          </p>
          <div className="mx-auto my-8 max-w-lg border-y border-[#e6dfcf] py-5">
            <p className="text-xs uppercase tracking-widest text-slate-500">Final score</p>
            <p className="mt-1 font-serif text-4xl text-[#17324b]">
              {Math.round(Number(d.final_score))}
              <span className="text-xl"> / 100</span>
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 text-xs text-slate-600">
              <p>
                Midterm · {d.midterm_weight}%
                <strong className="mt-1 block text-base">{d.midterm_score}</strong>
              </p>
              <p>
                Final exam · {d.final_weight}%
                <strong className="mt-1 block text-base">{d.exam_score}</strong>
              </p>
              <p>
                Performance · {d.performance_weight}%
                <strong className="mt-1 block text-base">{d.performance_score}</strong>
              </p>
            </div>
          </div>
          {Object.entries(d)
            .filter(([key]) => !builtIn.has(key))
            .map(([key, value]) => (
              <p key={key} className="my-2 text-sm">
                <span className="text-slate-500">{key.replaceAll("_", " ")}:</span> {String(value)}
              </p>
            ))}
          <div className="mt-8 flex flex-wrap items-end justify-between gap-6 text-left text-xs text-slate-500">
            <div className="space-y-2">
              <p className="font-medium text-slate-800">
                {c.issuer?.name} · {c.issuer?.position}
              </p>
              <p>
                Issued {d.issue_date ?? new Date(c.issued_at).toLocaleDateString("en-GB")}
                {d.issue_place ? ` · ${d.issue_place}` : ""}
              </p>
              {d.institution_address && <p>{d.institution_address}</p>}
              <p className="font-mono tracking-wider">{c.credential_code}</p>
              <p>Course language: {c.language_code} · Document: English</p>
            </div>
            {origin && (
              <a href={url} className="text-center text-[10px]">
                <QRCodeSVG value={url} size={100} marginSize={4} level="M" />
                <span>Scan to verify</span>
              </a>
            )}
          </div>
        </div>
      </article>
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-xs uppercase tracking-wider text-slate-500">Issued by</p>
        <h2 className="mt-2 text-lg font-semibold">{c.issuer?.name}</h2>
        <p className="text-sm text-slate-500">{c.issuer?.position}</p>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <a className="text-sky-800 underline" href={`mailto:${c.issuer?.email}`}>
            {c.issuer?.email}
          </a>
          {c.issuer?.phone && <span>{c.issuer.phone}</span>}
        </div>
      </section>
    </div>
  );
}
