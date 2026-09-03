import { Link } from "@tanstack/react-router";
import { useI18n } from "@/i18n/I18nProvider";

export function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-border bg-background">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-12 md:grid-cols-4">
          <div className="md:col-span-2">
            <p className="font-serif text-xl tracking-tight">
              {t.nav.brand.pre} <span className="italic text-accent">{t.nav.brand.mid}</span>{" "}
              {t.nav.brand.post}
            </p>
            <p className="mt-3 max-w-sm text-sm text-muted-foreground">{t.footer.tagline}</p>
          </div>

          <div>
            <h4 className="font-sans text-xs font-medium uppercase tracking-widest text-muted-foreground">
              {t.footer.explore}
            </h4>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <Link to="/courses" className="hover:text-accent">
                  {t.nav.courses}
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-accent">
                  {t.nav.howItWorks}
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-accent">
                  {t.nav.about}
                </Link>
              </li>
              <li>
                <Link to="/about" hash="apply" className="hover:text-accent">
                  {t.nav.apply}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-sans text-xs font-medium uppercase tracking-widest text-muted-foreground">
              {t.footer.students}
            </h4>
            <ul className="mt-4 space-y-2 text-sm">
              <li>
                <Link to="/login" className="hover:text-accent">
                  {t.footer.studentLogin}
                </Link>
              </li>
              <li>
                <a href="mailto:hello@globalonline.university" className="hover:text-accent">
                  hello@globalonline.university
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-3 border-t border-border pt-6 text-xs text-muted-foreground md:flex-row md:items-center">
          <p>
            © {new Date().getFullYear()} Aura University. {t.footer.copyright}
          </p>
          <p className="italic">{t.footer.builtWith}</p>
        </div>
      </div>
    </footer>
  );
}
