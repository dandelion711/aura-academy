import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How It Works — Global Online University" },
      { name: "description", content: "Our multi-teacher method, cameras-on live classes, international cohorts and the philosophy behind a school built without corporate nonsense." },
      { property: "og:title", content: "How It Works — Global Online University" },
      { property: "og:description", content: "The multi-teacher method behind our 2–4 month live language intensives." },
    ],
  }),
  component: HowItWorksPage,
});

const sections = [
  {
    label: "01 — Method",
    title: "The multi-teacher method",
    body:
      "Most language schools assign one teacher to a group and call it a day. We don't. Each cohort is shared between several teachers, each one specialising in a different side of the language: grammar, speaking, listening, reading. They teach the same vocabulary and grammar from different angles, so you get range, depth, and the energy of new voices throughout the week.",
  },
  {
    label: "02 — Structure",
    title: "Two to four months. No filler.",
    body:
      "Courses are short on purpose. Two to four months of intensive, live work is how real progress happens — long enough to internalise a language, short enough to stay sharp. Roughly half of the course is grammar, taught with your native language in mind where it helps. Everything else runs in the target language, with classmates from many countries.",
  },
  {
    label: "03 — Live & real",
    title: "Cameras on, always.",
    body:
      "Every class is live, and every camera is on. This isn't surveillance — it's how a classroom works. You see your classmates, your teacher sees you, and the room feels like a room. Step away for the bathroom, grab a coffee — that's life. But when you're in the lesson, you're really there.",
  },
  {
    label: "04 — Community",
    title: "Classmates from everywhere.",
    body:
      "A quiet bonus: you'll spend months working alongside students from countries you've never been to. Friendships form, accents get familiar, and a language stops feeling like a subject and starts feeling like a place you can visit through the people in it.",
  },
  {
    label: "05 — Philosophy",
    title: "No corporate nonsense.",
    body:
      "We use common sense to structure our work, so students and teachers are free from the things that drag most schools down: pointless busywork, vague curricula, admin theatre. Teachers teach. Students learn. The schedule respects both.",
  },
];

function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="border-b border-border">
        <div className="mx-auto max-w-4xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            How it works
          </p>
          <h1 className="mt-4 font-serif text-5xl leading-[1.05] md:text-6xl">
            A real classroom,<br />
            <span className="italic text-accent">rebuilt online.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Here's exactly how a course runs, why we do it this way, and how
            we're different from the apps, the tutor marketplaces, and the
            traditional schools you've probably already tried.
          </p>
        </div>
      </section>

      <section>
        <div className="mx-auto max-w-4xl px-6">
          {sections.map((s) => (
            <article
              key={s.label}
              className="grid gap-8 border-b border-border py-16 md:grid-cols-[180px_1fr] md:gap-12"
            >
              <p className="font-sans text-xs uppercase tracking-[0.2em] text-muted-foreground">
                {s.label}
              </p>
              <div>
                <h2 className="font-serif text-3xl md:text-4xl">{s.title}</h2>
                <p className="mt-5 text-base leading-relaxed text-muted-foreground">
                  {s.body}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Comparison */}
      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-5xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Compared to
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">
            What's actually different.
          </h2>

          <div className="mt-12 grid gap-px border border-border bg-border md:grid-cols-4">
            {[
              ["Apps (Duolingo, etc.)", "Great for streaks. Bad for actually speaking. No human across from you."],
              ["Tutor marketplaces", "One tutor at a time, no cohort, no real classmates. Quality varies wildly."],
              ["Traditional schools", "Buried in admin, fixed schedules, generic curriculums."],
              ["Global Online University", "Small live cohorts, multiple specialised teachers, international classmates, common-sense structure."],
            ].map(([title, body], i) => (
              <div
                key={title}
                className={
                  i === 3
                    ? "bg-foreground p-8 text-background"
                    : "bg-background p-8"
                }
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

      {/* CTA */}
      <section>
        <div className="mx-auto max-w-3xl px-6 py-24 text-center">
          <h2 className="font-serif text-4xl md:text-5xl">
            Sound like your kind of school?
          </h2>
          <Button asChild size="lg" className="mt-8 rounded-full px-7">
            <Link to="/about" hash="apply">Apply for English</Link>
          </Button>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
