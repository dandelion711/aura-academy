export type CurrencyChoice = { code: string; label: string; keywords: string[] };

/** Use the same currency catalog as setup validation, with names searchable in both languages. */
export function currencyChoices(locale = "en-US"): CurrencyChoice[] {
  const names = new Intl.DisplayNames(["en-US"], { type: "currency" });
  const localNames = new Intl.DisplayNames([locale], { type: "currency" });
  return Intl.supportedValuesOf("currency")
    .map((code) => ({
      code,
      label: `${names.of(code) ?? code} (${code})`,
      keywords: [localNames.of(code) ?? code],
    }))
    .sort((a, b) => a.label.localeCompare(b.label, "en"));
}
