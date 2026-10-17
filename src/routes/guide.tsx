import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowLeft, BookOpen, ExternalLink, Printer, Search, X } from "lucide-react";
import { guideArticleIds } from "@/lib/course-platform/guide-ids";
import {
  guideArticles,
  handbookArticles,
  referenceArticles,
  searchGuide,
} from "@/lib/course-platform/guide";

export const Route = createFileRoute("/guide")({
  validateSearch: (search: Record<string, unknown>) => ({
    article:
      typeof search.article === "string" && guideArticleIds.has(search.article)
        ? search.article
        : "start",
  }),
  head: () => ({
    meta: [
      { title: "Cohort system guide — Aura Academy" },
      {
        name: "description",
        content:
          "Cohort setup, timetable changes, student billing and teacher payments: complete field reference and practical workflows.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: SystemGuide,
});

function SystemGuide() {
  const { article: articleId } = Route.useSearch();
  const article = guideArticles.find((a) => a.id === articleId) ?? guideArticles[0];
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const matches = useMemo(() => searchGuide(query, category), [query, category]);
  const groups = [...new Set(matches.map((a) => a.category))];
  const categories = ["All", "Handbook", ...new Set(referenceArticles.map((a) => a.category))];
  return (
    <div className="guide-page min-h-screen bg-slate-50 text-slate-900">
      <style>{`@media print { .guide-navigation, .guide-header-actions, .guide-footer { display:none !important; } .guide-page, .guide-article { background:white !important; } .guide-layout { display:block !important; max-width:none !important; padding:0 !important; } .guide-article { border:0 !important; padding:0 !important; box-shadow:none !important; } .guide-field { break-inside:avoid; } .guide-page p, .guide-page li { color:#111 !important; } }`}</style>
      <a
        href="#guide-content"
        className="sr-only focus:not-sr-only focus:block focus:bg-sky-100 focus:p-3"
      >
        Skip to article
      </a>
      <header className="border-b border-slate-200 bg-white px-5 py-5 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BookOpen className="text-sky-700" aria-hidden="true" size={26} />
            <div>
              <p className="text-sm font-semibold text-sky-700">Aura Academy</p>
              <h1 className="text-xl font-bold sm:text-2xl">Cohort system guide</h1>
            </div>
          </div>
          <div className="guide-header-actions flex flex-wrap gap-2">
            <Link
              to="/portal"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50"
            >
              <ArrowLeft size={16} />
              Learning Center
            </Link>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50"
            >
              <Printer size={16} />
              Print article
            </button>
          </div>
        </div>
      </header>
      <div className="guide-layout mx-auto grid max-w-7xl items-start gap-6 px-4 py-6 sm:px-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <aside className="guide-navigation rounded-2xl border border-slate-200 bg-white p-4 lg:sticky lg:top-4">
          <label htmlFor="guide-search" className="text-sm font-semibold">
            Search the guide
          </label>
          <div className="relative mt-2">
            <Search className="absolute left-3 top-3 text-slate-400" size={18} aria-hidden="true" />
            <input
              id="guide-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
              }}
              placeholder="Try refund, holiday, currency…"
              className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:outline-sky-600"
            />
          </div>
          <label htmlFor="guide-category" className="mb-1 mt-4 block text-sm font-semibold">
            Browse category
          </label>
          <select
            id="guide-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <div className="my-3 flex items-center justify-between gap-2 text-sm text-slate-500">
            <p role="status" aria-live="polite">
              {matches.length} {matches.length === 1 ? "article" : "articles"}
            </p>
            {(query || category !== "All") && (
              <button
                onClick={() => {
                  setQuery("");
                  setCategory("All");
                }}
                className="inline-flex items-center gap-1 font-semibold text-sky-700"
              >
                <X size={14} />
                Clear filters
              </button>
            )}
          </div>
          <nav
            aria-label="Guide articles"
            className="max-h-72 space-y-5 overflow-y-auto pr-1 lg:max-h-[calc(100vh-20rem)]"
          >
            {groups.map((group) => (
              <div key={group}>
                <h2 className="mb-1 px-2 text-sm font-bold text-slate-500">
                  {group === "Handbook" ? "Getting things done" : group}
                </h2>
                <ul className="space-y-1">
                  {matches
                    .filter((a) => a.category === group)
                    .map((a) => (
                      <li key={a.id}>
                        <Link
                          to="/guide"
                          search={{ article: a.id }}
                          aria-current={article.id === a.id ? "page" : undefined}
                          className={`block rounded-lg px-3 py-2 text-sm leading-5 ${article.id === a.id ? "bg-sky-100 font-semibold text-sky-950" : "text-slate-700 hover:bg-slate-100"}`}
                        >
                          {a.title}
                        </Link>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
            {!matches.length && (
              <p className="p-2 text-sm leading-6 text-slate-600">
                No matching articles. Try a shorter term such as “payment” or clear the category
                filter.
              </p>
            )}
          </nav>
          <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-500">
            {referenceArticles.length} actions · {handbookArticles.length} handbook articles
          </p>
        </aside>
        <main id="guide-content" tabIndex={-1} className="min-w-0 scroll-mt-5">
          <article
            key={article.id}
            className="guide-article rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <p className="font-semibold text-sky-700">
                {article.category === "Handbook"
                  ? "Handbook"
                  : `Action reference / ${article.category}`}
              </p>
              <Link
                to="/guide"
                search={{ article: article.id }}
                className="guide-header-actions inline-flex items-center gap-1 text-slate-500 hover:text-sky-700"
                title="Use this URL to bookmark or share this article"
              >
                <ExternalLink size={14} />
                Article link
              </Link>
            </div>
            <h2 className="text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
              {article.title}
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">{article.summary}</p>
            {article.fields && (
              <p className="mt-3 text-sm text-slate-500">
                Where to find it: Course workspace → Make a change → {article.category} →{" "}
                {article.title}.{" "}
                {article.id === "session.attendance"
                  ? "Admins and assigned teachers."
                  : "Admins only."}
              </p>
            )}
            {article.example && (
              <section className="mt-6 rounded-xl border-l-4 border-sky-600 bg-sky-50 p-4">
                <h3 className="font-bold text-sky-950">Common situation</h3>
                <p className="mt-2 text-base leading-7 text-slate-800">{article.example}</p>
              </section>
            )}
            {article.sections?.map((section) => (
              <section key={section.title} className="mt-8">
                <h3 className="text-xl font-bold">{section.title}</h3>
                {section.paragraphs?.map((p) => (
                  <p key={p} className="mt-3 text-base leading-7 text-slate-700">
                    {p}
                  </p>
                ))}
                {section.steps && (
                  <ol className="mt-4 list-decimal space-y-4 pl-6 marker:font-bold marker:text-sky-800">
                    {section.steps.map((step) => (
                      <li key={step} className="pl-2 text-base leading-7 text-slate-700">
                        {step}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            ))}
            {article.fields && (
              <section className="mt-8">
                <h3 className="text-xl font-bold">Fields and choices</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  All actions also include Reason. Historical correction confirmation appears only
                  when combined review detects a past date or started lesson.{" "}
                  <Link
                    to="/guide"
                    search={{ article: "review" }}
                    className="font-semibold text-sky-700 underline underline-offset-2"
                  >
                    Read the shared controls
                  </Link>
                  .
                </p>
                {!article.fields.length && (
                  <p className="mt-4 text-base text-slate-700">
                    There are no action-specific fields. Add a reason, stage the action and review
                    its effects.
                  </p>
                )}
                <dl className="mt-5 divide-y divide-slate-200">
                  {article.fields.map((f) => (
                    <div key={f.key} className="guide-field py-5 first:pt-0">
                      <dt className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-base font-bold">{f.label}</span>
                        <span className="text-sm text-slate-500">
                          {f.checkbox
                            ? "Checkbox"
                            : f.optional
                              ? "Optional / conditional"
                              : "Required"}
                          {f.defaultValue !== undefined
                            ? ` · Starting default: ${f.defaultValue}`
                            : ""}
                        </span>
                      </dt>
                      <dd className="mt-2 text-base leading-7 text-slate-700">
                        {f.description}
                        {f.choices && (
                          <p className="mt-2 text-sm text-slate-500">
                            Selectable values: {f.choices.join(" · ")}
                          </p>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {article.notes?.length && (
              <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5">
                <h3 className="font-bold text-amber-950">Before you apply</h3>
                <ul className="mt-3 list-disc space-y-3 pl-5 text-base leading-7 text-slate-800">
                  {article.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </section>
            )}
            <footer className="guide-footer mt-8 border-t border-slate-200 pt-5">
              <p className="text-sm text-slate-500">
                Reference reviewed September 15, 2026. Read the combined preview before applying any
                change.
              </p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-sky-700">
                {[
                  { id: "setup", title: "Cohort setup" },
                  { id: "review", title: "Drafts and review" },
                  { id: "balances", title: "Read balances" },
                  { id: "troubleshooting", title: "Troubleshooting" },
                ]
                  .filter((a) => a.id !== article.id)
                  .map((a) => (
                    <Link
                      key={a.id}
                      to="/guide"
                      search={{ article: a.id }}
                      className="underline underline-offset-4"
                    >
                      {a.title}
                    </Link>
                  ))}
              </div>
            </footer>
          </article>
        </main>
      </div>
    </div>
  );
}
