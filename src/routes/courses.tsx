import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/courses")({
  head: () => ({
    meta: [
      { title: "Courses — Global Online University" },
      { name: "description", content: "Our 2–4 month intensive language courses with multiple expert teachers per cohort. Starting with English." },
      { property: "og:title", content: "Courses — Global Online University" },
      { property: "og:description", content: "2–4 month intensive language courses with multiple expert teachers per cohort." },
    ],
  }),
  component: CoursesPage,
});

const upcoming = [
  { code: "RU", name: "Russian" },
  { code: "中", name: "Chinese" },
  { code: "ES", name: "Spanish" },
  { code: "DE", name: "German" },
  { code: "RO", name: "Romanian" },
];

function CoursesPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="border-b border-border">
        <div className="mx-auto max-w-4xl px-6 py-24 text-center">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Courses
          </p>
          <h1 className="mt-4 font-serif text-5xl md:text-6xl">
            One course at a time, <span className="italic text-accent">done properly</span>.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-muted-foreground">
            Every course is a 2–4 month live intensive. You learn from multiple
            teachers, each focused on a different side of the language, alongside
            classmates from around the world.
          </p>
        </div>
      </section>

      {/* English course */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-12 border border-border bg-card p-8 md:grid-cols-3 md:p-12">
            <div className="md:col-span-1">
              <span className="font-serif text-7xl">EN</span>
              <p className="mt-4 text-xs font-medium uppercase tracking-[0.2em] text-accent">
                Available — Spring cohort
              </p>
              <h2 className="mt-3 font-serif text-3xl">English Intensive</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                Our flagship course. Built for students who want a real classroom
                experience without the overhead of one.
              </p>
            </div>

            <div className="md:col-span-2 md:border-l md:border-border md:pl-12">
              <dl className="grid grid-cols-2 gap-6 border-b border-border pb-6">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Length</dt>
                  <dd className="mt-1 font-serif text-lg">2–4 months</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Format</dt>
                  <dd className="mt-1 font-serif text-lg">Live, camera on</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Levels</dt>
                  <dd className="mt-1 font-serif text-lg">A1 — C1</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-muted-foreground">Cohort size</dt>
                  <dd className="mt-1 font-serif text-lg">Small, mixed nationalities</dd>
                </div>
              </dl>

              <ul className="mt-6 space-y-3 text-sm">
                {[
                  "Multiple specialised teachers (grammar, speaking, listening, reading)",
                  "Grammar tracks adapted to your native language where helpful",
                  "All other classes taught in English with international classmates",
                  "Live recordings and shared notes for every session",
                  "Completion certificate",
                ].map((b) => (
                  <li key={b} className="flex gap-3 text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild className="rounded-full px-6">
                  <Link to="/about" hash="apply">
                    Apply now <ArrowRight className="ml-1 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" className="rounded-full px-6">
                  <Link to="/how-it-works">How it works</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Coming soon */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            On the way
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">
            Five more languages opening as our teaching teams are ready.
          </h2>

          <div className="mt-12 grid grid-cols-2 gap-px border border-border bg-border md:grid-cols-5">
            {upcoming.map((l) => (
              <div key={l.code} className="flex flex-col gap-3 bg-background p-8">
                <span className="font-serif text-5xl">{l.code}</span>
                <span className="text-sm">{l.name}</span>
                <span className="text-xs uppercase tracking-wider text-muted-foreground">
                  Coming soon
                </span>
                <button className="mt-2 self-start text-xs text-accent hover:underline">
                  Notify me →
                </button>
              </div>
            ))}
          </div>

          <p className="mt-10 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            A note on mixed cohorts: when we run grammar in your native language,
            it's a small split-off track inside the same course. The rest of the
            week — speaking, listening, projects — is all in the target language,
            with everyone together.
          </p>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
