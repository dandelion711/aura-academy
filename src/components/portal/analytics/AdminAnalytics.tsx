import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  RefreshCw,
  Search,
  Wallet,
  GraduationCap,
  ArrowRight,
  CircleAlert,
  Check,
} from "lucide-react";
import { GlassButton, GlassSurface } from "@/components/ui/portal-glass";
import { GlassClassSelect } from "@/components/ui/portal-glass-select";
import { PortalActionMenu } from "@/components/ui/portal-action-menu";
import { usePortalMaterialEnabled } from "@/hooks/use-portal-appearance";
import { usePortalI18n } from "@/i18n/PortalI18n";
import { currencyDigits } from "@/lib/course-platform/currencies";
import { loadAnalytics } from "@/lib/analytics/api";
import { latestRates } from "@/lib/analytics/rates";
import {
  converted,
  csvCell,
  monthRange,
  validRange,
  type AnalyticsQuery,
  type AnalyticsReport,
  type Rate,
  type Totals,
} from "@/lib/analytics/report";
import { AnalyticsInput, AnalyticsSegments, AnalyticsSwitch } from "./AnalyticsControls";
import "./analytics.css";
const CashflowChart = lazy(() => import("./CashflowChart"));
const tabs = [
  { value: "overview", label: "Overview" },
  { value: "lessons", label: "Lesson activity" },
  { value: "students", label: "Student billing" },
  { value: "teachers", label: "Teacher payments" },
  { value: "insights", label: "Insights" },
];
const modes = [
  { value: "month", label: "Monthly" },
  { value: "custom", label: "Custom dates" },
];
const reportKey = (q: AnalyticsQuery) => JSON.stringify(q);
function downloadCsv(name: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`analytics-panel ${className}`}>{children}</section>;
}
function MetricGlassMaterial() {
  const enabled = usePortalMaterialEnabled();
  return enabled ? <GlassSurface aria-hidden="true" className="overview-widget-material" /> : null;
}

export default function AdminAnalytics({
  demoMode,
  onNavigate,
}: {
  demoMode: boolean;
  onNavigate: (view: string) => void;
}) {
  const { intlLocale } = usePortalI18n();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [range, setRange] = useState(() => monthRange(month));
  const [draft, setDraft] = useState(range),
    [mode, setMode] = useState("month"),
    [tab, setTab] = useState("overview");
  const [courseId, setCourseId] = useState(""),
    [search, setSearch] = useState(""),
    [searchQuery, setSearchQuery] = useState(""),
    [page, setPage] = useState(1);
  const [timezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [refresh, setRefresh] = useState(0),
    [report, setReport] = useState<AnalyticsReport | null>(null);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [dateError, setDateError] = useState("");
  const [billingProjection, setBillingProjection] = useState(false);
  const [combined, setCombined] = useState(false),
    [target, setTarget] = useState("USD"),
    [chartCurrency, setChartCurrency] = useState("");
  const [rateState, setRateState] = useState<{
    key: string;
    rows: Rate[];
    error: string;
    loading: boolean;
  }>({ key: "", rows: [], error: "", loading: false });
  const [rateRefresh, setRateRefresh] = useState(0),
    [exporting, setExporting] = useState(false),
    [exportError, setExportError] = useState("");
  const exportController = useRef<AbortController | null>(null);
  const cache = useRef(new Map<string, { at: number; value: AnalyticsReport }>());
  useEffect(() => () => exportController.current?.abort(), []);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);
  const query = useMemo<AnalyticsQuery>(
    () => ({
      ...range,
      timezone,
      courseId,
      tab: tab === "teachers" ? "teachers" : tab === "lessons" ? "lessons" : "students",
      page: tab === "students" || tab === "teachers" || tab === "lessons" ? page : 1,
      search:
        tab === "students" || tab === "teachers" || tab === "lessons"
          ? searchQuery.trim().slice(0, 120)
          : "",
    }),
    [range, timezone, courseId, tab, page, searchQuery],
  );
  const key = reportKey(query);
  useEffect(() => {
    const controller = new AbortController();
    const cached = cache.current.get(key);
    if (cached && Date.now() - cached.at < 30000) {
      setReport(cached.value);
      setBusy(false);
      setError("");
      return () => controller.abort();
    }
    setBusy(true);
    setError("");
    const request = demoMode
      ? import("@/lib/analytics/demo").then((m) => m.demoAnalytics(query))
      : loadAnalytics(query, controller.signal);
    request
      .then((value) => {
        if (controller.signal.aborted) return;
        if (cache.current.size > 20) cache.current.clear();
        cache.current.set(key, { at: Date.now(), value });
        setReport(value);
      })
      .catch((failure) => {
        if (!controller.signal.aborted)
          setError(
            failure instanceof Error ? failure.message : "Could not load analytics. Try again.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [key, query, demoMode, refresh]);
  const data = report && reportKey(report.query) === key ? report : null;
  const currencies = data?.currencies ?? [];
  const currencyKey = currencies.join(","),
    fxKey = `${target}/${currencyKey}`;
  useEffect(() => {
    const controller = new AbortController();
    if (!combined || !currencyKey) return () => controller.abort();
    setRateState({ key: fxKey, rows: [], error: "", loading: true });
    latestRates(target, currencyKey.split(","), controller.signal, rateRefresh > 0)
      .then((rows) => {
        if (!controller.signal.aborted)
          setRateState({ key: fxKey, rows, error: "", loading: false });
      })
      .catch((failure) => {
        if (!controller.signal.aborted)
          setRateState({
            key: fxKey,
            rows: [],
            error: failure instanceof Error ? failure.message : "Exchange rates are unavailable.",
            loading: false,
          });
      });
    return () => controller.abort();
  }, [combined, currencyKey, target, fxKey, rateRefresh]);
  const rates = rateState.key === fxKey ? rateState.rows : [];
  const fxReady =
    !currencies.some((c) => c !== target) ||
    (rateState.key === fxKey && !rateState.loading && !rateState.error && rates.length > 0);
  const useConversion = combined && fxReady;
  const activeCurrency =
    combined && fxReady
      ? target
      : currencies.includes(chartCurrency)
        ? chartCurrency
        : (currencies[0] ?? target);
  const money = (value: number, currency: string) =>
    new Intl.NumberFormat(intlLocale, {
      style: "currency",
      currency,
      currencyDisplay: "code",
      maximumFractionDigits: currencyDigits(currency),
    }).format(value);
  const amount = (totals: Totals | null | undefined) => {
    if (!totals) return "Unavailable";
    if (useConversion) {
      const value = converted(totals, target, rates);
      return value === null ? "Unavailable" : money(value, target);
    }
    const entries = Object.entries(totals);
    return entries.length
      ? entries
          .map(([currency, value]) => money(value / 10 ** currencyDigits(currency), currency))
          .join(" · ")
      : "—";
  };
  const rowAmount = (value: number, currency: string) => amount({ [currency]: value });
  const number = (value: number, digits = 0) =>
    new Intl.NumberFormat(intlLocale, { maximumFractionDigits: digits }).format(value);
  const date = (value: string) =>
    new Date(`${value}T12:00:00Z`).toLocaleDateString(intlLocale, {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const title =
    mode === "month"
      ? new Date(`${range.from}T12:00:00Z`).toLocaleDateString(intlLocale, {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })
      : `${date(range.from)} – ${date(range.to)}`;
  const setMonthRange = (value: string) => {
    setMonth(value);
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
      const next = monthRange(value);
      setRange(next);
      setDraft(next);
      setPage(1);
      setDateError("");
    }
  };
  const shiftMonth = (direction: number) => {
    const at = new Date(`${month || range.from.slice(0, 7)}-15T12:00:00Z`);
    at.setUTCMonth(at.getUTCMonth() + direction);
    setMonthRange(at.toISOString().slice(0, 7));
  };
  const applyRange = () => {
    if (
      !validRange(draft.from, draft.to) ||
      Date.parse(draft.to) - Date.parse(draft.from) > 365 * 86400000
    ) {
      setDateError("Choose a valid period of up to one year.");
      return;
    }
    setRange(draft);
    setPage(1);
    setDateError("");
  };
  const reload = () => {
    cache.current.clear();
    setRefresh((value) => value + 1);
    if (combined) setRateRefresh((value) => value + 1);
  };
  const rateDates = [...new Set(rates.map((rate) => rate.date))].sort();
  const rateDescription =
    useConversion && rates.length
      ? `${currencies.includes("RUP") || target === "RUP" ? "Frankfurter + Bank of Pridnestrovie reference rates (RUP via USD)" : "Frankfurter reference rates"} · ${rateDates.length === 1 ? date(rateDates[0]) : `${date(rateDates[0])} – ${date(rateDates.at(-1)!)}`}. Current-rate estimates, including historical periods.`
      : "Amounts are shown in their original currencies.";
  const exportReport = async (details: boolean) => {
    if (!data || exporting) return;
    setExporting(true);
    setExportError("");
    const controller = new AbortController();
    exportController.current = controller;
    try {
      const rows: (string | number)[][] = [
        ["Aura analytics", demoMode ? "Synthetic preview" : ""],
        ["From", range.from, "Through", range.to],
        ["Cohort", data.cohorts.find((c) => c.id === courseId)?.name ?? "All cohorts"],
        ["Payment recording timezone", timezone],
        ["Generated", data.generatedAt],
        ["Coverage", "Retained course ledger; cold storage and erased records excluded"],
        ["Conversion", useConversion ? target : "Original currencies"],
        ["Rates", rateDescription],
        ...rates.map((rate) => ["Rate", rate.date, rate.base, rate.quote, rate.rate]),
      ];
      if (!details) {
        rows.push(
          [],
          ["Metric", "Original currency", "Original amount", "Display currency", "Display amount"],
        );
        for (const [label, totals] of [
          ["Student payments (net)", data.summary.cash],
          ["Tuition billed (delivered lessons)", data.summary.billed],
          ["Billing projection (excluding cancelled lessons)", data.summary.billingProjection],
          ["Other tuition purchases", data.summary.nonLessonBilling],
          ["Teacher earnings", data.summary.cost],
          ["Teacher payments recorded", data.summary.paidInPeriod],
          ["Period teacher earnings unpaid now", data.summary.unpaid],
          ["Period tuition unfunded now", data.summary.unfunded],
          ["All-date overdue now", data.summary.overdue],
          ["Shared prepaid wallets now", data.summary.prepaid],
        ] as const)
          for (const [currency, value] of Object.entries(totals ?? {}))
            rows.push([
              label,
              currency,
              value / 10 ** currencyDigits(currency),
              useConversion ? target : currency,
              useConversion
                ? converted({ [currency]: value }, target, rates)!
                : value / 10 ** currencyDigits(currency),
            ]);
      } else if (query.tab === "lessons") {
        const all = [...data.lessonRows];
        for (let next = 1; next <= data.lessonPages; next++) {
          if (next === data.lessonPage) continue;
          const other = demoMode
            ? (await import("@/lib/analytics/demo")).demoAnalytics({ ...query, page: next })
            : await loadAnalytics({ ...query, page: next }, controller.signal);
          if (other.revision !== data.revision || other.lessonTotalRows !== data.lessonTotalRows)
            throw new Error("The records changed during export. Refresh and export again.");
          all.push(...other.lessonRows);
        }
        rows.push(
          [],
          [
            "Date",
            "Cohort",
            "Subject",
            "Original currency",
            "Lesson ID",
            "Starts at",
            "Lesson timezone",
            "Student charges",
            "Covered now",
            "Teacher earnings",
            "Display currency",
            "Converted charges",
            "Converted covered",
            "Converted earnings",
          ],
        );
        for (const r of all.sort(
          (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
        ))
          rows.push([
            r.date,
            r.cohort,
            r.subject,
            r.currency,
            r.id,
            r.startsAt,
            r.timezone,
            ...[r.billed, r.funded, r.earned].map((v) => v / 10 ** currencyDigits(r.currency)),
            useConversion ? target : r.currency,
            ...[r.billed, r.funded, r.earned].map((v) =>
              useConversion
                ? converted({ [r.currency]: v }, target, rates)!
                : v / 10 ** currencyDigits(r.currency),
            ),
          ]);
      } else {
        const all = [...data.rows];
        // Export every filtered page from one course revision; never silently truncate.
        for (let next = 1; next <= data.pages; next++) {
          if (next === data.page) continue;
          const other = demoMode
            ? (await import("@/lib/analytics/demo")).demoAnalytics({ ...query, page: next })
            : await loadAnalytics({ ...query, page: next }, controller.signal);
          if (other.revision !== data.revision || other.totalRows !== data.totalRows)
            throw new Error("The records changed during export. Refresh and export again.");
          all.push(...other.rows);
        }
        all.sort((a, b) => a.name.localeCompare(b.name) || a.currency.localeCompare(b.currency));
        rows.push(
          [],
          [
            "Name",
            "Cohorts",
            "Original currency",
            "Billed",
            "Received (net)",
            "Funded now",
            "Earned",
            "Paid toward earnings",
            "Unpaid now",
            "Payments recorded",
            "Display currency",
            "Converted billed",
            "Converted received",
            "Converted earned",
            "Converted unpaid",
            "Converted payments",
          ],
        );
        for (const row of all) {
          const major = (v: number) => v / 10 ** currencyDigits(row.currency);
          const convert = (v: number) =>
            useConversion ? converted({ [row.currency]: v }, target, rates)! : major(v);
          rows.push([
            row.name,
            row.courses.join("; "),
            row.currency,
            ...[
              row.billed,
              row.received,
              row.funded,
              row.earned,
              row.paid,
              row.unpaid,
              row.payouts,
            ].map(major),
            useConversion ? target : row.currency,
            ...[row.billed, row.received, row.earned, row.unpaid, row.payouts].map(convert),
          ]);
        }
      }
      if (!controller.signal.aborted)
        downloadCsv(`aura-${details ? query.tab : "summary"}-${range.from}-${range.to}.csv`, rows);
    } catch (failure) {
      if (!controller.signal.aborted)
        setExportError(
          failure instanceof Error ? failure.message : "Could not export this report.",
        );
    } finally {
      if (!controller.signal.aborted) setExporting(false);
    }
  };
  const s = data?.summary;
  return (
    <div className="analytics-workspace" data-analytics>
      <header className="analytics-header">
        <div>
          <div className="analytics-eyebrow">
            <span className="analytics-symbol">
              <Wallet size={15} />
            </span>{" "}
            ADMINISTRATION <span className="analytics-eyebrow-line" /> ANALYTICS
          </div>
          <h1>{title}</h1>
          <p>Student billing, teacher payments, and the story behind the numbers.</p>
        </div>
        <div className="analytics-header-actions">
          <GlassButton
            aria-label="Refresh analytics"
            onClick={reload}
            disabled={busy}
            icon={<RefreshCw size={17} />}
          />
          <PortalActionMenu
            aria-label="Export analytics"
            icon={exporting ? <RefreshCw size={18} /> : <Download size={18} />}
            items={[
              {
                label: "Export summary",
                disabled: !data || exporting || (combined && !fxReady),
                onSelect: () => void exportReport(false),
              },
              {
                label:
                  query.tab === "teachers"
                    ? "Export teacher report"
                    : query.tab === "lessons"
                      ? "Export lesson report"
                      : "Export student report",
                disabled: !data || exporting || (combined && !fxReady),
                onSelect: () => void exportReport(true),
              },
            ]}
          />
        </div>
      </header>
      {demoMode && (
        <div className="analytics-notice">
          <Info size={16} /> Preview · these are synthetic records.
        </div>
      )}
      <div className="analytics-filter-bar">
        <div className="analytics-period">
          <AnalyticsSegments
            value={mode}
            onChange={(value) => {
              setMode(value);
              if (value === "month") setMonthRange(month || range.from.slice(0, 7));
            }}
            items={modes}
            label="Reporting period"
          />
          {mode === "month" ? (
            <div className="analytics-month">
              <GlassButton
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                icon={<ChevronLeft size={16} />}
              />
              <AnalyticsInput
                aria-label="Month"
                type="month"
                value={month}
                onValueChange={setMonthRange}
              />
              <GlassButton
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                icon={<ChevronRight size={16} />}
              />
            </div>
          ) : (
            <div className="analytics-custom">
              <label>
                From
                <AnalyticsInput
                  aria-label="From date"
                  type="date"
                  value={draft.from}
                  onValueChange={(from) => setDraft((value) => ({ ...value, from }))}
                />
              </label>
              <label>
                Through
                <AnalyticsInput
                  aria-label="Through date"
                  type="date"
                  value={draft.to}
                  onValueChange={(to) => setDraft((value) => ({ ...value, to }))}
                />
              </label>
              <GlassButton onClick={applyRange}>Apply dates</GlassButton>
            </div>
          )}
        </div>
        <div className="analytics-cohort-filter">
          <GlassClassSelect
            label="Filter by cohort"
            value={courseId || "all"}
            onValueChange={(value) => {
              setCourseId(value === "all" ? "" : value);
              setPage(1);
            }}
            options={[
              { value: "all", label: "All cohorts" },
              ...(report?.cohorts ?? []).map((c) => ({
                value: c.id,
                label: `${c.name}${c.status === "active" ? "" : ` · ${c.status}`}`,
              })),
            ]}
          />
        </div>
      </div>
      {dateError && (
        <p role="alert" className="analytics-error">
          {dateError}
        </p>
      )}
      <div className="analytics-view-bar">
        <div className="analytics-tabs">
          <AnalyticsSegments
            value={tab}
            onChange={(value) => {
              setTab(value);
              setPage(1);
              setSearch("");
              setSearchQuery("");
            }}
            items={tabs}
            label="Analytics section"
          />
        </div>
        <div className="analytics-mobile-tabs">
          <GlassClassSelect
            label="Analytics section"
            value={tab}
            onValueChange={(value) => {
              setTab(value);
              setPage(1);
              setSearch("");
              setSearchQuery("");
            }}
            options={tabs}
          />
        </div>
        <div className="analytics-conversion">
          <span id="analytics-conversion-label">One currency</span>
          <AnalyticsSwitch
            checked={combined}
            onChange={setCombined}
            label="Convert all amounts to one currency"
          />
          {combined && (
            <GlassClassSelect
              label="Display currency"
              value={target}
              onValueChange={setTarget}
              options={[
                ...new Set(["USD", "EUR", "AED", "CNY", "RUB", "GBP", "JPY", ...currencies]),
              ]
                .sort()
                .map((value) => ({ value, label: value }))}
            />
          )}
        </div>
      </div>
      {combined && (
        <div
          className={`analytics-rate-note ${rateState.error && rateState.key === fxKey ? "analytics-rate-error" : ""}`}
          role="status"
        >
          <Info size={15} />
          <span>
            {!fxReady
              ? rateState.key === fxKey && rateState.error
                ? `${rateState.error} Original amounts are shown.`
                : "Getting current exchange rates… Original amounts are shown."
              : rateDescription}
          </span>
          {rateState.error && rateState.key === fxKey && (
            <button type="button" onClick={() => setRateRefresh((value) => value + 1)}>
              Retry rates
            </button>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className="analytics-notice analytics-error">
          <CircleAlert size={18} />
          <span>{error}</span>
          <GlassButton onClick={reload}>Try again</GlassButton>
        </div>
      )}
      {exportError && (
        <p className="analytics-error" role="alert">
          {exportError}
        </p>
      )}
      {!data ? (
        !error && (
          <div className="analytics-loading" role="status">
            <span />
            Loading your monthly report…
          </div>
        )
      ) : (
        <div aria-busy={busy}>
          <div className="analytics-freshness">
            <span>
              {busy
                ? "Updating…"
                : `Updated ${new Date(data.generatedAt).toLocaleTimeString(intlLocale, { hour: "2-digit", minute: "2-digit" })}`}
            </span>
            <span>
              {date(range.from)} – {date(range.to)} · {data.counts.students} students ·{" "}
              {data.counts.teachers} teachers
            </span>
          </div>
          {(tab === "overview" || tab === "students" || tab === "teachers") && (
            <div className="analytics-metrics">
              {[
                {
                  label: "Student payments",
                  value: s!.cash,
                  note: "Received in period, after refunds and reversals",
                  icon: <ArrowDownLeft size={18} />,
                  tone: "blue",
                },
                {
                  label: billingProjection ? "Billing projection" : "Tuition billed",
                  value: billingProjection ? s!.billingProjection : s!.billed,
                  note: billingProjection
                    ? "Planned, awaiting confirmation and delivered lessons; cancelled excluded"
                    : "Confirmed delivered lessons in this period",
                  toggleBilling: true,
                  icon: <Wallet size={18} />,
                  tone: "blue",
                },
                {
                  label: "Teacher earnings",
                  value: s!.cost,
                  note: "Confirmed delivered lessons by lesson date",
                  icon: <GraduationCap size={18} />,
                  tone: "green",
                },
                {
                  label: "Teacher payments",
                  value: s!.paidInPeriod,
                  note: "Recorded in period, including advances and recoveries",
                  icon: <ArrowUpRight size={18} />,
                  tone: "green",
                },
              ].map((item, index) => (
                <button
                  key={index}
                  type="button"
                  className={`analytics-panel analytics-metric analytics-metric-${item.tone}`}
                  aria-pressed={item.toggleBilling ? billingProjection : undefined}
                  onClick={
                    item.toggleBilling ? () => setBillingProjection((value) => !value) : undefined
                  }
                >
                  <MetricGlassMaterial />
                  <span className="analytics-metric-label">
                    {item.label}
                    <span aria-hidden="true">{item.icon}</span>
                  </span>
                  <strong>{amount(item.value)}</strong>
                  <span className="analytics-metric-note">{item.note}</span>
                </button>
              ))}
            </div>
          )}
          {tab === "overview" && (
            <>
              <div className="analytics-main-grid">
                <Panel className="analytics-flow">
                  <div className="analytics-panel-heading">
                    <div>
                      <h2>Daily lesson activity</h2>
                      <p>Student charges and teacher earnings for confirmed delivered lessons</p>
                    </div>
                    {!useConversion && (
                      <GlassClassSelect
                        label="Chart currency"
                        value={activeCurrency}
                        onValueChange={setChartCurrency}
                        options={(currencies.length ? currencies : [target]).map((value) => ({
                          value,
                          label: value,
                        }))}
                      />
                    )}
                  </div>
                  <div className="analytics-legend">
                    <span>
                      <i className="analytics-dot-blue" />
                      Student charges
                    </span>
                    <span>
                      <i className="analytics-dot-green" />
                      Teacher earnings
                    </span>
                    <small>
                      {activeCurrency}
                      {useConversion ? " · converted" : ""}
                    </small>
                  </div>
                  <Suspense
                    fallback={
                      <div className="analytics-chart" role="status">
                        Loading chart…
                      </div>
                    }
                  >
                    <CashflowChart
                      daily={data.daily}
                      currency={activeCurrency}
                      combine={useConversion}
                      rates={rates}
                      locale={intlLocale}
                    />
                  </Suspense>
                </Panel>
                <Panel className="analytics-settlement">
                  <div className="analytics-panel-heading">
                    <div>
                      <h2>Still to settle</h2>
                      <p>For this period’s charges and earnings</p>
                    </div>
                    <span className="analytics-round-icon">
                      <CalendarDays size={18} />
                    </span>
                  </div>
                  <div className="analytics-settlement-item">
                    <span>Student tuition unfunded now</span>
                    <strong>{amount(s!.unfunded)}</strong>
                    <button onClick={() => setTab("students")}>
                      Review student billing <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="analytics-settlement-item">
                    <span>Teacher earnings unpaid now</span>
                    <strong>{amount(s!.unpaid)}</strong>
                    <button onClick={() => setTab("teachers")}>
                      Review teacher payments <ArrowRight size={14} />
                    </button>
                  </div>
                  <p className="analytics-footnote">
                    Settlement reflects today’s allocations and payments, even when you select an
                    earlier month.
                  </p>
                </Panel>
              </div>
              <div className="analytics-secondary-grid">
                <Panel>
                  <div className="analytics-panel-heading">
                    <h2>A wider view</h2>
                    <button onClick={() => setTab("insights")}>
                      Explore insights <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="analytics-mini-grid">
                    <div>
                      <strong>{number(s!.delivered)}</strong>
                      <span>Lessons delivered</span>
                    </div>
                    <div>
                      <strong>{number(s!.minutes / 60, 1)}</strong>
                      <span>Teaching hours</span>
                    </div>
                    <div>
                      <strong>{number(s!.attending)}</strong>
                      <span>Students attending</span>
                    </div>
                  </div>
                </Panel>
                <Panel>
                  <div className="analytics-panel-heading">
                    <h2>Needs a closer look</h2>
                  </div>
                  <div className="analytics-attention">
                    <button onClick={() => onNavigate("attendance")}>
                      <span>
                        {s!.awaiting ? <CircleAlert size={16} /> : <Check size={16} />} Lessons
                        awaiting confirmation
                      </span>
                      <b>{s!.awaiting}</b>
                    </button>
                    <button onClick={() => setTab("teachers")}>
                      <span>
                        <Wallet size={16} /> Earnings awaiting approval
                      </span>
                      <b>{amount(s!.unapproved)}</b>
                    </button>
                  </div>
                </Panel>
              </div>
            </>
          )}
          {tab === "lessons" && (
            <Panel className="analytics-register">
              <div className="analytics-panel-heading">
                <div>
                  <h2>Delivered lesson activity</h2>
                  <p>
                    One row per lesson and original currency. Covered charges reflect current
                    prepaid allocation.
                  </p>
                </div>
                <AnalyticsInput
                  type="search"
                  aria-label="Search lessons"
                  placeholder="Search date, cohort, subject"
                  value={search}
                  onValueChange={setSearch}
                />
              </div>
              <div className="analytics-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Lesson / cohort</th>
                      <th>Currency</th>
                      <th>Student charges</th>
                      <th>Covered by payments</th>
                      <th>Teacher earnings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lessonRows.map((row) => (
                      <tr key={row.id}>
                        <td>
                          {date(row.date)}
                          <small>
                            {new Date(row.startsAt).toLocaleTimeString(intlLocale, {
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: row.timezone,
                            })}{" "}
                            · {row.timezone}
                          </small>
                        </td>
                        <th scope="row">
                          {row.subject}
                          <small>{row.cohort}</small>
                        </th>
                        <td>{row.currency}</td>
                        <td>{rowAmount(row.billed, row.currency)}</td>
                        <td>{rowAmount(row.funded, row.currency)}</td>
                        <td>{rowAmount(row.earned, row.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.lessonRows.length && (
                  <p className="analytics-empty">
                    No matching delivered-lesson financial activity.
                  </p>
                )}
              </div>
              <div className="analytics-pagination">
                <span>{data.lessonTotalRows} lesson/currency records</span>
                <div>
                  <GlassButton
                    aria-label="Previous lesson page"
                    disabled={busy || data.lessonPage === 1}
                    onClick={() => setPage(data.lessonPage - 1)}
                    icon={<ChevronLeft size={16} />}
                  />
                  <span>
                    {data.lessonPage} / {data.lessonPages}
                  </span>
                  <GlassButton
                    aria-label="Next lesson page"
                    disabled={busy || data.lessonPage === data.lessonPages}
                    onClick={() => setPage(data.lessonPage + 1)}
                    icon={<ChevronRight size={16} />}
                  />
                </div>
              </div>
            </Panel>
          )}
          {(tab === "students" || tab === "teachers") && (
            <Panel className="analytics-register">
              <div className="analytics-panel-heading">
                <div>
                  <h2>{tab === "students" ? "Student billing" : "Teacher payments"}</h2>
                  <p>
                    {tab === "students"
                      ? "Delivered-lesson charges and period receipts; funding reflects today’s shared-wallet allocation."
                      : "Delivered-lesson earnings by lesson date; payouts by recording date. Unpaid amounts reflect today."}
                  </p>
                </div>
                <AnalyticsInput
                  type="search"
                  aria-label="Search report"
                  placeholder="Search name, cohort, currency"
                  icon={<Search size={16} />}
                  value={search}
                  onValueChange={setSearch}
                />
              </div>
              <div className="analytics-table-scroll">
                <table>
                  <caption className="sr-only">
                    {tab === "students" ? "Student billing" : "Teacher payments"}, {title}. One row
                    per person and original currency.
                  </caption>
                  <thead>
                    <tr>
                      <th>{tab === "students" ? "Student / cohort" : "Teacher / cohort"}</th>
                      <th>Currency</th>
                      {(tab === "students"
                        ? ["Billed", "Payments received", "Funded now", "Unfunded now"]
                        : ["Earned", "Paid toward earnings", "Unpaid now", "Payments recorded"]
                      ).map((label) => (
                        <th key={label}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row) => (
                      <tr key={`${row.id}/${row.currency}`}>
                        <th scope="row">
                          <strong>{row.name}</strong>
                          <small>{row.courses.join(" · ")}</small>
                        </th>
                        <td>
                          {row.currency}
                          {useConversion && row.currency !== target && <small>→ {target}</small>}
                        </td>
                        {(tab === "students"
                          ? [row.billed, row.received, row.funded, row.unpaid]
                          : [row.earned, row.paid, row.unpaid, row.payouts]
                        ).map((value, i) => (
                          <td
                            key={i}
                            className={
                              i === (tab === "students" ? 3 : 2) && value > 0 ? "analytics-due" : ""
                            }
                          >
                            {value === 0
                              ? money(0, useConversion ? target : row.currency)
                              : rowAmount(value, row.currency)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.rows.length && (
                  <div className="analytics-empty">
                    <Search size={24} />
                    <h3>
                      {searchQuery ? "No matching records" : "No financial activity in this period"}
                    </h3>
                    <p>
                      {searchQuery
                        ? "Try another name, cohort, or currency."
                        : "Choose another month or a wider date range."}
                    </p>
                  </div>
                )}
              </div>
              <div className="analytics-pagination">
                <span>
                  {data.totalRows
                    ? `${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.totalRows)} of ${data.totalRows} records`
                    : "0 records"}
                </span>
                <div>
                  <GlassButton
                    aria-label="Previous report page"
                    disabled={busy || data.page === 1}
                    onClick={() => setPage(data.page - 1)}
                    icon={<ChevronLeft size={16} />}
                  />
                  <span>
                    {data.page} / {data.pages}
                  </span>
                  <GlassButton
                    aria-label="Next report page"
                    disabled={busy || data.page === data.pages}
                    onClick={() => setPage(data.page + 1)}
                    icon={<ChevronRight size={16} />}
                  />
                </div>
              </div>
              <p className="analytics-footnote">
                {useConversion
                  ? `Rows retain their original currency for traceability; amounts are displayed in ${target}.`
                  : "Each currency is reported separately."}{" "}
                <button onClick={() => onNavigate("cohorts")}>
                  Open cohort management <ArrowRight size={13} />
                </button>
              </p>
            </Panel>
          )}
          {tab === "insights" && (
            <>
              <div className="analytics-insight-grid">
                <Panel>
                  <div className="analytics-panel-heading">
                    <div>
                      <h2>Teaching & participation</h2>
                      <p>Eligible students in delivered lessons</p>
                    </div>
                    <GraduationCap size={20} />
                  </div>
                  <div className="analytics-insight-hero">
                    <strong>
                      {s!.marked - s!.excused > 0
                        ? `${number((s!.attended / (s!.marked - s!.excused)) * 100, 1)}%`
                        : "—"}
                    </strong>
                    <span>Attendance · present and late, excluding excused</span>
                  </div>
                  <div className="analytics-coverage">
                    <span>Register coverage</span>
                    <b>
                      {s!.opportunities
                        ? `${number((s!.marked / s!.opportunities) * 100, 1)}%`
                        : "—"}
                    </b>
                    <progress max={s!.opportunities || 1} value={s!.marked} />
                  </div>
                  <dl className="analytics-facts">
                    <div>
                      <dt>Recorded / eligible marks</dt>
                      <dd>
                        {s!.marked} / {s!.opportunities}
                      </dd>
                    </div>
                    <div>
                      <dt>Absent / excused</dt>
                      <dd>
                        {s!.absent} / {s!.excused}
                      </dd>
                    </div>
                    <div>
                      <dt>Cancelled lessons</dt>
                      <dd>{s!.cancelled}</dd>
                    </div>
                    <div>
                      <dt>Enrollment starts</dt>
                      <dd>{s!.enrollmentStarts}</dd>
                    </div>
                    <div>
                      <dt>Recorded administrative changes</dt>
                      <dd>{s!.changes}</dd>
                    </div>
                  </dl>
                  <p className="analytics-footnote">
                    Missing marks remain unknown. Enrollment starts count memberships, including
                    students joining more than one cohort.
                  </p>
                </Panel>
                <Panel>
                  <div className="analytics-panel-heading">
                    <div>
                      <h2>Teaching workload</h2>
                      <p>Delivered hours by teacher</p>
                    </div>
                  </div>
                  <div className="analytics-workload">
                    {data.workload.length ? (
                      data.workload.map((row) => (
                        <div key={row.id}>
                          <span>{row.name}</span>
                          <strong>{number(row.minutes / 60, 1)} h</strong>
                          <progress max={data.workload[0].minutes || 1} value={row.minutes} />
                        </div>
                      ))
                    ) : (
                      <p>No delivered lessons in this period.</p>
                    )}
                  </div>
                  <p className="analytics-footnote">
                    {s!.estimatedDurations} delivered lessons use scheduled duration because actual
                    minutes were not recorded. Co-teaching uses each teacher’s recorded minutes when
                    available. Shows up to 12 teachers.
                  </p>
                </Panel>
              </div>
              <Panel>
                <div className="analytics-panel-heading">
                  <div>
                    <h2>Financial context</h2>
                    <p>Period activity alongside today’s outstanding positions</p>
                  </div>
                </div>
                <div className="analytics-context-grid">
                  {[
                    {
                      label: "Gross student receipts",
                      value: s!.grossReceipts,
                      note: "Selected period",
                    },
                    { label: "Refunds & reversals", value: s!.returned, note: "Selected period" },
                    {
                      label: "Other tuition purchases",
                      value: s!.nonLessonBilling,
                      note: "Monthly, package and whole-course charges by purchase date; excluded from lesson totals",
                    },
                    {
                      label: "Overdue tuition now",
                      value: s!.overdue,
                      note: "All retained dates, selected cohorts",
                    },
                    {
                      label: "Prepaid student funds",
                      value: s!.prepaid,
                      note: "Shared wallets today; each student/currency counted once",
                    },
                  ].map((item) => (
                    <div key={item.label}>
                      <span>{item.label}</span>
                      <strong>{amount(item.value)}</strong>
                      <small>{item.note}</small>
                    </div>
                  ))}
                </div>
              </Panel>
            </>
          )}
          {s!.unmatchedPayouts > 0 && (
            <div className="analytics-notice analytics-error">
              <CircleAlert size={16} />
              {s!.unmatchedPayouts} recorded teacher payments could not be matched to retained
              earnings. Payment totals are incomplete.
            </div>
          )}
          {Object.values(s!.nonLessonBilling).some((v) => v !== 0) && (
            <p className="analytics-footnote">
              Monthly, package or whole-course student purchases are excluded from lesson charges.
              Their recorded purchase totals are available in Insights → Financial context.
            </p>
          )}
          <details className="analytics-definitions">
            <summary>
              <Info size={15} /> How to read this report
            </summary>
            <div>
              <p>
                Student charges and teacher earnings count confirmed delivered lessons only, using
                their cohort-local lesson dates. Monthly, package and whole-course student purchases
                are shown separately in Financial context; no per-lesson allocation is invented.
                Teacher payments use the date they were recorded in {timezone}. Payments include
                advances and subtract recoveries; receipts subtract refunds, reversals and
                chargebacks. Transfers and opening balances are excluded from cash movement.
              </p>
              <p>
                Unpaid, unfunded, overdue and prepaid amounts reflect the current ledger, not a
                reconstructed month-end balance. Prepaid funds belong to shared student wallets and
                may cover other cohorts. Teacher costs do not include overhead, taxes or provider
                fees.
              </p>
              <p>
                This report covers retained course-platform records, including finished and archived
                cohorts still in the ledger. Recoverably deprecated cold-storage records and erased
                records are excluded. No homework completion rate is inferred from automatically
                created homework statuses.
              </p>
              {combined && (
                <p>
                  {rateDescription} Exchange rates are refreshed on request and cached for 15
                  minutes. Rates older than seven days or missing currencies prevent a combined
                  total.
                </p>
              )}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
