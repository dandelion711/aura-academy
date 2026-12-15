import { PortalErrorMessage } from "@/components/portal/PortalErrorMessage";
import { Button } from "@/components/ui/button";
import { GlassButton, GlassSpinner, GlassSwitch } from "@/components/ui/portal-glass";
import { useNotifications } from "@/context/NotificationProvider";
import { usePortalDetail } from "@/hooks/use-portal-detail";
import { usePortalLocation } from "@/hooks/use-portal-location";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { notificationErrorMessage } from "@/lib/notification-schema";
import type { MonthlyReportVersion } from "@/lib/notifications";
import { latestPerformanceReports } from "@/lib/performance";
import { canUseSupabase, supabase } from "@/lib/supabase";
import { ArrowLeft, FileCheck2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { BackgroundRefreshNotice } from "./BackgroundRefreshNotice";
import { useStudentGlass } from "./StudentPortalShared";

export function MonthlyReports({
  classId,
  reports,
}: {
  classId: string;
  reports: MonthlyReportVersion[];
}) {
  const { tr, intlLocale, count } = usePortalI18n();
  const glass = useStudentGlass();
  const historySwitchId = useId();
  const [limit, setLimit] = useState(10);
  const [history, setHistory] = useState(false);
  const { open } = usePortalLocation();
  const scoped = reports.filter(
    (report) =>
      report.class_id === classId ||
      report.snapshot.subjects.some((subject) => subject.class_id === classId),
  );
  const visible = (history ? scoped : latestPerformanceReports(scoped)).sort(
    (a, b) =>
      b.snapshot.month.localeCompare(a.snapshot.month) ||
      b.revision - a.revision ||
      a.id.localeCompare(b.id),
  );
  return (
    <section className="portal-card mb-5 rounded-[22px] p-5 sm:p-6">
      <h2 className="font-serif text-2xl">{tr("Monthly reports")}</h2>
      {scoped.length > latestPerformanceReports(scoped).length &&
        (glass ? (
          <div className="mt-2 inline-flex min-h-11 items-center gap-2.5 text-xs text-[var(--lg-muted)]">
            <GlassSwitch
              id={historySwitchId}
              checked={history}
              onCheckedChange={(checked) => {
                setHistory(checked);
                setLimit(10);
              }}
            />
            <label htmlFor={historySwitchId} className="cursor-pointer">
              {tr("Show previous versions")}
            </label>
          </div>
        ) : (
          <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-1 text-xs text-slate-500">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={history}
              onChange={(event) => {
                setHistory(event.target.checked);
                setLimit(10);
              }}
            />
            {tr("Show previous versions")}
          </label>
        ))}
      {!visible.length ? (
        <p className="mt-5 text-sm text-slate-500">{tr("No published reports yet.")}</p>
      ) : (
        <div className="mt-4 divide-y">
          {visible.slice(0, limit).map((report) => (
            <button
              key={report.id}
              onClick={() => open({ view: "performance", cohort: classId, report: report.id })}
              className="flex w-full items-center gap-4 py-4 text-left hover:text-sky-700"
            >
              <FileCheck2 className="h-5 w-5 text-sky-700" />
              <span className="flex-1">
                <span className="block text-sm font-semibold">
                  {report.snapshot.month} {tr("performance report")}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {report.class_name ??
                    report.snapshot.class_name ??
                    report.snapshot.subjects[0]?.class_name}{" "}
                  ·{" "}
                  {report.snapshot.withdrawn
                    ? tr("Report withdrawn")
                    : count("subjects", report.snapshot.subjects.length)}{" "}
                  ·{" "}
                  {tr("Version {version} · Published {date}", {
                    version: report.revision,
                    date: new Date(report.published_at).toLocaleDateString(intlLocale),
                  })}
                </span>
              </span>
              <span aria-hidden>→</span>
            </button>
          ))}
        </div>
      )}
      {visible.length > limit &&
        (glass ? (
          <GlassButton
            type="button"
            variant="glass"
            size="md"
            className="mt-4 min-h-11"
            onClick={() => setLimit((value) => value + 10)}
          >
            {tr("Load more reports")}
          </GlassButton>
        ) : (
          <Button variant="outline" onClick={() => setLimit((value) => value + 10)}>
            {tr("Load more reports")}
          </Button>
        ))}
    </section>
  );
}

export function ReportContent({ report }: { report: MonthlyReportVersion }) {
  const { tr, intlLocale, count } = usePortalI18n();

  return (
    <>
      <h1 className="font-serif text-3xl">
        {report.snapshot.month} {tr("performance report")}
      </h1>
      <p className="mt-3 text-sm text-slate-500">
        {report.snapshot.withdrawn
          ? tr("Report withdrawn")
          : count("subjects", report.snapshot.subjects.length)}{" "}
        · {tr("Version {version}", { version: report.revision })} ·{" "}
        {new Date(report.published_at).toLocaleString(intlLocale)}
      </p>
      {report.snapshot.withdrawn && (
        <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
          {tr("No report was issued for this month. Earlier versions are still in your history.")}
        </p>
      )}
      <div className="mt-6 space-y-6">
        {[...new Set(report.snapshot.subjects.map((subject) => subject.class_id))].map(
          (classId) => (
            <section key={classId}>
              <h2 className="mb-3 font-serif text-xl">
                {
                  report.snapshot.subjects.find((subject) => subject.class_id === classId)
                    ?.class_name
                }
              </h2>
              <div className="space-y-4">
                {report.snapshot.subjects
                  .filter((subject) => subject.class_id === classId)
                  .map((subject) => (
                    <article
                      key={subject.subject_id}
                      className="rounded-2xl border bg-white/60 p-5"
                    >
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
            </section>
          ),
        )}
      </div>
    </>
  );
}

type Detail = { title: string; meta: string; body: string } | { report: MonthlyReportVersion };
export function PortalRecordDetail() {
  const { location } = usePortalLocation();
  return (
    <RecordDetail key={JSON.stringify([location.report, location.lesson, location.announcement])} />
  );
}

function RecordDetail() {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();

  const { location, open } = usePortalLocation();
  const { dataVersion } = useNotifications();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const { report, lesson, announcement } = location;
  const goBack = () =>
    open({
      view: location.view ?? "notifications",
      cohort:
        location.cohort ?? (data && "report" in data ? data.report.snapshot.class_id : undefined),
    });
  usePortalDetail(
    data
      ? "report" in data
        ? `${data.report.snapshot.month} ${tr("performance report")}`
        : data.title
      : undefined,
    goBack,
  );
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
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
        poor: tr("Needs work"),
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
  }, [report, lesson, announcement, dataVersion, retry, tr, intlLocale]);
  return (
    <section className="portal-card rounded-[22px] p-5 sm:p-7">
      {glass ? (
        <GlassButton
          type="button"
          variant="glass"
          size="md"
          icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          onClick={goBack}
          className="mb-5 min-h-11"
        >
          {tr("Back")}
        </GlassButton>
      ) : (
        <Button variant="ghost" onClick={goBack} className="mb-5">
          <ArrowLeft className="mr-2 h-4 w-4" />
          {tr("Back")}
        </Button>
      )}
      {error && data && (
        <BackgroundRefreshNotice error={error} onRetry={() => setRetry((value) => value + 1)} />
      )}
      {loading && !data ? (
        glass ? (
          <div role="status" className="flex items-center gap-3 py-8 text-sm text-slate-500">
            <GlassSpinner size="sm" aria-hidden="true" />
            <span>{tr("Loading…")}</span>
          </div>
        ) : (
          <p className="py-8 text-slate-500">{tr("Loading…")}</p>
        )
      ) : error && !data ? (
        <div>
          <div className="text-red-700">
            <PortalErrorMessage error={error} fallback="Could not load this item. Try again." />
          </div>
          {glass ? (
            <GlassButton
              type="button"
              variant="filled"
              size="md"
              className="mt-3 min-h-11"
              onClick={() => setRetry((value) => value + 1)}
            >
              {tr("Try again")}
            </GlassButton>
          ) : (
            <Button className="mt-3" onClick={() => setRetry((value) => value + 1)}>
              {tr("Try again")}
            </Button>
          )}
        </div>
      ) : !data ? (
        <p className="py-8 text-slate-500">
          {tr("This item isn’t available. It may have been removed, or you may not have access.")}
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
