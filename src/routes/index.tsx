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
import heroImg from "@/assets/hero-student.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Global Online University — Learn languages, the right way" },
      {
        name: "description",
        content:
          "Live online language courses taught by a team of expert teachers. 2–4 month intensives with cameras-on classes and classmates from around the world.",
      },
      { property: "og:title", content: "Global Online University" },
      {
        property: "og:description",
        content:
          "Live online language courses taught by a team of expert teachers.",
      },
    ],
  }),
  component: HomePage,
});

const languages = [
  { name: "English", code: "EN", status: "Available" },
  { name: "Russian", code: "RU", status: "Coming soon" },
  { name: "Chinese", code: "中", status: "Coming soon" },
  { name: "Spanish", code: "ES", status: "Coming soon" },
  { name: "German", code: "DE", status: "Coming soon" },
  { name: "Romanian", code: "RO", status: "Coming soon" },
];

const programs = [
  {
    label: "Foundations",
    desc: "For complete beginners. Build a real base in vocabulary, grammar and pronunciation.",
  },
  {
    label: "Intensive",
    desc: "Our flagship 2–4 month course. Multi-teacher cohorts, live classes, real progress.",
  },
  {
    label: "Conversation",
    desc: "Speak from day one with classmates and native-speaking teachers across the globe.",
  },
];

const faqs = [
  { q: "How long is a course and how many hours per week?", a: "Each course runs 2–4 months with multiple live sessions per week. Detailed schedules will be published soon." },
  { q: "Why multiple teachers instead of one?", a: "Different teachers focus on different sides of the language — speaking, grammar, listening, reading. You get specialised instruction instead of one person stretched thin." },
  { q: "Why must cameras stay on during lessons?", a: "Real classrooms have faces in them. Cameras keep the energy honest, the conversation real, and the accountability mutual. Brief breaks are of course fine." },
  { q: "How are students grouped — by level, country, or native language?", a: "Primarily by level. Grammar (about 50% of the course) is delivered with native-language tracks where useful, while everything else is mixed and taught in the target language." },
  { q: "What happens if I miss a class?", a: "Recordings and notes will be shared with your cohort. Specifics are being finalised." },
  { q: "What equipment and internet speed do I need?", a: "A laptop or desktop with a working camera and microphone, plus a stable internet connection. Exact specs coming soon." },
  { q: "Do I get a certificate at the end?", a: "Yes — completion certificates will be issued. Details to be confirmed." },
  { q: "How much does a course cost and what's the refund policy?", a: "Pricing and refund terms are in development and will be announced before the first cohort opens." },
  { q: "When will other languages be available?", a: "We are launching with English. Russian, Chinese, Spanish, German and Romanian are next as our teacher rosters are finalised." },
  { q: "How is this different from Duolingo, Preply, or a traditional school?", a: "Apps don't talk back, single tutors get tired, and traditional schools are buried in admin. We sit in the middle: small live cohorts, multiple specialised teachers, no corporate nonsense." },
];

function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      {/* Hero */}
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-6 py-20 md:grid-cols-2 md:gap-16 md:py-28">
          <div className="flex flex-col justify-center">
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              Now enrolling — English, Spring cohort
            </p>
            <h1 className="mt-5 font-serif text-5xl leading-[1.05] text-foreground md:text-6xl lg:text-7xl">
              Study a language,<br />
              <span className="italic text-accent">anywhere</span> in the world.
            </h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground">
              A live, camera-on language school built by teachers who are tired
              of corporate nonsense. Multiple expert instructors per cohort,
              two to four months of focused work, classmates from across the globe.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg" className="rounded-full px-7">
                <Link to="/about" hash="apply">
                  Apply for English <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="rounded-full px-7">
                <Link to="/courses">Browse courses</Link>
              </Button>
            </div>
          </div>

          <div className="relative">
            <div className="aspect-[4/5] overflow-hidden rounded-sm border border-border bg-secondary">
              <img
                src={heroImg}
                alt="Student studying a language online by a sunlit window"
                width={1600}
                height={1200}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="absolute -bottom-4 -left-4 hidden border border-border bg-background px-5 py-3 md:block">
              <p className="font-serif text-sm italic text-muted-foreground">
                "A real classroom — just online."
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Programs strip */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="mb-12 flex items-end justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Our programs
              </p>
              <h2 className="mt-3 font-serif text-3xl md:text-4xl">Three ways to learn.</h2>
            </div>
            <Link
              to="/courses"
              className="hidden text-sm text-muted-foreground hover:text-foreground md:inline-flex"
            >
              All courses →
            </Link>
          </div>
          <div className="grid gap-px bg-border md:grid-cols-3">
            {programs.map((p, i) => (
              <div key={p.label} className="bg-background p-8">
                <p className="font-serif text-sm text-muted-foreground">0{i + 1}</p>
                <h3 className="mt-3 font-serif text-2xl">{p.label}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Languages */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <div className="grid gap-12 md:grid-cols-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Languages
              </p>
              <h2 className="mt-3 font-serif text-3xl md:text-4xl">
                Starting with English. More on the way.
              </h2>
              <p className="mt-4 text-sm text-muted-foreground">
                We're opening with one language and one cohort so we get it right.
                The rest follow as our teaching teams are ready.
              </p>
            </div>
            <div className="md:col-span-2">
              <div className="grid grid-cols-2 gap-px border border-border bg-border sm:grid-cols-3">
                {languages.map((l) => (
                  <div
                    key={l.name}
                    className="flex flex-col gap-2 bg-background p-6"
                  >
                    <span className="font-serif text-3xl text-foreground">{l.code}</span>
                    <span className="text-sm text-foreground">{l.name}</span>
                    <span
                      className={
                        l.status === "Available"
                          ? "text-xs font-medium uppercase tracking-wider text-accent"
                          : "text-xs uppercase tracking-wider text-muted-foreground"
                      }
                    >
                      {l.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why us */}
      <section className="border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Why us
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">
            What you'd want from a school, if anyone bothered to build it.
          </h2>

          <div className="mt-14 grid gap-12 md:grid-cols-3">
            {[
              {
                icon: Users,
                title: "Multi-teacher method",
                body: "Several specialists per cohort — one for grammar, one for speaking, one for listening and reading. Real range, not one person doing everything.",
              },
              {
                icon: Video,
                title: "Live, cameras on",
                body: "Every class is live and on-camera. It feels like a real classroom because it is one — just hosted online.",
              },
              {
                icon: Globe2,
                title: "Classmates worldwide",
                body: "You'll learn alongside students from different countries. Friendships across borders are the quiet bonus of every cohort.",
              },
            ].map((f) => (
              <div key={f.title}>
                <f.icon className="h-5 w-5 text-accent" strokeWidth={1.5} />
                <h3 className="mt-5 font-serif text-xl">{f.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works summary */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24">
          <div className="grid gap-12 md:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                How it works
              </p>
              <h2 className="mt-3 font-serif text-3xl md:text-4xl">
                Three steps from curious to conversational.
              </h2>
              <Link
                to="/how-it-works"
                className="mt-6 inline-flex text-sm text-accent hover:underline"
              >
                Read the full method →
              </Link>
            </div>
            <ol className="space-y-6">
              {[
                ["Apply", "Tell us your level and what you want from the language. Takes a few minutes."],
                ["Get matched", "We place you in a cohort with the right level and a balanced mix of native-language grammar tracks."],
                ["Show up live", "Camera on, classmates present, multiple teachers across the week. 2–4 months and you'll feel it."],
              ].map(([t, d], i) => (
                <li key={t} className="border-t border-border pt-5">
                  <p className="font-serif text-sm text-muted-foreground">Step 0{i + 1}</p>
                  <h3 className="mt-1 font-serif text-xl">{t}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{d}</p>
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
            Questions
          </p>
          <h2 className="mt-3 font-serif text-3xl md:text-4xl">
            Things parents and students usually ask.
          </h2>
          <Accordion type="single" collapsible className="mt-10">
            {faqs.map((f, i) => (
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
            Ready to start? <span className="italic text-accent">Spring cohort</span> opens soon.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-muted-foreground">
            Apply now to reserve a seat in our first English cohort.
            We'll be in touch with the schedule and next steps.
          </p>
          <Button asChild size="lg" className="mt-8 rounded-full px-7">
            <Link to="/about" hash="apply">Apply now</Link>
          </Button>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
