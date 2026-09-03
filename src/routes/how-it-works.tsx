import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { useI18n } from "@/i18n/I18nProvider";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How It Works — Aura University" },
      {
        name: "description",
        content:
          "Our multi-teacher method, cameras-on live classes, international cohorts and the philosophy behind a school built without corporate nonsense.",
      },
      { property: "og:title", content: "How It Works — Aura University" },
      {
        property: "og:description",
        content: "The multi-teacher method behind our 2–4 month live language intensives.",
      },
    ],
  }),
  component: HowItWorksPage,
});

function HowItWorksPage() {
  const { t } = useI18n();
  const h = t.hiw;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="border-b border-border">
        <div className="mx-auto max-w-4xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {h.eyebrow}
          </p>
          <h1 className="mt-4 font-serif text-5xl leading-[1.05] md:text-6xl">
            {h.title1}
            <br />
            <span className="italic text-accent">{h.title2}</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground">
            {h.intro}
          </p>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-4xl px-6">
          {h.sections.map((s) => (
            <article
              key={s.label}
              className="grid gap-8 border-b border-border py-16 md:grid-cols-[180px_1fr] md:gap-12"
            >
              <p className="font-sans text-xs uppercase tracking-[0.2em] text-muted-foreground">
                {s.label}
              </p>
              <div>
                <h2 className="font-serif text-3xl md:text-4xl">{s.title}</h2>
                <p className="mt-5 text-base leading-relaxed text-muted-foreground">{s.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-5xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {h.compareEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">{h.compareTitle}</h2>

          <div className="mt-12 grid gap-px border border-border bg-border md:grid-cols-4">
            {h.compare.map(([title, body], i) => (
              <div
                key={title}
                className={i === 3 ? "bg-foreground p-8 text-background" : "bg-background p-8"}
              >
                <h3 className={i === 3 ? "font-serif text-lg italic" : "font-serif text-lg"}>
                  {title}
                </h3>
                <p
                  className={
                    "mt-3 text-sm leading-relaxed " +
                    (i === 3 ? "text-background/80" : "text-muted-foreground")
                  }
                >
                  {body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-3xl px-6 py-24 text-center">
          <h2 className="font-serif text-4xl md:text-5xl">{h.ctaTitle}</h2>
          <Button asChild size="lg" className="mt-8 rounded-full px-7">
            <Link to="/about" hash="apply">
              {h.ctaButton}
            </Link>
          </Button>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
