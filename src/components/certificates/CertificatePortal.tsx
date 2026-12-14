import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  FileCheck2,
  Files,
  MessageSquareText,
  Plus,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { usePageEntrance } from "@/hooks/use-page-entrance";
import { useCertificateNavigation } from "./useCertificateNavigation";
import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import {
  GlassButton,
  GlassModal,
  GlassSearchField,
  GlassSurface,
} from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { Input } from "@/components/ui/input";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useAuth } from "@/context/AuthProvider";
import {
  labels,
  safeUrl,
  type Workspace,
  type Certificate,
  type PaperRequest,
  type Enrollment,
} from "@/lib/certificates/domain";
import {
  loadWorkspace,
  revokeCertificate,
  eraseCertificate,
  updateRequest,
} from "@/lib/certificates/api";
import { previewWorkspace } from "@/lib/certificates/demo";
import { certificateRecords, matchesRecord } from "@/lib/certificates/workspace";
import {
  AssessmentForm,
  IssueForm,
  WeightsForm,
  TemplateForm,
  MutationForm,
  selectClass,
} from "./CertificateForms";
import {
  TeacherEvaluationDialog,
  AdminTeacherEvaluations,
  type EvaluationTarget,
} from "./TeacherEvaluation";
import { VerificationSearch } from "./PublicVerification";
import { CertificateMark, CertificateShell } from "./CertificateShell";
import { AwardRecord, CourseRecord } from "./CertificateRecords";

const sections = {
  progress: BookOpen,
  certificates: Award,
  requests: FileCheck2,
  templates: Files,
  evaluations: MessageSquareText,
};
type Tab = keyof typeof sections;
type Editor =
  | {
      type: "assessment" | "weights" | "issue" | "template";
      enrollment?: Enrollment;
      template?: string;
    }
  | { type: "manage"; certificate: Certificate }
  | { type: "request"; request: PaperRequest };
const requestStatuses = ["pending", "reviewing", "fulfilled", "declined"];

export function CertificatePortal() {
  const { user, demoMode } = useAuth();
  return <PortalContent key={`${user?.id}:${user?.role}:${demoMode}`} />;
}

function PortalContent() {
  const { tr } = usePortalI18n();
  const { user, loading, demoMode } = useAuth();
  const { tab: selectedTab, cohort } = useSearch({ from: "/certificates" });
  const navigate = useNavigate();
  const admin = user?.role === "admin";
  const staff = admin || user?.role === "teacher";
  const tabs: Tab[] = staff
    ? ["progress", "certificates", "requests", "templates"]
    : ["certificates", "progress"];
  if (admin) tabs.push("evaluations");
  const tab =
    selectedTab && tabs.includes(selectedTab)
      ? selectedTab
      : selectedTab
        ? "certificates"
        : tabs[0];
  const titles = {
    progress: tr("Course progress"),
    certificates: tr(staff ? "All certificates" : "My certificates"),
    requests: tr("Paper requests"),
    templates: tr("Templates"),
    evaluations: tr("Teacher evaluations"),
  };
  const [data, setData] = useState<Workspace | null>(null);
  const [error, setError] = useState("");
  const [registerVersion, setRegisterVersion] = useState(0);
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [evaluation, setEvaluation] = useState<EvaluationTarget | null>(null);
  const userId = user?.id;
  const records = useMemo(
    () => (data ? certificateRecords(data, staff ? undefined : userId) : null),
    [data, staff, userId],
  );
  const fetching = Boolean(user && !data && !error);
  const navigation = useCertificateNavigation(tab, Boolean(user && !loading));
  const content = useRef<HTMLDivElement>(null);
  // Animate a section once when its records arrive. Searching and sorting stay instant.
  usePageEntrance(content, tab, Boolean(data && !loading));
  useEffect(() => {
    if (!userId) return;
    if (demoMode) {
      setData(previewWorkspace(userId));
      return;
    }
    let active = true;
    loadWorkspace(staff, admin)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) setError(e.message || "Unable to load records.");
      });
    return () => {
      active = false;
    };
  }, [userId, demoMode, revision, staff, admin]);
  function reload() {
    setData(null);
    setError("");
    setRevision((v) => v + 1);
  }
  function go(next: Tab, course?: string) {
    void navigate({
      to: "/certificates",
      search: { tab: next, ...(next === "progress" && course ? { cohort: course } : {}) },
    });
  }
  function done() {
    if (editor?.type === "issue") {
      setRegisterVersion((v) => v + 1);
      go("certificates");
    }
    setEditor(null);
    setEvaluation(null);
    reload();
  }
  const pending = records?.requests.filter((r) => r.request.status === "pending").length ?? 0;
  function tabLabel(t: Tab) {
    const Icon = sections[t];
    return (
      <>
        <Icon size={18} aria-hidden="true" />
        {titles[t]}
        {t === "requests" && pending > 0 && (
          <span className="rounded-full bg-amber-100 px-2 text-xs text-amber-900">{pending}</span>
        )}
      </>
    );
  }
  const verification = (
    <section className="cert-card cert-verify">
      <h2 className="flex items-center gap-2 font-semibold">
        <ShieldCheck size={21} className="text-blue-700" />
        {tr("Verify a certificate")}
      </h2>
      <p className="mt-2 mb-4 text-sm leading-5 text-slate-600">
        {tr("Enter a serial number or paste a verification link. No sign-in needed.")}
      </p>
      <VerificationSearch />
    </section>
  );
  return (
    <CertificateShell cohort={cohort}>
      <main
        id="certificate-content"
        aria-busy={loading || fetching}
        data-ready={Boolean(user && data && !error)}
        data-failed={Boolean(error)}
        tabIndex={-1}
      >
        {loading ? (
          <p className="cert-card" role="status">
            {tr("Loading your account…")}
          </p>
        ) : !user ? (
          <div className="cert-landing">
            <div className="cert-card cert-hero">
              <div>
                <h1>{tr("Certificate portal")}</h1>
                {verification}
              </div>
              <div className="cert-artwork">
                <CertificateMark />
              </div>
            </div>
            <section className="cert-card">
              <BookOpen className="text-blue-700" size={26} />
              <h2 className="mt-4 text-xl font-semibold">{tr("Your academic records")}</h2>
              <p className="mt-2 mb-5 text-sm leading-6 text-slate-600">
                {tr(
                  "Sign in to check your scores, download certificates as PDFs and copy links to share with employers.",
                )}
              </p>
              <Link to="/login" search={{ returnTo: "/certificates" }} className="cert-link">
                {tr("Open my records")}
                <ArrowUpRight size={16} />
              </Link>
            </section>
            <section className="cert-card">
              <FileCheck2 className="text-blue-700" size={26} />
              <h2 className="mt-4 text-xl font-semibold">{tr("For employers & organizations")}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {tr(
                  "Verify the certificate to see who issued it and how to contact them. You can request available exam papers and performance records on the same page.",
                )}
              </p>
            </section>
          </div>
        ) : (
          <div className="cert-layout">
            <div className="cert-side">
              <GlassSurface aria-hidden="true" className="cert-material" />
              <div className="cert-identity">
                <h1>{tr("Certificate portal")}</h1>
                <p className="mt-1 text-sm text-slate-600">
                  {user.name} · {tr(user.role)}
                </p>
              </div>
              <nav ref={navigation} aria-label={tr("Certificate workspace")}>
                {tabs.map((t) => (
                  <button
                    key={t}
                    className="cert-tab"
                    aria-current={tab === t ? "page" : undefined}
                    onClick={() => go(t, cohort)}
                  >
                    {tabLabel(t)}
                  </button>
                ))}
                <div className="cert-selection" aria-hidden="true" inert>
                  {tabs.map((t) => (
                    <span key={t} className="cert-tab">
                      {tabLabel(t)}
                    </span>
                  ))}
                </div>
              </nav>
            </div>
            <div ref={content} data-motion-scope className="cert-content min-w-0 space-y-4">
              {demoMode && (
                <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
                  {tr(
                    "Preview data · Explore the portal. Sign in with an academy account to save records or issue certificates.",
                  )}
                </p>
              )}
              {error && (
                <div role="alert" className="rounded-2xl bg-red-50 p-5 text-sm text-red-800">
                  <PortalErrorMessage
                    error={error}
                    fallback="Could not load certificate records:"
                  />
                  <GlassButton onClick={reload}>{tr("Retry")}</GlassButton>
                </div>
              )}
              {fetching && (
                <p className="cert-card text-sm" role="status">
                  {tr("Loading academic records…")}
                </p>
              )}
              <RecordList
                key={tab === "certificates" ? tab + registerVersion : tab}
                {...{ tab, data, records, staff, admin, demoMode, cohort, go }}
                title={titles[tab]}
                edit={setEditor}
                evaluate={setEvaluation}
              />
            </div>
            {verification}
          </div>
        )}
      </main>
      <TeacherEvaluationDialog
        evaluation={evaluation}
        onClose={() => setEvaluation(null)}
        onDone={done}
      />
      {staff && data && editor && (
        <RecordEditor
          editor={editor}
          data={data}
          cohort={tab === "progress" ? cohort : undefined}
          close={() => setEditor(null)}
          done={done}
        />
      )}
    </CertificateShell>
  );
}

function RecordList({
  tab,
  data,
  records,
  staff,
  admin,
  demoMode,
  cohort,
  title,
  edit,
  evaluate,
  go,
}: {
  tab: Tab;
  data: Workspace | null;
  records: ReturnType<typeof certificateRecords> | null;
  staff: boolean;
  admin: boolean;
  demoMode: boolean;
  cohort?: string;
  title: string;
  edit: (editor: Editor) => void;
  evaluate: (target: EvaluationTarget) => void;
  go: (tab: Tab, cohort?: string) => void;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [oldest, setOldest] = useState(false);
  const [limit, setLimit] = useState(12);
  if (!data || !records) return null;
  const scoped = tab === "progress" && cohort;
  const courseOptions = data.courses.filter((c) => c.status !== "draft" || c.id === cohort);
  const filtered = Boolean(query.trim() || status || scoped);
  function reset() {
    setQuery("");
    setStatus("");
    setLimit(12);
    if (scoped) go("progress");
  }
  const statuses =
    tab === "requests"
      ? requestStatuses
      : tab === "certificates"
        ? ["Active", "Revoked"]
        : tab === "progress"
          ? [...(staff ? ["Ready to issue"] : []), "In progress", "Graded", "Ungraded"]
          : [];
  const searchLabel = tr(
    tab === "certificates"
      ? "Search certificates"
      : tab === "progress"
        ? staff
          ? "Search courses or students"
          : "Search courses"
        : tab === "requests"
          ? "Search requests"
          : "Search templates",
  );
  const placeholder =
    tab === "certificates"
      ? tr(staff ? "Search serial, student or certificate…" : "Search serial or certificate…")
      : tab === "requests"
        ? tr("Organization, requester or serial number")
        : searchLabel;
  const actions =
    admin && tab === "progress" ? (
      <GlassButton
        variant="filled"
        disabled={demoMode}
        onClick={() => edit({ type: "assessment" })}
      >
        <Plus size={16} />
        {tr("Record assessments")}
      </GlassButton>
    ) : staff && (tab === "progress" || tab === "certificates") ? (
      <GlassButton variant="filled" disabled={demoMode} onClick={() => edit({ type: "issue" })}>
        <Plus size={16} />
        {tr("Issue certificate")}
      </GlassButton>
    ) : tab === "templates" ? (
      <GlassButton variant="filled" disabled={demoMode} onClick={() => edit({ type: "template" })}>
        <Plus size={16} />
        {tr("Add template")}
      </GlassButton>
    ) : null;
  let total = 0,
    rows: ReactNode,
    emptyText = "",
    summary: ReactNode;
  if (tab === "evaluations" && admin)
    return <AdminTeacherEvaluations evaluations={data.evaluations ?? []} courses={data.courses} />;
  if (tab === "certificates") {
    const awards = records.certificates.filter(
      ({ certificate: c, recipient, courseName, language }) =>
        (!status || (c.revoked_at ? "Revoked" : "Active") === status) &&
        matchesRecord(query, c.credential_code, c.title, recipient, courseName, language),
    );
    if (oldest) awards.reverse();
    total = awards.length;
    summary =
      tr("Active certificates") +
      " · " +
      records.certificates.filter((r) => !r.certificate.revoked_at).length;
    emptyText = tr(filtered ? "No certificates match your search." : "No certificates issued yet.");
    rows = awards
      .slice(0, limit)
      .map((row) => (
        <AwardRecord
          key={row.certificate.id ?? row.certificate.credential_code}
          row={row}
          manage={admin ? (certificate) => edit({ type: "manage", certificate }) : undefined}
        />
      ));
  } else if (tab === "progress") {
    const scopedRows = records.progress.filter((r) => !cohort || r.enrollment.class_id === cohort);
    const progress = scopedRows.filter(
      (r) =>
        (!status ||
          (status === "Ready to issue"
            ? r.ready
            : status ===
              (!r.enabled.length ? "Ungraded" : r.score === null ? "In progress" : "Graded"))) &&
        matchesRecord(query, r.course?.name, r.person, r.course?.level, r.course?.language),
    );
    total = progress.length;
    if (staff)
      summary = (
        <div className="cert-stats">
          {[
            { filter: "", label: tr("Course enrollments"), count: scopedRows.length },
            {
              filter: "Graded",
              label: tr("Completed assessments"),
              count: scopedRows.filter((row) => row.score !== null).length,
            },
            {
              filter: "Ready to issue",
              label: tr("Ready to issue"),
              count: scopedRows.filter((row) => row.ready).length,
            },
          ].map(({ filter, label, count }) => (
            <button
              key={filter}
              type="button"
              aria-pressed={filter === status && !query}
              onClick={() => {
                setQuery("");
                setStatus(filter);
                setLimit(12);
              }}
            >
              <span>{label}</span>
              <strong>{count}</strong>
            </button>
          ))}
        </div>
      );
    emptyText = tr(
      filtered
        ? "No matching course enrollments."
        : "No course records yet. The academy will add your enrolled courses here.",
    );
    rows = (
      <div className="cert-grid">
        {progress.slice(0, limit).map((row) => (
          <CourseRecord
            key={row.key}
            row={row}
            showWeights={admin}
            edit={staff ? (type) => edit({ type, enrollment: row.enrollment }) : undefined}
            evaluate={(component) =>
              evaluate({
                component,
                classId: row.enrollment.class_id,
                studentId: row.enrollment.student_id,
                courseName: row.course?.name,
              })
            }
          />
        ))}
      </div>
    );
  } else if (tab === "requests") {
    const requests = records.requests.filter(
      ({ request: r, record }) =>
        (!status || r.status === status) &&
        matchesRecord(
          query,
          r.organization,
          r.requester_name,
          r.email,
          record?.certificate.credential_code,
          record?.recipient,
          record?.courseName,
        ),
    );
    total = requests.length;
    emptyText = tr(filtered ? "No matching requests." : "No examination-paper requests yet.");
    rows = requests.slice(0, limit).map(({ request: r, record }) => (
      <article
        data-motion-enter
        key={r.id}
        className="cert-card flex flex-wrap items-center justify-between gap-4"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span className="cert-status">{tr(r.status)}</span>
            {new Date(r.created_at).toLocaleDateString(intlLocale)}
          </div>
          <h2 className="mt-3 text-lg font-semibold">{r.organization}</h2>
          <p className="mt-1 text-sm">
            {r.requester_name} ·{" "}
            {r.papers.map((p) => tr(labels[p as keyof typeof labels])).join(", ")}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            {[record?.recipient, record?.certificate.credential_code].filter(Boolean).join(" · ")}
          </p>
        </div>
        <GlassButton onClick={() => edit({ type: "request", request: r })}>
          {tr("Review request")}
        </GlassButton>
      </article>
    ));
  } else {
    const templates = data.templates.filter((t) =>
      matchesRecord(query, t.title, t.name, t.statement, ...t.required_fields),
    );
    total = templates.length;
    emptyText = tr(filtered ? "No matching templates." : "No templates yet.");
    rows = (
      <div className="cert-grid">
        {templates.slice(0, limit).map((t) => (
          <article data-motion-enter key={t.id} className="cert-card">
            <p className="text-sm font-medium text-blue-800">
              {tr("English ·")} {t.name}
            </p>
            <h2 className="mt-3 font-serif text-2xl">{t.title}</h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">{t.statement}</p>
            <p className="mt-4 mb-5 text-sm">
              {t.required_fields.length
                ? tr("Additional fields: {value0}", { value0: t.required_fields.join(", ") })
                : tr("Standard certificate fields")}
            </p>
            <GlassButton
              disabled={demoMode}
              onClick={() => edit({ type: "issue", template: t.id })}
            >
              {tr("Use template")}
            </GlassButton>
          </article>
        ))}
      </div>
    );
  }
  return (
    <>
      <section data-motion-enter className="cert-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">
              {title}{" "}
              <span role="status" className="ml-1 text-base font-medium text-slate-500">
                {total}
              </span>
            </h2>
            {tab === "certificates" && summary && (
              <p className="mt-1 text-sm text-slate-600">{summary}</p>
            )}
          </div>
          {actions}
        </div>
        {tab === "progress" && summary}
        <div className="cert-filters">
          <GlassSearchField
            role="textbox"
            clearable
            size="lg"
            value={query}
            onValueChange={(v) => {
              setQuery(v);
              setLimit(12);
            }}
            aria-label={searchLabel}
            placeholder={placeholder}
            className="min-w-0 flex-1 basis-52"
          />
          {tab === "progress" && (scoped || courseOptions.length > 1) && (
            <GlassClassSelect
              label={tr("Course")}
              size="lg"
              value={cohort ?? ""}
              onValueChange={(v) => {
                setLimit(12);
                go(tab, v);
              }}
              options={[
                { value: "", label: tr("All courses") },
                ...courseOptions.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          )}
          {!!statuses.length && (
            <GlassClassSelect
              label={tr("Status")}
              value={status}
              size="lg"
              onValueChange={(v) => {
                setStatus(v);
                setLimit(12);
              }}
              options={["", ...statuses].map((value) => ({
                value,
                label: tr(value || "All statuses"),
              }))}
            />
          )}
          {tab === "certificates" && (
            <GlassClassSelect
              label={tr("Sort by")}
              size="lg"
              value={oldest ? "old" : "new"}
              onValueChange={(v) => setOldest(v === "old")}
              options={[
                { value: "new", label: tr("Newest first") },
                { value: "old", label: tr("Oldest first") },
              ]}
            />
          )}
        </div>
        {tab === "progress" && ((staff && !admin) || scoped) && (
          <div className="cert-actions mt-4">
            {staff && !admin && (
              <>
                <GlassButton disabled={demoMode} onClick={() => edit({ type: "weights" })}>
                  <Settings2 size={16} />
                  {tr("Grading weights")}
                </GlassButton>
                <GlassButton disabled={demoMode} onClick={() => edit({ type: "assessment" })}>
                  <Plus size={16} />
                  {tr("Record assessments")}
                </GlassButton>
              </>
            )}
            {scoped && <GlassButton onClick={reset}>{tr("Show all courses")}</GlassButton>}
          </div>
        )}
      </section>
      {total ? (
        rows
      ) : (
        <div data-motion-enter className="cert-card py-12 text-center text-sm">
          <Award className="mx-auto mb-4 text-blue-800" size={32} />
          <p>{emptyText}</p>
          {filtered ? (
            <GlassButton className="mt-5" onClick={reset}>
              {tr("Reset filters")}
            </GlassButton>
          ) : (
            tab === "certificates" && (
              <GlassButton className="mt-5" onClick={() => go("progress")}>
                {tr("View course progress")}
              </GlassButton>
            )
          )}
        </div>
      )}
      {total > limit && (
        <div className="cert-card flex justify-center">
          <GlassButton onClick={() => setLimit(limit + 12)}>{tr("Show more")}</GlassButton>
        </div>
      )}
    </>
  );
}
function RecordEditor({
  editor,
  data,
  cohort,
  close,
  done,
}: {
  editor: Editor;
  data: Workspace;
  cohort?: string;
  close: () => void;
  done: () => void;
}) {
  const { tr } = usePortalI18n();
  const enrollment = "enrollment" in editor ? editor.enrollment : undefined;
  const props = {
    data,
    onDone: done,
    initialCourse: enrollment?.class_id ?? cohort,
    initialStudent: enrollment?.student_id,
  };
  const title = {
    assessment: tr("Record course assessments"),
    weights: tr("Course grading weights"),
    issue: tr("Issue a certificate"),
    template: tr("Add certificate template"),
    manage: tr(
      editor.type === "manage" && editor.certificate.revoked_at
        ? "Permanently erase certificate"
        : "Revoke certificate",
    ),
    request: tr("Examination-paper request"),
  }[editor.type];
  const description =
    editor.type === "weights"
      ? tr("Set the contribution of each assessment to the final course score.")
      : editor.type === "manage"
        ? tr("Only administrators can revoke or permanently erase certificates.")
        : editor.type === "request"
          ? tr("Verify the requester’s authority before sharing original records.")
          : tr("Academic records · Aura Academy");
  return (
    <GlassModal
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      role="dialog"
      size="lg"
      className="aura-glass-overlay-modal cert-modal"
      aria-describedby="record-description"
    >
      <GlassModal.Header>
        <GlassModal.Title>
          {title} {editor.type === "manage" && editor.certificate.credential_code}
        </GlassModal.Title>
        <GlassModal.Close aria-label={tr("Close")} data-side="far" />
      </GlassModal.Header>
      <GlassModal.Body className="aura-overlay-body">
        <p id="record-description" className="aura-overlay-description">
          {description}
        </p>
        {editor.type === "assessment" && <AssessmentForm {...props} />}
        {editor.type === "weights" && <WeightsForm {...props} />}
        {editor.type === "issue" && <IssueForm {...props} initialTemplate={editor.template} />}
        {editor.type === "template" && <TemplateForm onDone={done} />}
        {editor.type === "manage" && (
          <ManageCertificate certificate={editor.certificate} onDone={done} />
        )}
        {editor.type === "request" && (
          <RequestReview request={editor.request} data={data} onDone={done} />
        )}
      </GlassModal.Body>
    </GlassModal>
  );
}
function ManageCertificate({
  certificate: c,
  onDone,
}: {
  certificate: Certificate;
  onDone: () => void;
}) {
  const { tr } = usePortalI18n();

  const [erase, setErase] = useState(false);
  return (
    <MutationForm
      destructive
      disabled={!erase && Boolean(c.revoked_at)}
      label={erase ? tr("Permanently erase certificate") : tr("Revoke certificate")}
      onDone={onDone}
      submit={async (f) => {
        if (erase) {
          if (f.get("confirmation") !== c.credential_code)
            throw new Error("Enter the exact serial number to confirm.");
          await eraseCertificate(c.id!);
        } else await revokeCertificate(c.id!, String(f.get("reason")).trim());
      }}
    >
      <label className="flex gap-3 text-sm">
        <input type="checkbox" checked={erase} onChange={(e) => setErase(e.target.checked)} />
        {tr("Permanently erase this certificate")}
      </label>
      {erase ? (
        <>
          <p className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
            {tr(
              "This permanently removes the certificate and its paper requests. Its QR link will no longer resolve.",
            )}
          </p>
          <label className="block text-sm">
            {tr("Type")} {c.credential_code} {tr("to confirm")}
            <Input name="confirmation" required className="mt-2" />
          </label>
        </>
      ) : c.revoked_at ? (
        <p className="text-sm text-red-800">
          {tr("Already revoked:")} {c.revocation_reason}
        </p>
      ) : (
        <label className="block text-sm">
          {tr("Revocation reason (shown publicly)")}
          <Input name="reason" required maxLength={1000} className="mt-2" />
        </label>
      )}
    </MutationForm>
  );
}
function RequestReview({
  request: r,
  data,
  onDone,
}: {
  request: PaperRequest;
  data: Workspace;
  onDone: () => void;
}) {
  const { tr } = usePortalI18n();

  const c = data.certificates.find((c) => c.id === r.certificate_id),
    a = data.evidence.find((e) => e.id === c?.id);
  return (
    <MutationForm
      onDone={onDone}
      label={tr("Save request status")}
      submit={async (f) => {
        await updateRequest(r.id, String(f.get("status")), String(f.get("note")));
      }}
    >
      <div className="space-y-2 text-sm">
        <p className="font-semibold">
          {r.organization} · {r.requester_name}
        </p>
        <a className="text-sky-800 underline" href={`mailto:${r.email}`}>
          {r.email}
        </a>
        <p>
          {tr("Certificate:")} {c?.credential_code}
        </p>
        <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 leading-6">{r.purpose}</p>
        <p>
          {tr("Requested:")} {r.papers.map((p) => tr(labels[p as keyof typeof labels])).join(", ")}
        </p>
      </div>
      <div className="space-y-3">
        {r.papers.map((p) => {
          const url = safeUrl(a?.[`${p}_url` as "midterm_url"]);
          return (
            <div key={p} className="text-sm">
              {url ? (
                <a
                  className="text-sky-800 underline"
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tr("Open")} {tr(labels[p as keyof typeof labels])} {tr("record")}
                </a>
              ) : (
                <span className="text-slate-500">
                  {tr(labels[p as keyof typeof labels])} {tr("record link unavailable.")}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs leading-5 text-slate-500">
        {tr(
          "Contact the requester and share authorized papers through your approved delivery channel. Changing status does not send an email or grant access to files.",
        )}
      </p>
      <label className="block text-sm">
        {tr("Status")}
        <select name="status" defaultValue={r.status} className={selectClass}>
          {requestStatuses.map((s) => (
            <option key={s} value={s}>
              {tr(s)}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        {tr("Internal review / delivery notes")}
        <textarea
          name="note"
          defaultValue={r.staff_note}
          maxLength={4000}
          className="mt-2 min-h-24 w-full rounded-lg border p-3"
        />
      </label>
    </MutationForm>
  );
}
