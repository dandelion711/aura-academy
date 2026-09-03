import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Users, Video, Globe2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { useI18n } from "@/i18n/I18nProvider";
import heroImg from "@/assets/hero-student.jpg";
import methodImg from "@/assets/method-desk.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Aura University — Learn languages, the right way" },
      {
        name: "description",
        content:
          "Live online language courses taught by a team of expert teachers. 2–4 month intensives with cameras-on classes and classmates from around the world.",
      },
      { property: "og:title", content: "Aura University" },
      {
        property: "og:description",
        content: "Live online language courses taught by a team of expert teachers.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  const { t } = useI18n();
  const h = t.home;
  const whyIcons = [Users, Video, Globe2];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      {/* Hero */}
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-6 py-20 md:grid-cols-2 md:gap-16 md:py-28">
          <div className="flex flex-col justify-center">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              {h.heroEyebrow}
            </p>
            <h1 className="mt-5 font-serif text-5xl leading-[1.05] text-foreground md:text-6xl lg:text-7xl">
              {h.heroTitle1}
              <br />
              <span className="italic text-accent">{h.heroTitle2}</span>
              {h.heroTitle3}
            </h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground">
              {h.heroBody}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="rounded-full px-7">
                <Link to="/about" hash="apply">
                  {h.heroApply} <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="rounded-full px-7">
                <Link to="/courses">{h.heroBrowse}</Link>
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="aspect-[4/5] overflow-hidden rounded-sm border border-border bg-secondary">
              <img
                src={heroImg}
                alt={h.heroAlt}
                width={1600}
                height={1200}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="absolute -bottom-4 -left-4 hidden border border-border bg-background px-5 py-3 md:block">
              <p className="font-serif text-sm italic text-muted-foreground">{h.heroQuote}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Method */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-12 md:grid-cols-2 md:gap-16 md:items-center">
            <div className="relative order-2 md:order-1">
              <div className="aspect-[4/5] overflow-hidden rounded-sm border border-border bg-secondary">
                <img
                  src={methodImg}
                  alt={h.programsImageAlt}
                  width={1024}
                  height={1280}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
            <div className="order-1 md:order-2">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                {h.programsEyebrow}
              </p>
              <h2 className="mt-3 font-serif text-3xl md:text-4xl">{h.programsTitle}</h2>
              <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground">
                {h.programsBody}
              </p>
              <ul className="mt-8 space-y-5">
                {h.programsPillars.map((p) => (
                  <li key={p.label} className="border-t border-border pt-4">
                    <p className="font-serif text-lg text-foreground">{p.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{p.desc}</p>
                  </li>
                ))}
              </ul>
              <Link
                to="/courses"
                className="mt-8 inline-flex text-sm font-medium text-accent hover:underline"
              >
                {h.programsAll}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Languages */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-12 md:grid-cols-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                {h.langsEyebrow}
              </p>
              <h2 className="mt-3 font-serif text-3xl md:text-4xl">{h.langsTitle}</h2>
              <p className="mt-4 text-sm text-muted-foreground">{h.langsBody}</p>
            </div>
            <div className="md:col-span-2">
              <div className="grid grid-cols-2 gap-px border border-border bg-border sm:grid-cols-3">
                {h.languages.map((l) =>
                  l.available ? (
                    <Link
                      key={l.name}
                      to="/courses"
                      className="group flex flex-col gap-2 bg-background p-6 transition-colors hover:bg-secondary/60"
                    >
                      <span className="font-serif text-3xl text-foreground">{l.code}</span>
                      <span className="text-sm text-foreground">{l.name}</span>
                      <span className="text-xs font-medium uppercase tracking-wider text-accent">
                        {h.available}
                      </span>
                    </Link>
                  ) : (
                    <div
                      key={l.name}
                      aria-disabled="true"
                      className="flex cursor-not-allowed flex-col gap-2 bg-background p-6 transition-colors hover:bg-muted/60"
                    >
                      <span className="font-serif text-3xl text-foreground">{l.code}</span>
                      <span className="text-sm text-foreground">{l.name}</span>
                      <span className="text-xs uppercase tracking-wider text-muted-foreground">
                        {h.comingSoon}
                      </span>
                    </div>
                  ),
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why */}
      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {h.whyEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">{h.whyTitle}</h2>
          <div className="mt-14 grid gap-12 md:grid-cols-3">
            {h.why.map((f, i) => {
              const Icon = whyIcons[i];
              return (
                <div key={f.title}>
                  <Icon className="h-5 w-5 text-accent" strokeWidth={1.5} />
                  <h3 className="mt-5 font-serif text-xl">{f.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works summary */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="grid gap-12 md:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                {h.hiwEyebrow}
              </p>
              <h2 className="mt-3 font-serif text-3xl md:text-4xl">{h.hiwTitle}</h2>
              <Link
                to="/how-it-works"
                className="mt-6 inline-flex text-sm text-accent hover:underline"
              >
                {h.hiwLink}
              </Link>
            </div>
            <ol className="space-y-6">
              {h.hiwSteps.map(([title, desc], i) => (
                <li key={title} className="border-t border-border pt-5">
                  <p className="font-serif text-sm text-muted-foreground">
                    {h.stepLabel} 0{i + 1}
                  </p>
                  <h3 className="mt-1 font-serif text-xl">{title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-3xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {h.faqEyebrow}
          </p>
          <h2 className="mt-3 font-serif text-3xl md:text-4xl">{h.faqTitle}</h2>
          <Accordion type="single" collapsible className="mt-10">
            {h.faqs.map((f, i) => (
              <AccordionItem key={i} value={`item-${i}`}>
                <AccordionTrigger className="text-left font-serif text-base">
                  {f.q}
                </AccordionTrigger>
                <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* CTA */}
      <section>
        <div className="mx-auto max-w-4xl px-6 py-24 text-center">
          <h2 className="font-serif text-4xl md:text-5xl">
            {h.ctaTitle1}
            <span className="italic text-accent">{h.ctaTitle2}</span>
            {h.ctaTitle3}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-muted-foreground">{h.ctaBody}</p>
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
