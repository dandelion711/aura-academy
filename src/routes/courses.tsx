import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { useI18n } from "@/i18n/I18nProvider";

export const Route = createFileRoute("/courses")({
  head: () => ({
    meta: [
      { title: "Courses — Aura University" },
      {
        name: "description",
        content:
          "Our 2–4 month intensive language courses with multiple expert teachers per cohort. Starting with English.",
      },
      { property: "og:title", content: "Courses — Aura University" },
      {
        property: "og:description",
        content: "2–4 month intensive language courses with multiple expert teachers per cohort.",
      },
    ],
  }),
  component: CoursesPage,
});

function CoursesPage() {
  const { t } = useI18n();
  const c = t.courses;
  const e = c.english;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="border-b border-border">
        <div className="mx-auto max-w-4xl px-6 py-24 text-center">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {c.eyebrow}
          </p>
          <h1 className="mt-4 font-serif text-5xl md:text-6xl">
            {c.title1}
            <span className="italic text-accent">{c.title2}</span>
            {c.title3}
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-muted-foreground">{c.intro}</p>
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-12 border border-border bg-card p-8 md:grid-cols-3 md:p-12">
            <div className="md:col-span-1">
              <span className="font-serif text-7xl">EN</span>
              <p className="mt-4 text-xs font-medium uppercase tracking-[0.2em] text-accent">
                {e.statusBadge}
              </p>
              <h2 className="mt-3 font-serif text-3xl">{e.title}</h2>
              <p className="mt-3 text-sm text-muted-foreground">{e.body}</p>
            </div>

            <div className="md:col-span-2 md:border-l md:border-border md:pl-12">
              <dl className="grid grid-cols-2 gap-6 border-b border-border pb-6">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                    {e.length}
                  </dt>
                  <dd className="mt-1 font-serif text-lg">{e.lengthVal}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                    {e.format}
                  </dt>
                  <dd className="mt-1 font-serif text-lg">{e.formatVal}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                    {e.levels}
                  </dt>
                  <dd className="mt-1 font-serif text-lg">{e.levelsVal}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                    {e.cohort}
                  </dt>
                  <dd className="mt-1 font-serif text-lg">{e.cohortVal}</dd>
                </div>
              </dl>

              <ul className="mt-6 space-y-3 text-sm">
                {e.bullets.map((b) => (
                  <li key={b} className="flex gap-3 text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild className="rounded-full px-6">
                  <Link to="/about" hash="apply">
                    {e.apply} <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="rounded-full px-6">
                  <Link to="/how-it-works">{e.how}</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {c.upcomingEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">{c.upcomingTitle}</h2>

          <div className="mt-12 grid grid-cols-2 gap-px border border-border bg-border md:grid-cols-5">
            {c.upcoming.map((l) => (
              <div key={l.code} className="flex flex-col gap-3 bg-background p-8">
                <span className="font-serif text-5xl">{l.code}</span>
                <span className="text-sm">{l.name}</span>
                <span className="text-xs uppercase tracking-wider text-muted-foreground">
                  {c.comingSoon}
                </span>
                <button className="mt-2 self-start text-xs text-accent hover:underline">
                  {c.notify}
                </button>
              </div>
            ))}
          </div>

          <p className="mt-10 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {c.mixedNote}
          </p>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
