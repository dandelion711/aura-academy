import { usePortalI18n } from "@/i18n/PortalI18n";
import { notificationErrorMessage } from "@/lib/notification-schema";
import { useEffect, useState } from "react";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase, canUseSupabase } from "@/lib/supabase";
import { useNotifications } from "@/context/NotificationProvider";
import { usePortalLocation } from "@/hooks/use-portal-location";
import type { MonthlyReportVersion } from "@/lib/notifications";

export function MonthlyReports() {
  const { tr, intlLocale } = usePortalI18n();

  const [reports, setReports] = useState<MonthlyReportVersion[]>([]);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const { refreshVersion } = useNotifications();
  const { open } = usePortalLocation();
  useEffect(() => {
    let cancelled = false;
    if (!canUseSupabase() || !supabase) return;
    void supabase
      .from("monthly_report_versions")
      .select("*", { count: "exact" })
      .order("published_at", { ascending: false })
      .limit(limit)
      .then(({ data, error: caught, count }) => {
        if (cancelled) return;
        setError(caught ? notificationErrorMessage(caught) : "");
        if (!caught) {
          setReports(data as MonthlyReportVersion[]);
          setTotal(count ?? 0);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [refreshVersion, limit]);
  return (
    <section className="portal-card mb-5 rounded-[26px] p-5 sm:p-6">
      <h2 className="font-serif text-2xl">{tr("Monthly reports")}</h2>
      <p className="mt-2 text-sm text-slate-500">
        {tr("A combined report appears when all your subject evaluations have been submitted.")}
      </p>
      {error ? (
        <p className="mt-4 text-red-700">{tr(error)}</p>
      ) : !reports.length ? (
        <p className="mt-5 text-sm text-slate-500">{tr("No published reports yet.")}</p>
      ) : (
        <div className="mt-4 divide-y">
          {reports.map((report) => (
            <button
              key={report.id}
              onClick={() => open({ view: "performance", report: report.id })}
              className="flex w-full items-center gap-4 py-4 text-left hover:text-sky-700"
            >
              <FileCheck2 className="h-5 w-5 text-sky-700" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">
                  {report.snapshot.month} {tr("performance report")}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {report.snapshot.subjects.length} {tr("subjects · Version")} {report.revision}{" "}
                  {tr("· Published")} {new Date(report.published_at).toLocaleDateString(intlLocale)}
                </span>
              </span>
              <span aria-hidden>→</span>
            </button>
          ))}
        </div>
      )}
      {reports.length < total && (
        <Button variant="outline" onClick={() => setLimit((value) => value + 10)}>
          {tr("Load more reports")}
        </Button>
      )}
    </section>
  );
}

export function ReportContent({ report }: { report: MonthlyReportVersion }) {
  const { tr, intlLocale } = usePortalI18n();

  return (
    <>
      <p className="text-xs uppercase tracking-widest text-sky-700">
        {tr("Published monthly evaluation")}
      </p>
      <h1 className="mt-2 font-serif text-3xl">
        {report.snapshot.month} {tr("performance report")}
      </h1>
      <p className="mt-3 text-sm text-slate-500">
        {tr("All")} {report.snapshot.subjects.length}{" "}
        {tr("subject evaluations submitted · Version")} {report.revision} ·{" "}
        {new Date(report.published_at).toLocaleString(intlLocale)}
      </p>
      <div className="mt-6 space-y-4">
        {report.snapshot.subjects.map((subject) => (
          <article key={subject.subject_id} className="rounded-2xl border bg-white/60 p-5">
            <div className="flex justify-between gap-4">
              <div>
                <h2 className="font-semibold">{subject.subject_name}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {subject.class_name} · {subject.teacher_name}
                </p>
              </div>
              <span className="font-serif text-3xl text-sky-800">{subject.score}%</span>
            </div>
            {subject.note && (
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {subject.note}
              </p>
            )}
          </article>
        ))}
      </div>
      <p className="mt-5 text-xs text-slate-400">
        {tr(
          "This is a saved copy of the report as published. Later corrections appear as a new version.",
        )}
      </p>
    </>
  );
}

type Detail = { title: string; meta: string; body: string } | { report: MonthlyReportVersion };
export function PortalRecordDetail() {
  const { tr, intlLocale } = usePortalI18n();

  const { location, setActive } = usePortalLocation();
  const { refreshVersion } = useNotifications();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const { report, lesson, announcement } = location;
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setData(null);
    const load = async (): Promise<Detail | null> => {
      if (!canUseSupabase() || !supabase) return null;
      if (report) {
        const { data, error } = await supabase
          .from("monthly_report_versions")
          .select("*")
          .eq("id", report)
          .maybeSingle();
        if (error) throw error;
        return data ? { report: data as MonthlyReportVersion } : null;
      }
      if (announcement) {
        const { data, error } = await supabase
          .from("announcements")
          .select("title,body,author_name,published_at")
          .eq("id", announcement)
          .maybeSingle();
        if (error) throw error;
        return data
          ? {
              title: data.title,
              body: data.body,
              meta: `${data.author_name} · ${new Date(data.published_at).toLocaleString(intlLocale)}`,
            }
          : null;
      }
      const { data, error } = await supabase
        .from("lesson_homework_register")
        .select("subject_name,class_name,starts_at,status,note")
        .eq("lesson_id", lesson!)
        .maybeSingle();
      if (error) throw error;
      const labels: Record<string, string> = {
        completed: tr("Completed"),
        incomplete: tr("Not completed"),
        poor: tr("Completed poorly"),
        not_assigned: tr("No homework assigned"),
      };
      return data
        ? {
            title: tr("{value0} homework", { value0: data.subject_name }),
            body: `${labels[data.status] ?? data.status}${data.note ? `\n\n${data.note}` : ""}`,
            meta: `${data.class_name} · ${new Date(data.starts_at).toLocaleString(intlLocale)}`,
          }
        : null;
    };
    void load()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((caught) => {
        if (!cancelled) setError(notificationErrorMessage(caught));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [report, lesson, announcement, refreshVersion, tr, intlLocale]);
  return (
    <section className="portal-card rounded-[26px] p-5 sm:p-7">
      <Button
        variant="ghost"
        onClick={() => setActive(location.view ?? "notifications")}
        className="mb-5"
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        {tr("Back")}
      </Button>
      {loading ? (
        <p className="py-8 text-slate-500">{tr("Loading…")}</p>
      ) : error ? (
        <p className="text-red-700">{tr(error)}</p>
      ) : !data ? (
        <p className="py-8 text-slate-500">
          {tr("This record is no longer available or you no longer have access to it.")}
        </p>
      ) : "report" in data ? (
        <ReportContent report={data.report} />
      ) : (
        <>
          <h1 className="font-serif text-3xl">{data.title}</h1>
          <p className="mt-3 text-xs text-sky-700">{data.meta}</p>
          <p className="mt-6 whitespace-pre-wrap text-sm leading-7 text-slate-600">{data.body}</p>
        </>
      )}
    </section>
  );
}
