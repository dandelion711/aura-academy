import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { GlassButton, GlassDropdownContent } from "@/components/ui/portal-glass";
import { Globe, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocale } from "@/i18n/LocaleProvider";
import { shellMessages } from "@/i18n/shell-messages";
import { locales, type Locale } from "@/i18n/locales";

export function LanguageSwitcher({ glass: requestedGlass = false }: { glass?: boolean }) {
  const appearance = usePortalAppearance();
  const glass = requestedGlass && appearance === "glass";
  const Content = glass ? GlassDropdownContent : DropdownMenuContent;
  const { locale, setLocale } = useLocale();

  const options = Object.entries(locales).map(([value, metadata]) => ({
    value: value as Locale,
    label: metadata.label,
  }));

  return (
    <DropdownMenu>
      {glass ? (
        <DropdownMenuTrigger asChild>
          <GlassButton className="aura-glass-language" aria-label={shellMessages.Language[locale]}>
            <Globe aria-hidden="true" className="h-3.5 w-3.5" />
            {locale.toUpperCase()}
          </GlassButton>
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground"
          aria-label={shellMessages.Language[locale]}
        >
          <Globe className="h-3.5 w-3.5" />
          {locale.toUpperCase()}
        </DropdownMenuTrigger>
      )}
      <Content align="end" className="min-w-[140px]">
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            onClick={() => setLocale(o.value)}
            className="flex items-center justify-between"
          >
            <span>{o.label}</span>
            {locale === o.value && <Check className="h-3.5 w-3.5 text-current" />}
          </DropdownMenuItem>
        ))}
      </Content>
    </DropdownMenu>
  );
}
