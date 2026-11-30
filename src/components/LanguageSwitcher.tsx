import { usePortalAppearance } from "@/hooks/use-portal-appearance";
import { PortalActionMenu } from "@/components/ui/portal-action-menu";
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
import { toast } from "sonner";

export function LanguageSwitcher({ glass: requestedGlass = false }: { glass?: boolean }) {
  const appearance = usePortalAppearance();
  const glass = requestedGlass && appearance === "glass";
  const { locale, setLocale } = useLocale();
  const select = (value: Locale) => {
    void setLocale(value).catch(() =>
      toast.error(shellMessages["Could not complete this action. Try again."][locale]),
    );
  };

  const options = Object.entries(locales).map(([value, metadata]) => ({
    value: value as Locale,
    label: metadata.label,
  }));

  if (glass)
    return (
      <PortalActionMenu
        aria-label={shellMessages.Language[locale]}
        className="aura-menu-language"
        align="end"
        width={160}
        icon={
          <span className="aura-menu-trigger-content">
            <Globe aria-hidden="true" />
          </span>
        }
        items={options.map((option) => ({
          label: (
            <span className="flex w-full items-center justify-between gap-3">
              <span className={locale === option.value ? "font-semibold" : undefined}>
                {option.label}
              </span>
              {locale === option.value && (
                <Check aria-hidden="true" className="h-4 w-4 text-[var(--lg-fill)]" />
              )}
            </span>
          ),
          onSelect: () => select(option.value),
        }))}
      />
    );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border p-0 text-muted-foreground transition-colors hover:text-foreground"
        aria-label={shellMessages.Language[locale]}
      >
        <Globe className="h-4 w-4" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[140px]">
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            onClick={() => select(o.value)}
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
