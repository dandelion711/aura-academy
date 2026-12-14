import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Award,
  BadgeCheck,
  Ban,
  BookOpen,
  FilePenLine,
  LockKeyhole,
  Settings2,
} from "lucide-react";
import { GlassButton } from "@/components/ui/portal-glass";
import { useAuth } from "@/context/AuthProvider";
import { usePortalI18n } from "@/i18n/PortalI18n";
import {
  evaluationLocked,
  examAvailable,
  labels,
  safeUrl,
  type Certificate,
  type ExamComponent,
} from "@/lib/certificates/domain";
import type { CertificateRecords } from "@/lib/certificates/workspace";
import { CertificateMark, CopyVerification } from "./CertificateShell";

function DocumentLink({ certificate: c }: { certificate: Certificate }) {
  const { tr } = usePortalI18n();
  const file = safeUrl(c.file_url);
  if (c.details)
    return (
      <Link to="/verify/$token" params={{ token: c.verification_token }} className="cert-link">
        {tr("View certificate")}
        <ArrowUpRight size={16} />
      </Link>
    );
  if (file)
    return (
      <a className="cert-link" href={file} target="_blank" rel="noopener noreferrer">
        {tr("View legacy file")}
        <ArrowUpRight size={16} />
      </a>
    );
  return <span className="text-sm text-slate-500">{tr("Historical record")}</span>;
}

export function AwardRecord({
  row,
  manage,
}: {
  row: CertificateRecords["certificates"][number];
  manage?: (c: Certificate) => void;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const { demoMode } = useAuth();
  const { certificate: c, courseName, language, recipient } = row;
  return (
    <article data-motion-enter className="cert-card certificate-record cert-award">
      <CertificateMark />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={`cert-status ${c.revoked_at ? "cert-red" : "cert-green"}`}>
            {c.revoked_at ? <Ban size={15} /> : <BadgeCheck size={15} />}
            {tr(c.revoked_at ? "Revoked" : "Active")}
          </span>
          <span className="font-mono text-xs tracking-wider text-slate-600">
            {c.credential_code}
          </span>
        </div>
        <h2 className="mt-3 text-xl font-semibold tracking-tight">{c.title}</h2>
        {courseName && (
          <p className="mt-1 text-sm">
            {courseName} · {tr(language)}
          </p>
        )}
        <p className="mt-1 text-sm text-slate-500">
          {recipient} {tr("· Issued")} {new Date(c.issued_at).toLocaleDateString(intlLocale)}
        </p>
        {c.revoked_at && c.revocation_reason && (
          <p className="mt-2 text-sm text-red-800">{c.revocation_reason}</p>
        )}
      </div>
      <div className="cert-actions">
        <DocumentLink certificate={c} />
        {c.details && c.verification_token && !c.revoked_at && (
          <CopyVerification token={c.verification_token} />
        )}
        {manage && (
          <GlassButton variant="filled" destructive disabled={demoMode} onClick={() => manage(c)}>
            <Ban size={16} />
            {tr(c.revoked_at ? "Permanently erase certificate" : "Revoke certificate")}
          </GlassButton>
        )}
      </div>
    </article>
  );
}

export function CourseRecord({
  row,
  edit,
  showWeights,
  evaluate,
}: {
  row: CertificateRecords["progress"][number];
  edit?: (type: "issue" | "assessment" | "weights") => void;
  showWeights: boolean;
  evaluate: (component: ExamComponent) => void;
}) {
  const { tr } = usePortalI18n();
  const { demoMode } = useAuth();
  const {
    course,
    person,
    assessment: a,
    enabled,
    score,
    weights,
    graded,
    certificate,
    ready,
    gradeable,
  } = row;
  return (
    <article data-motion-enter className="cert-card certificate-record">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <p className="flex items-center gap-2 text-sm font-medium text-blue-800">
            <BookOpen size={16} />
            {[course?.level, course?.language].filter(Boolean).join(" · ")}
          </p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight">
            {course?.name ?? tr("Course")}
          </h2>
          {edit && <p className="mt-1 text-sm font-medium">{person ?? tr("Student")}</p>}
        </div>
        <span className={`cert-status ${score !== null ? "cert-green" : ""}`}>
          {!enabled.length ? tr("Ungraded") : score === null ? tr("In progress") : tr("Graded")}
        </span>
      </header>
      {!enabled.length ? (
        <p className="my-5 text-sm text-slate-500">
          {tr(
            "Scores and exams are disabled for this cohort. Certificates can be issued without grades.",
          )}
        </p>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-2 text-sm text-slate-600">
            <div>
              <p>{tr("Final course score")}</p>
              <p className="tabular-nums">
                <strong className="text-3xl font-semibold tracking-tight text-slate-900">
                  {score ?? "—"}
                </strong>{" "}
                / 100
              </p>
            </div>
            <p>
              {tr("{value0} of {value1} components graded", {
                value0: graded,
                value1: enabled.length,
              })}
            </p>
          </div>
          <div className="mt-2 mb-3 flex gap-1" aria-hidden="true">
            {enabled.map((k) => (
              <div key={k} className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-300">
                {a?.[`${k}_score`] != null && (
                  <div data-motion-progress className="h-full rounded-full bg-[var(--lg-fill)]" />
                )}
              </div>
            ))}
          </div>
          <div className="divide-y divide-slate-900/10">
            {enabled.map((k) => {
              const locked = !edit && k !== "performance" && evaluationLocked(a, k);
              const available =
                k === "performance"
                  ? Boolean(a && (a.performance_score !== null || a.performance_url))
                  : examAvailable(a, k);
              const url = locked ? undefined : safeUrl(a?.[`${k}_url`]);
              return (
                <div
                  key={k}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    {url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-blue-800 underline underline-offset-4"
                      >
                        {tr(labels[k])}
                        <ArrowUpRight size={14} />
                      </a>
                    ) : (
                      tr(labels[k])
                    )}
                    <span className="ml-2 text-xs text-slate-500">{weights[`${k}_weight`]}%</span>
                    {!url && (
                      <p className="mt-1 text-xs text-slate-500">
                        {locked
                          ? tr("Complete evaluation to view result")
                          : available
                            ? tr("Record not shared")
                            : tr("No records yet")}
                      </p>
                    )}
                  </div>
                  {locked ? (
                    <GlassButton disabled={demoMode} onClick={() => evaluate(k)}>
                      <LockKeyhole size={15} />
                      {tr("Evaluate teacher")}
                    </GlassButton>
                  ) : (
                    <strong className="tabular-nums">{a?.[`${k}_score`] ?? "—"}</strong>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      {a?.feedback && (
        <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-white/65 p-4 text-sm leading-6 text-slate-700">
          {a.feedback}
        </p>
      )}
      {!edit && score !== null && !certificate && (
        <p className="mt-4 text-sm text-slate-600">
          {tr(
            "Assessments complete. Your certificate will appear here when the academy issues it.",
          )}
        </p>
      )}
      {(certificate || (edit && gradeable && (ready || !!enabled.length))) && (
        <footer className="cert-actions mt-5 border-t border-slate-900/10 pt-4">
          {certificate ? (
            <DocumentLink certificate={certificate} />
          ) : (
            edit &&
            ready && (
              <GlassButton variant="filled" disabled={demoMode} onClick={() => edit("issue")}>
                <Award size={16} />
                {tr("Issue for this student")}
              </GlassButton>
            )
          )}
          {edit && gradeable && !!enabled.length && (
            <>
              <GlassButton disabled={demoMode} onClick={() => edit("assessment")}>
                <FilePenLine size={16} />
                {tr("Edit scores")}
              </GlassButton>
              {showWeights && (
                <GlassButton disabled={demoMode} onClick={() => edit("weights")}>
                  <Settings2 size={16} />
                  {tr("Grading weights")}
                </GlassButton>
              )}
            </>
          )}
        </footer>
      )}
    </article>
  );
}
