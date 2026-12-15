import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { usePortalI18n } from "@/i18n/PortalI18n";
import {
  currencyChoice,
  currencyChoices,
  isSupportedCurrency,
} from "@/lib/course-platform/currencies";
import { CurrencyIcon } from "./CurrencyIcon";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useStudentGlass } from "./StudentPortalShared";

export function CurrencySelect({
  value,
  onChange,
  label,
  className,
  id,
  disabled = false,
  "aria-describedby": describedBy,
}: {
  value: string;
  onChange: (currency: string) => void;
  label: string;
  className?: string;
  id?: string;
  disabled?: boolean;
  "aria-describedby"?: string;
}) {
  const { tr, intlLocale } = usePortalI18n();
  const glass = useStudentGlass();
  const [open, setOpen] = useState(false);
  const choices = useMemo(() => currencyChoices(intlLocale), [intlLocale]);
  const code = value.trim().toUpperCase();
  const selected =
    choices.find((choice) => choice.code === code) ??
    (isSupportedCurrency(code) ? currencyChoice(code, intlLocale) : undefined);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={tr(label)}
          aria-describedby={describedBy}
          className={
            glass
              ? "aura-glass aura-glass-field-trigger w-full text-sm disabled:cursor-not-allowed disabled:opacity-50"
              : `${className ?? ""} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50`
          }
        >
          <span className="flex min-w-0 items-center gap-2">
            {selected && <CurrencyIcon code={selected.code} symbol={selected.symbol} />}
            <span className="min-w-0 break-words">{selected?.label ?? value}</span>
          </span>
          <ChevronsUpDown size={16} className="shrink-0" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={
          glass
            ? "aura-glass aura-glass-popover w-[var(--radix-popover-trigger-width)] p-0"
            : "w-[var(--radix-popover-trigger-width)] p-0"
        }
        aria-label={tr(label)}
      >
        <Command
          label={tr("Search currencies")}
          filter={(code, search, keywords = []) => {
            const query = search.trim().toLowerCase();
            if (code.toLowerCase() === query) return 1;
            const names = [code, ...keywords].join(" ").toLowerCase();
            return query.split(/\s+/).every((word) => names.includes(word)) ? 0.8 : 0;
          }}
        >
          <CommandInput
            aria-label={tr("Search currencies")}
            placeholder={tr("Search by country, currency or code")}
            className="min-h-11 text-base sm:text-sm"
          />
          <CommandList>
            <CommandEmpty>{tr("No matching currencies.")}</CommandEmpty>
            <CommandGroup>
              {choices.map((choice) => (
                <CommandItem
                  key={choice.code}
                  value={choice.code}
                  keywords={[choice.label, ...choice.keywords]}
                  className="min-h-11 cursor-pointer px-3 py-2"
                  onSelect={() => {
                    onChange(choice.code);
                    setOpen(false);
                  }}
                >
                  <CurrencyIcon code={choice.code} symbol={choice.symbol} />
                  <span className="min-w-0 flex-1">{choice.label}</span>
                  {code === choice.code && <Check aria-hidden="true" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
