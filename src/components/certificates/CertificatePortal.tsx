import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { usePwa } from "@/context/PwaProvider";
import { usePageEntrance } from "@/hooks/use-page-entrance";
import { useNavigationIndicator } from "@/hooks/use-navigation-indicator";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  LockKeyhole,
  Award,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  FileCheck2,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  enabledComponents,
  effectiveWeights,
  labels,
  defaultWeights,
  finalScore,
  safeUrl,
  newestCertificates,
  evaluationLocked,
  examAvailable,
  type ExamComponent,
  type Workspace,
  type Certificate,
  type PaperRequest,
} from "@/lib/certificates/domain";
import {
  loadWorkspace,
  revokeCertificate,
  eraseCertificate,
  updateRequest,
} from "@/lib/certificates/api";
import { previewWorkspace } from "@/lib/certificates/demo";
import { certificateLanguageName } from "@/lib/certificates/presentation";
import {
  AssessmentForm,
  IssueForm,
  WeightsForm,
  TemplateForm,
  MutationForm,
  selectClass,
} from "./CertificateForms";
import { TeacherEvaluationDialog, AdminTeacherEvaluations } from "./TeacherEvaluation";
import { VerificationSearch } from "./PublicVerification";
import { AuraLogo } from "@/components/AuraLogo";

type Tab = "progress" | "certificates" | "requests" | "templates" | "evaluations";
type Editor = "assessment" | "weights" | "issue" | "template" | null;
export function CertificatePortal() {
  const { tr, intlLocale } = usePortalI18n();
  const { setSettingsOpen } = usePwa();

  const { user, loading, demoMode, signOut } = useAuth();
  const { tab: selectedTab, cohort } = useSearch({ from: "/certificates" });
  const navigate = useNavigate();
  const admin = user?.role === "admin";
  const staff = Boolean(user && user.role !== "student");
  const [data, setData] = useState<Workspace | null>(null),
    [error, setError] = useState(""),
    [fetching, setFetching] = useState(false),
    [revision, setRevision] = useState(0);
  const tab: Tab =
    (!staff && (selectedTab === "requests" || selectedTab === "templates")) ||
    (!admin && selectedTab === "evaluations")
      ? "certificates"
      : (selectedTab ?? (staff ? "progress" : "certificates"));
  function setTab(value: Tab) {
    void navigate({
      to: "/certificates",
      search: { tab: value, ...(value === "progress" && cohort ? { cohort } : {}) },
    });
  }
  const [editor, setEditor] = useState<Editor>(null),
    [query, setQuery] = useState("");
  const [manage, setManage] = useState<Certificate | null>(null),
    [request, setRequest] = useState<PaperRequest | null>(null);
  const [evaluation, setEvaluation] = useState<{
    classId: string;
    studentId: string;
    component: ExamComponent;
  } | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const records = useRef<HTMLDivElement>(null);
  usePageEntrance(page, user?.id ?? "public", !staff);
  useNavigationIndicator(navigation, Boolean(user) && !staff, "x");
  useEffect(() => {
    let active = true;
    setData(null);
    setEvaluation(null);
    setError("");
    if (!user) return;
    if (demoMode) {
      setData(previewWorkspace(user.id));
      return;
    }
    setFetching(true);
    loadWorkspace(staff, admin)
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setFetching(false);
      });
    return () => {
      active = false;
    };
  }, [user, demoMode, revision, staff, admin]);
  function done() {
    if (editor === "issue") {
      setTab("certificates");
      setQuery("");
    }
    setEditor(null);
    setEvaluation(null);
    setManage(null);
    setRequest(null);
    setRevision((v) => v + 1);
  }
  const certificates = newestCertificates(data?.certificates ?? []).filter((c) =>
    `${c.credential_code} ${c.title} ${c.details?.student_name ?? ""} ${c.details?.course_name ?? data?.courses.find((course) => course.id === c.class_id)?.name ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const enrollments =
    data?.enrollments.filter(
      (e) =>
        (staff || e.student_id === user?.id) &&
        (!cohort || e.class_id === cohort) &&
        `${data.courses.find((c) => c.id === e.class_id)?.name} ${data.people.find((p) => p.id === e.student_id)?.full_name}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    ) ?? [];
  // Rebuild when displayed DOM records change, without replaying for unchanged search results.
  const recordMotionKey = JSON.stringify([
    tab,
    data ? "ready" : "loading",
    tab === "progress"
      ? enrollments.map((e) => [e.class_id, e.student_id])
      : certificates.map((c) => c.id),
  ]);
  usePageEntrance(records, recordMotionKey, !staff);
  const completed =
    data?.assessments.filter(
      (a) =>
        finalScore(
          a,
          data.grading.find((g) => g.class_id === a.class_id) ?? defaultWeights,
          data.courses.find((c) => c.id === a.class_id)?.learning_features,
        ) !== null &&
        data.enrollments.some((e) => e.class_id === a.class_id && e.student_id === a.student_id),
    ).length ?? 0;
  const verification = (
    <section
      data-motion-enter
      className="certificate-verification mb-8 grid items-center gap-5 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2"
    >
      <div className="flex items-center gap-3">
        <ShieldCheck className="text-emerald-700" size={24} />
        <div>
          <h2 className="text-sm font-semibold">{tr("Verify a certificate")}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {tr("Search by its unique serial number. No account needed.")}
          </p>
        </div>
      </div>
      <VerificationSearch />
    </section>
  );
  return (
    <div
      ref={page}
      data-motion-scope
      className={`min-h-screen bg-[#f4f6f8] text-slate-800 ${!staff ? "certificate-portal" : ""}`}
    >
      <a href="#certificate-content" className="portal-skip-link">
        {tr("Skip to content")}
      </a>
      <header className="pwa-page-header border-b border-slate-200 bg-white px-5 sm:px-8">
        <div className="mx-auto flex min-h-20 max-w-7xl flex-wrap items-center justify-between gap-4 py-4">
          <Link to="/">
            <AuraLogo sizes="112px" alt="Aura Academy" className="w-28" />
          </Link>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 text-slate-600"
            >
              <Settings2 size={16} aria-hidden="true" /> {tr("Settings")}
            </button>
            {user ? (
              <>
                <Link
                  to="/portal"
                  search={cohort ? { view: "performance", cohort } : {}}
                  className="inline-flex items-center gap-2 text-slate-500"
                >
                  <ArrowLeft size={15} />
                  <span>{tr("Learning center")}</span>
                </Link>
                <span className="hidden text-slate-500 sm:block">
                  {user.name} · {tr(user.role)}
                </span>
                <button className="text-slate-600 hover:underline" onClick={() => void signOut()}>
                  {tr("Sign out")}
                </button>
              </>
            ) : (
              <Link
                to="/login"
                search={{ returnTo: "/certificates" }}
                className="rounded-lg bg-[#17324b] px-4 py-2 text-white"
              >
                {tr("Student & staff sign in")}
              </Link>
            )}
          </div>
        </div>
      </header>
      <main
        id="certificate-content"
        aria-busy={loading || fetching}
        data-ready={Boolean(user && data && !fetching && !error)}
        data-failed={Boolean(error)}
        tabIndex={-1}
        className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12"
      >
        <div data-motion-enter className="mb-8 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-sky-700">
              {tr("Aura Academy · Academic records")}
            </p>
            <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">
              {tr("Certificate portal")}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-500">
              {user
                ? staff
                  ? tr("Your progress, achievements and verified credentials in one place.")
                  : tr("Your certificates from every course, newest first.")
                : tr("Verify an achievement. Request the records behind it.")}
            </p>
          </div>
          {staff && (
            <Button
              disabled={!data || demoMode}
              onClick={() => setEditor("issue")}
              className="bg-[#17324b]"
            >
              <Plus size={16} /> {tr("Issue certificate")}
            </Button>
          )}
        </div>
        {demoMode && (
          <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            {tr(
              "Preview data · Explore the portal. Sign in with an academy account to save records or issue certificates.",
            )}
          </p>
        )}
        {!user && verification}
        {loading ? (
          <p role="status">{tr("Loading your account…")}</p>
        ) : !user ? (
          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl bg-[#17324b] p-8 text-white">
              <BookOpen size={28} className="text-sky-200" />
              <h2 className="mt-5 font-serif text-3xl">{tr("Every step of your study.")}</h2>
              <p className="mt-3 max-w-md text-sm leading-7 text-slate-300">
                {tr(
                  "Sign in with your existing student portal account to follow your course scores, explore your assessment records and view your certificates.",
                )}
              </p>
              <Button asChild className="mt-6 bg-white text-slate-900 hover:bg-slate-100">
                <Link to="/login" search={{ returnTo: "/certificates" }}>
                  {tr("Open my records")} <ArrowUpRight size={16} />
                </Link>
              </Button>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-8">
              <FileCheck2 size={28} className="text-sky-700" />
              <h2 className="mt-5 font-serif text-3xl">{tr("For employers & organizations")}</h2>
              <p className="mt-3 text-sm leading-7 text-slate-500">
                {tr(
                  "Enter a certificate serial number above or scan its QR code to see the original online record and issuer contacts. Request midterm, final examination or performance records from the verified certificate page.",
                )}
              </p>
            </section>
          </div>
        ) : (
          <>
            {staff && (
              <div className="certificate-stats mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {[
                  [
                    BookOpen,
                    staff ? tr("Course enrollments") : tr("My courses"),
                    data?.enrollments.length ?? "—",
                  ],
                  [Award, tr("Completed assessments"), data ? completed : "—"],
                  [
                    FileCheck2,
                    tr("Active certificates"),
                    data ? data.certificates.filter((c) => !c.revoked_at).length : "—",
                  ],
                ].map(([Icon, title, value]) => {
                  const I = Icon as typeof Award;
                  return (
                    <div
                      key={String(title)}
                      data-motion-enter
                      className="certificate-summary flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5"
                    >
                      <div>
                        <p className="text-xs text-slate-500">{String(title)}</p>
                        <p className="mt-2 text-3xl font-semibold">{String(value)}</p>
                      </div>
                      <I size={25} className="text-sky-700" strokeWidth={1.5} />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="certificate-workspace-toolbar mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200">
              <nav
                ref={navigation}
                className="certificate-tabs flex max-w-full gap-5 overflow-x-auto"
                aria-label={tr("Certificate workspace")}
              >
                {!staff && (
                  <span
                    data-nav-indicator
                    aria-hidden="true"
                    className="certificate-tab-indicator"
                  />
                )}
                {(
                  [
                    ...(staff
                      ? [
                          "progress",
                          "certificates",
                          "requests",
                          "templates",
                          ...(admin ? ["evaluations"] : []),
                        ]
                      : ["certificates", "progress"]),
                  ] as Tab[]
                ).map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      setTab(t);
                      setQuery("");
                    }}
                    aria-current={tab === t ? "page" : undefined}
                    className={`whitespace-nowrap border-b-2 py-4 text-sm ${tab === t ? "border-sky-800 font-semibold text-sky-900" : "border-transparent text-slate-500"}`}
                  >
                    {
                      {
                        progress: tr("Course progress"),
                        certificates: staff ? tr("All certificates") : tr("My certificates"),
                        requests: tr("Paper requests"),
                        templates: tr("Templates"),
                        evaluations: tr("Teacher evaluations"),
                      }[t]
                    }
                    {t === "requests" && data?.requests.some((r) => r.status === "pending") && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 text-xs text-amber-800">
                        {data.requests.filter((r) => r.status === "pending").length}
                      </span>
                    )}
                  </button>
                ))}
              </nav>
            </div>
            {error && (
              <div role="alert" className="mb-6 rounded-xl bg-red-50 p-5 text-sm text-red-800">
                <PortalErrorMessage error={error} fallback="Could not load certificate records:" />
                <Button
                  variant="outline"
                  className="ml-4"
                  onClick={() => setRevision((v) => v + 1)}
                >
                  {tr("Retry")}
                </Button>
              </div>
            )}
            {fetching && (
              <p role="status" className="mb-6 text-sm text-slate-500">
                {tr("Loading academic records…")}
              </p>
            )}
            {data && (
              <div ref={records} data-motion-scope>
                {(tab === "progress" || tab === "certificates") && (
                  <div className="mb-5 flex flex-wrap justify-between gap-3">
                    <div className="relative w-full sm:max-w-sm">
                      <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                      <Input
                        aria-label={
                          tab === "certificates"
                            ? tr("Search certificates")
                            : staff
                              ? tr("Search courses or students")
                              : tr("Search courses")
                        }
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="bg-white pl-9"
                        placeholder={
                          tab === "certificates"
                            ? staff
                              ? tr("Search serial, student or certificate…")
                              : tr("Search serial or certificate…")
                            : staff
                              ? tr("Search courses or students…")
                              : tr("Search courses…")
                        }
                      />
                    </div>
                    {staff && tab === "progress" && (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          disabled={demoMode}
                          onClick={() => setEditor("weights")}
                        >
                          <Settings2 size={15} /> {tr("Grading weights")}
                        </Button>
                        <Button disabled={demoMode} onClick={() => setEditor("assessment")}>
                          <Plus size={15} /> {tr("Record assessments")}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                {cohort && tab === "progress" && (
                  <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 text-sm">
                    <span className="min-w-0 flex-1 text-slate-600">
                      {data.courses.find((course) => course.id === cohort)?.name ??
                        tr("Selected class")}
                    </span>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setQuery("");
                        void navigate({ to: "/certificates", search: { tab } });
                      }}
                    >
                      {tr("Show all courses")}
                    </Button>
                  </div>
                )}
                {tab === "progress" && (
                  <div className="grid gap-5 lg:grid-cols-2">
                    {enrollments.map((e) => {
                      const c = data.courses.find((c) => c.id === e.class_id),
                        a = data.assessments.find(
                          (a) => a.class_id === e.class_id && a.student_id === e.student_id,
                        ),
                        w = effectiveWeights(
                          data.grading.find((w) => w.class_id === e.class_id) ?? defaultWeights,
                          c?.learning_features,
                        ),
                        enabled = enabledComponents(c?.learning_features),
                        score = finalScore(a, w, c?.learning_features),
                        count = enabled.filter((k) => a?.[`${k}_score`] != null).length;
                      return (
                        <article
                          key={`${e.class_id}:${e.student_id}`}
                          data-motion-enter
                          className="certificate-record rounded-2xl border border-slate-200 bg-white p-6"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-xs uppercase tracking-wider text-sky-700">
                                {c?.level} · {c?.language}
                              </p>
                              <h2 className="mt-2 text-lg font-semibold">
                                {c?.name ?? tr("Course")}
                              </h2>
                              {staff && (
                                <p className="mt-1 text-sm text-slate-500">
                                  {data.people.find((p) => p.id === e.student_id)?.full_name ??
                                    tr("Student")}
                                </p>
                              )}
                            </div>
                            <span
                              className={`whitespace-nowrap rounded-full px-3 py-1 text-xs ${score === null ? "bg-sky-50 text-sky-700" : "bg-emerald-50 text-emerald-700"}`}
                            >
                              {!enabled.length
                                ? tr("Ungraded")
                                : score === null
                                  ? tr("In progress")
                                  : tr("Graded")}
                            </span>
                          </div>
                          {!enabled.length && (
                            <p className="my-6 text-sm text-slate-500">
                              {tr(
                                "Scores and exams are disabled for this cohort. Certificates can be issued without grades.",
                              )}
                            </p>
                          )}
                          {!!enabled.length && (
                            <div className="my-6 flex flex-wrap items-end justify-between gap-3">
                              <div>
                                <p className="text-xs text-slate-500">{tr("Final course score")}</p>
                                <p className="mt-1 whitespace-nowrap font-serif text-4xl">
                                  {score ?? "—"}
                                  <span className="text-lg text-slate-400"> / 100</span>
                                </p>
                              </div>
                              <p className="text-xs text-slate-500">
                                {tr("{value0} of {value1} components graded", {
                                  value0: count,
                                  value1: enabled.length,
                                })}
                              </p>
                            </div>
                          )}
                          <div className="mb-5 h-1.5 rounded-full bg-slate-100">
                            <div
                              data-motion-progress
                              className="h-full rounded-full bg-sky-700"
                              style={{
                                width: `${enabled.length ? (count / enabled.length) * 100 : 0}%`,
                              }}
                            />
                          </div>
                          <div className="space-y-3">
                            {enabled.map((k) => {
                              const locked =
                                !staff && k !== "performance" && evaluationLocked(a, k);
                              const available =
                                k === "performance"
                                  ? Boolean(
                                      a && (a.performance_score !== null || a.performance_url),
                                    )
                                  : examAvailable(a, k);
                              const url = locked ? undefined : safeUrl(a?.[`${k}_url`]);
                              return (
                                <div
                                  key={k}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-3 text-sm"
                                >
                                  <div>
                                    {url ? (
                                      <a
                                        href={url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-sky-800 underline underline-offset-4"
                                      >
                                        {tr(labels[k])}
                                        <ArrowUpRight size={13} />
                                      </a>
                                    ) : (
                                      <span>
                                        {tr(labels[k])}
                                        <span className="ml-2 text-xs text-slate-400">
                                          {locked
                                            ? tr("Complete evaluation to view result")
                                            : available
                                              ? tr("Record not shared")
                                              : tr("No records yet")}
                                        </span>
                                      </span>
                                    )}
                                    <span className="ml-2 text-xs text-slate-500">
                                      {w[`${k}_weight`]}%
                                    </span>
                                  </div>
                                  {locked ? (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      disabled={demoMode}
                                      onClick={() =>
                                        setEvaluation({
                                          classId: e.class_id,
                                          studentId: e.student_id,
                                          component: k,
                                        })
                                      }
                                    >
                                      <LockKeyhole size={15} aria-hidden="true" />
                                      {tr("Evaluate teacher")}
                                    </Button>
                                  ) : (
                                    <strong>{a?.[`${k}_score`] ?? "—"}</strong>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          {!staff &&
                            score !== null &&
                            !data.certificates.some(
                              (certificate) =>
                                certificate.class_id === e.class_id && !certificate.revoked_at,
                            ) && (
                              <p className="mt-5 border-t border-slate-200 pt-4 text-sm leading-6 text-slate-600">
                                {tr(
                                  "Assessments complete. Your certificate will appear here when the academy issues it.",
                                )}
                              </p>
                            )}
                          {a?.feedback && (
                            <p className="mt-5 text-sm leading-6 text-slate-500">{a.feedback}</p>
                          )}
                        </article>
                      );
                    })}
                    {!enrollments.length && (
                      <Empty
                        text={
                          query.trim() || cohort
                            ? tr("No matching course enrollments.")
                            : tr(
                                "No course records yet. The academy will add your enrolled courses here.",
                              )
                        }
                      >
                        {(query.trim() || cohort) && (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setQuery("");
                              void navigate({ to: "/certificates", search: { tab } });
                            }}
                          >
                            {tr("Show all courses")}
                          </Button>
                        )}
                      </Empty>
                    )}
                  </div>
                )}
                {tab === "certificates" && (
                  <div className="space-y-3">
                    {certificates.map((c) => (
                      <article
                        key={c.id}
                        data-motion-enter
                        className="certificate-record flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5"
                      >
                        <div className="flex items-center gap-4">
                          <div
                            className={`rounded-xl p-3 ${c.revoked_at ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}
                          >
                            <Award size={24} />
                          </div>
                          <div>
                            <p className="font-mono text-xs tracking-wider text-slate-500">
                              {c.credential_code}
                            </p>
                            <h2 className="mt-1 font-semibold">{c.title}</h2>
                            {c.details?.course_name && (
                              <p className="mt-1 text-sm text-slate-600">
                                {c.details.course_name} ·{" "}
                                {tr(certificateLanguageName(c.language_code))}
                              </p>
                            )}
                            <p className="mt-1 text-sm text-slate-500">
                              {c.details?.student_name} {tr("· Issued")}{" "}
                              {new Date(c.issued_at).toLocaleDateString(intlLocale)}
                              {c.revoked_at && tr(" · Revoked")}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {c.details ? (
                            <Button variant="outline" asChild>
                              <Link to="/verify/$token" params={{ token: c.verification_token }}>
                                {tr("View certificate")} <ArrowUpRight size={15} />
                              </Link>
                            </Button>
                          ) : safeUrl(c.file_url) ? (
                            <Button variant="outline" asChild>
                              <a
                                href={safeUrl(c.file_url)}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {tr("View legacy file")}
                              </a>
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-500">
                              {tr("Historical record")}
                            </span>
                          )}
                          {user.role === "admin" && (
                            <Button
                              variant="outline"
                              disabled={demoMode}
                              onClick={() => setManage(c)}
                            >
                              {tr("Manage")}{" "}
                            </Button>
                          )}
                        </div>
                      </article>
                    ))}
                    {!certificates.length && (
                      <Empty
                        text={
                          query.trim()
                            ? tr("No certificates match your search.")
                            : tr(
                                "No certificates issued yet. The academy issues certificates after reviewing your completed assessments.",
                              )
                        }
                      >
                        {query.trim() ? (
                          <Button variant="outline" onClick={() => setQuery("")}>
                            {tr("Clear search")}
                          </Button>
                        ) : (
                          <Button variant="outline" onClick={() => setTab("progress")}>
                            {tr("View course progress")}
                          </Button>
                        )}
                      </Empty>
                    )}
                  </div>
                )}
                {admin && tab === "evaluations" && (
                  <AdminTeacherEvaluations
                    evaluations={data.evaluations ?? []}
                    courses={data.courses}
                  />
                )}
                {tab === "templates" && (
                  <>
                    <div className="mb-5 flex justify-end">
                      <Button disabled={demoMode} onClick={() => setEditor("template")}>
                        <Plus size={16} /> {tr("Add template")}
                      </Button>
                    </div>
                    <div className="grid gap-5 md:grid-cols-2">
                      {data.templates.map((t) => (
                        <article
                          key={t.id}
                          className="rounded-2xl border border-slate-200 bg-white p-6"
                        >
                          <p className="text-xs uppercase tracking-wider text-sky-700">
                            {tr("English ·")} {t.name}
                          </p>
                          <h2 className="mt-3 font-serif text-2xl">{t.title}</h2>
                          <p className="mt-3 text-sm leading-6 text-slate-500">{t.statement}</p>
                          <p className="mt-5 text-xs text-slate-500">
                            {t.required_fields.length
                              ? tr("Additional fields: {value0}", {
                                  value0: t.required_fields.join(", "),
                                })
                              : tr("Standard certificate fields")}
                          </p>
                        </article>
                      ))}
                    </div>
                  </>
                )}
                {tab === "requests" && (
                  <div className="space-y-3">
                    {[...data.requests]
                      .sort((a, b) => b.created_at.localeCompare(a.created_at))
                      .map((r) => (
                        <article
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5"
                        >
                          <div>
                            <p className="text-xs uppercase tracking-wide text-sky-700">
                              {tr(r.status)}
                            </p>
                            <h2 className="mt-2 font-semibold">{r.organization}</h2>
                            <p className="mt-1 text-sm text-slate-500">
                              {r.requester_name} ·{" "}
                              {
                                data.certificates.find((c) => c.id === r.certificate_id)
                                  ?.credential_code
                              }{" "}
                              · {new Date(r.created_at).toLocaleDateString(intlLocale)}
                            </p>
                          </div>
                          <Button variant="outline" onClick={() => setRequest(r)}>
                            {tr("Review request")}
                          </Button>
                        </article>
                      ))}
                    {!data.requests.length && (
                      <Empty text={tr("No examination-paper requests yet.")} />
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
        {user && <div className="mt-10">{verification}</div>}
        <p className="mt-12 text-center text-xs text-slate-400">
          {tr("Aura Academy · All certificates are issued in English.")}
        </p>
      </main>
      <TeacherEvaluationDialog
        evaluation={
          evaluation
            ? {
                ...evaluation,
                courseName: data?.courses.find((c) => c.id === evaluation.classId)?.name,
              }
            : null
        }
        onClose={() => setEvaluation(null)}
        onDone={done}
      />
      <Dialog
        open={Boolean(editor)}
        onOpenChange={(v) => {
          if (!v) setEditor(null);
        }}
      >
        <DialogContent
          closeLabel={tr("Close")}
          className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        >
          <DialogHeader>
            <DialogTitle>
              {
                {
                  assessment: tr("Record course assessments"),
                  weights: tr("Course grading weights"),
                  issue: tr("Issue a certificate"),
                  template: tr("Add certificate template"),
                }[editor ?? "issue"]
              }
            </DialogTitle>
            <DialogDescription>
              {editor === "weights"
                ? tr("Set the contribution of each assessment to the final course score.")
                : tr("Academic records · Aura Academy")}
            </DialogDescription>
          </DialogHeader>
          {data && editor === "assessment" && <AssessmentForm data={data} onDone={done} />}{" "}
          {data && editor === "weights" && <WeightsForm data={data} onDone={done} />}{" "}
          {data && editor === "issue" && <IssueForm data={data} onDone={done} />}{" "}
          {editor === "template" && <TemplateForm onDone={done} />}
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(manage)}
        onOpenChange={(v) => {
          if (!v) setManage(null);
        }}
      >
        <DialogContent closeLabel={tr("Close")}>
          <DialogHeader>
            <DialogTitle>
              {tr("Manage")} {manage?.credential_code}
            </DialogTitle>
            <DialogDescription>
              {tr("Only administrators can revoke or permanently erase certificates.")}
            </DialogDescription>
          </DialogHeader>
          {manage && <ManageCertificate certificate={manage} onDone={done} />}
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(request)}
        onOpenChange={(v) => {
          if (!v) setRequest(null);
        }}
      >
        <DialogContent
          closeLabel={tr("Close")}
          className="max-h-[90vh] overflow-y-auto sm:max-w-xl"
        >
          <DialogHeader>
            <DialogTitle>{tr("Examination-paper request")}</DialogTitle>
            <DialogDescription>
              {tr("Verify the requester’s authority before sharing original records.")}
            </DialogDescription>
          </DialogHeader>
          {request && data && <RequestReview request={request} data={data} onDone={done} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
function Empty({ text, children }: { text: string; children?: React.ReactNode }) {
  return (
    <div
      data-motion-enter
      className="certificate-empty col-span-full rounded-2xl border border-dashed border-slate-300 bg-white/50 px-6 py-16 text-center"
    >
      <Award className="mx-auto mb-4 text-slate-300" size={32} />
      <p className="mx-auto max-w-lg text-sm leading-6 text-slate-600">{text}</p>
      {children && <div className="mt-5 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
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
          {tr("Requested:")} {r.papers.map((p) => labels[p as keyof typeof labels]).join(", ")}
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
          {["pending", "reviewing", "fulfilled", "declined"].map((s) => (
            <option key={s} value={s}>
              {s}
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
