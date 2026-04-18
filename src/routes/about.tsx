import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { toast } from "sonner";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About & Apply — Global Online University" },
      { name: "description", content: "Our mission, our faculty and the application form for our first English cohort." },
      { property: "og:title", content: "About & Apply — Global Online University" },
      { property: "og:description", content: "A new kind of language school. Apply for our first English cohort." },
    ],
  }),
  component: AboutPage,
});

const faculty = [
  { name: "Faculty member", role: "Lead — Grammar (English)" },
  { name: "Faculty member", role: "Lead — Speaking (English)" },
  { name: "Faculty member", role: "Lead — Listening & Reading (English)" },
];

function AboutPage() {
  const [submitting, setSubmitting] = useState(false);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      (e.target as HTMLFormElement).reset();
      toast.success("Application received", {
        description: "We'll be in touch soon. (Draft form — not yet wired to a backend.)",
      });
    }, 600);
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      {/* Mission */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-4xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            About
          </p>
          <h1 className="mt-4 font-serif text-5xl leading-[1.05] md:text-6xl">
            We're building the school <span className="italic text-accent">we wished existed.</span>
          </h1>
          <div className="mt-10 grid gap-12 md:grid-cols-2">
            <p className="text-base leading-relaxed text-muted-foreground">
              Global Online University is a language school built by teachers
              who got tired of corporate degeneracy — the busywork, the bloated
              admin, the curriculums written by people who don't teach.
            </p>
            <p className="text-base leading-relaxed text-muted-foreground">
              We use common sense to structure our work so the people who matter
              — students and teachers — are free to do the actual thing:
              learn a language together, in a real classroom, online.
            </p>
          </div>
        </div>
      </section>

      {/* Faculty */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Faculty
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">
            Specialist teachers, not generalists.
          </h2>
          <p className="mt-4 max-w-xl text-sm text-muted-foreground">
            Faculty profiles will be added as our English team is finalised.
          </p>
          <div className="mt-12 grid gap-px border border-border bg-border md:grid-cols-3">
            {faculty.map((f, i) => (
              <div key={i} className="bg-background p-8">
                <div className="aspect-square w-20 rounded-full bg-secondary" />
                <h3 className="mt-6 font-serif text-xl text-muted-foreground">{f.name}</h3>
                <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
                  {f.role}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Apply */}
      <section id="apply" className="scroll-mt-20 border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-3xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Apply
          </p>
          <h2 className="mt-3 font-serif text-4xl md:text-5xl">
            Reserve a seat in our first English cohort.
          </h2>
          <p className="mt-4 max-w-xl text-sm text-muted-foreground">
            Tell us a little about you and what you want from the language.
            We'll reply with the schedule and next steps.
          </p>

          <form onSubmit={handleSubmit} className="mt-10 space-y-6 border border-border bg-background p-8 md:p-10">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" name="name" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="country">Country</Label>
                <Input id="country" name="country" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="native">Native language</Label>
                <Input id="native" name="native" required />
              </div>
              <div className="space-y-2">
                <Label>Target language</Label>
                <Select defaultValue="en">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="ru" disabled>Russian — coming soon</SelectItem>
                    <SelectItem value="zh" disabled>Chinese — coming soon</SelectItem>
                    <SelectItem value="es" disabled>Spanish — coming soon</SelectItem>
                    <SelectItem value="de" disabled>German — coming soon</SelectItem>
                    <SelectItem value="ro" disabled>Romanian — coming soon</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Self-assessed level</Label>
                <Select defaultValue="a2">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="a1">A1 — Beginner</SelectItem>
                    <SelectItem value="a2">A2 — Elementary</SelectItem>
                    <SelectItem value="b1">B1 — Intermediate</SelectItem>
                    <SelectItem value="b2">B2 — Upper-Intermediate</SelectItem>
                    <SelectItem value="c1">C1 — Advanced</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">What do you want from this course?</Label>
              <Textarea id="message" name="message" rows={4} placeholder="A few sentences is enough." />
            </div>

            <Button type="submit" size="lg" className="w-full rounded-full" disabled={submitting}>
              {submitting ? "Sending…" : "Submit application"}
            </Button>
            <p className="text-xs text-muted-foreground">
              Draft form — submissions aren't stored yet.
            </p>
          </form>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
