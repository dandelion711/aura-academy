import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nProvider";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const { t } = useI18n();

  const navLinks = [
    { to: "/", label: t.nav.home },
    { to: "/courses", label: t.nav.courses },
    { to: "/how-it-works", label: t.nav.howItWorks },
    { to: "/about", label: t.nav.about },
  ] as const;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-2" onClick={() => setOpen(false)}>
          <span className="font-serif text-lg tracking-tight text-foreground">
            {t.nav.brand.pre} <span className="italic text-accent">{t.nav.brand.mid}</span>{" "}
            {t.nav.brand.post}
          </span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          {navLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "text-foreground" }}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <LanguageSwitcher />
          <Link
            to="/login"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {t.nav.studentLogin}
          </Link>
          <Button asChild size="sm" className="rounded-full px-5">
            <Link to="/about" hash="apply">
              {t.nav.apply}
            </Link>
          </Button>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageSwitcher />
          <button onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <div
        className={cn(
          "overflow-hidden border-t border-border md:hidden",
          open ? "max-h-96" : "max-h-0",
        )}
      >
        <div className="flex flex-col gap-1 px-6 py-4">
          {navLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              onClick={() => setOpen(false)}
              className="py-2 text-sm text-muted-foreground"
            >
              {l.label}
            </Link>
          ))}
          <Link
            to="/login"
            onClick={() => setOpen(false)}
            className="py-2 text-left text-sm text-muted-foreground"
          >
            {t.nav.studentLogin}
          </Link>
          <Button asChild size="sm" className="mt-2 w-fit rounded-full px-5">
            <Link to="/about" hash="apply" onClick={() => setOpen(false)}>
              {t.nav.apply}
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}
