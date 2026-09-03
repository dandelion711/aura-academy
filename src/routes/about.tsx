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
import { useI18n } from "@/i18n/I18nProvider";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About & Apply — Aura University" },
      {
        name: "description",
        content: "Our mission, our faculty and the application form for our first English cohort.",
      },
      { property: "og:title", content: "About & Apply — Aura University" },
      {
        property: "og:description",
        content: "A new kind of language school. Apply for our first English cohort.",
      },
    ],
  }),
  component: AboutPage,
});

function AboutPage() {
  const { t } = useI18n();
  const a = t.about;
  const f = a.apply;
  const [submitting, setSubmitting] = useState(false);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setTimeout(() => {
      setSubmitting(false);
      (e.target as HTMLFormElement).reset();
      toast.success(f.toastTitle, { description: f.toastDesc });
    }, 600);
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="border-b border-border">
        <div className="mx-auto max-w-4xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {a.eyebrow}
          </p>
          <h1 className="mt-4 font-serif text-5xl leading-[1.05] md:text-6xl">
            {a.title1}
            <span className="italic text-accent">{a.title2}</span>
          </h1>
          <div className="mt-10 grid gap-12 md:grid-cols-2">
            <p className="text-base leading-relaxed text-muted-foreground">{a.p1}</p>
            <p className="text-base leading-relaxed text-muted-foreground">{a.p2}</p>
          </div>
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {a.facultyEyebrow}
          </p>
          <h2 className="mt-3 max-w-2xl font-serif text-3xl md:text-4xl">{a.facultyTitle}</h2>
          <p className="mt-4 max-w-xl text-sm text-muted-foreground">{a.facultyNote}</p>
          <div className="mt-12 grid gap-px border border-border bg-border md:grid-cols-3">
            {a.faculty.map((m, i) => (
              <div key={i} className="bg-background p-8">
                <div className="aspect-square w-20 rounded-full bg-secondary" />
                <h3 className="mt-6 font-serif text-xl text-muted-foreground">{m.name}</h3>
                <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
                  {m.role}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="apply" className="scroll-mt-20 border-b border-border bg-secondary/40">
        <div className="mx-auto max-w-3xl px-6 py-24">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
            {f.eyebrow}
          </p>
          <h2 className="mt-3 font-serif text-4xl md:text-5xl">{f.title}</h2>
          <p className="mt-4 max-w-xl text-sm text-muted-foreground">{f.intro}</p>

          <form
            onSubmit={handleSubmit}
            className="mt-10 space-y-6 border border-border bg-background p-8 md:p-10"
          >
            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">{f.name}</Label>
                <Input id="name" name="name" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">{f.email}</Label>
                <Input id="email" name="email" type="email" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="country">{f.country}</Label>
                <Input id="country" name="country" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="native">{f.native}</Label>
                <Input id="native" name="native" required />
              </div>
              <div className="space-y-2">
                <Label>{f.target}</Label>
                <Select defaultValue="en">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="ru" disabled>
                      Russian — {f.comingSoon}
                    </SelectItem>
                    <SelectItem value="zh" disabled>
                      Chinese — {f.comingSoon}
                    </SelectItem>
                    <SelectItem value="es" disabled>
                      Spanish — {f.comingSoon}
                    </SelectItem>
                    <SelectItem value="de" disabled>
                      German — {f.comingSoon}
                    </SelectItem>
                    <SelectItem value="ro" disabled>
                      Romanian — {f.comingSoon}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{f.level}</Label>
                <Select defaultValue="a2">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="a1">{f.levels.a1}</SelectItem>
                    <SelectItem value="a2">{f.levels.a2}</SelectItem>
                    <SelectItem value="b1">{f.levels.b1}</SelectItem>
                    <SelectItem value="b2">{f.levels.b2}</SelectItem>
                    <SelectItem value="c1">{f.levels.c1}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="message">{f.message}</Label>
              <Textarea id="message" name="message" rows={4} placeholder={f.messagePlaceholder} />
            </div>

            <Button type="submit" size="lg" className="w-full rounded-full" disabled={submitting}>
              {submitting ? f.submitting : f.submit}
            </Button>
            <p className="text-xs text-muted-foreground">{f.draftNote}</p>
          </form>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
