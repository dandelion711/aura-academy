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

export function LanguageSwitcher({ glass = false }: { glass?: boolean }) {
  const { locale, setLocale } = useLocale();

  const options = Object.entries(locales).map(([value, metadata]) => ({
    value: value as Locale,
    label: metadata.label,
  }));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground ${glass ? "student-glass-control student-glass-language" : ""}`}
        aria-label={shellMessages.Language[locale]}
      >
        <Globe className="h-3.5 w-3.5" />
        {locale.toUpperCase()}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={glass ? 10 : 4}
        className={glass ? "student-glass-menu min-w-[180px]" : "min-w-[140px]"}
      >
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            onClick={() => setLocale(o.value)}
            data-selected={locale === o.value || undefined}
            className="flex items-center justify-between"
          >
            <span>{o.label}</span>
            {locale === o.value && <Check className="h-3.5 w-3.5 text-current" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
