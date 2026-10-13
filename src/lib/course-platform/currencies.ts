import { currencyCountries } from "./country-currencies.ts";

export type CurrencyChoice = { code: string; label: string; symbol: string; keywords: string[] };

// Intl's English narrow symbols still fall back to ISO codes for these currencies.
// Use customary local symbols/abbreviations instead (some have no unique glyph).
const localSymbols: Readonly<Record<string, string>> = {
  AED: "د.إ",
  ALL: "L",
  AWG: "ƒ",
  BHD: "د.ب",
  BIF: "FBu",
  BTN: "Nu.",
  BYN: "Br",
  CDF: "FC",
  CHF: "Fr",
  CVE: "$",
  DJF: "Fdj",
  DZD: "د.ج",
  MAD: "د.م",
  ERN: "Nfk",
  ETB: "Br",
  GMD: "D",
  HTG: "G",
  IQD: "ع.د",
  IRR: "﷼",
  JOD: "د.ا",
  KES: "KSh",
  KWD: "د.ك",
  LSL: "L",
  LYD: "ل.د",
  MDL: "L",
  MKD: "ден",
  MOP: "MOP$",
  MRU: "UM",
  MVR: "ރ",
  MWK: "MK",
  MZN: "MT",
  OMR: "ر.ع",
  PAB: "B/.",
  PEN: "S/",
  PGK: "K",
  QAR: "ر.ق",
  RSD: "дин",
  RUP: "руб.",
  SAR: "﷼",
  SCR: "₨",
  SDG: "ج.س",
  SLE: "Le",
  SOS: "Sh",
  SZL: "L",
  TJS: "SM",
  TMT: "m",
  TND: "د.ت",
  TZS: "TSh",
  UGX: "USh",
  UZS: "сўм",
  VES: "Bs.",
  VUV: "VT",
  WST: "WS$",
  YER: "﷼",
  ZWG: "ZiG",
  XCG: "Cg",
};

export function currencySymbol(code: string, locale = "en-US") {
  code = code.trim().toUpperCase();
  return (
    localSymbols[code] ??
    new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    })
      .formatToParts(0)
      .find((part) => part.type === "currency")!.value
  );
}

/** Retain supported historical values; suggestions only contain current country currencies. */
export function isSupportedCurrency(code: string) {
  return (
    /^[A-Z]{3}$/.test(code) &&
    (Object.hasOwn(currencyCountries, code) || Intl.supportedValuesOf("currency").includes(code))
  );
}

export function currencyDigits(code: string) {
  code = code.trim().toUpperCase();
  return code === "RUP"
    ? 2
    : new Intl.NumberFormat("en", {
        style: "currency",
        currency: code,
      }).resolvedOptions().maximumFractionDigits!;
}

/** Symbols for display amounts, including browsers without RUP/XCG/ZWG locale data. */
export function formatCurrencyAmount(amount: number, currency: string, locale = "en-US") {
  currency = currency.trim().toUpperCase();
  const symbol = currencySymbol(currency, locale);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  })
    .formatToParts(amount)
    .map((part) => (part.type === "currency" ? symbol : part.value))
    .join("");
}

const displayNamesByLocale = new Map<
  string,
  {
    names: Intl.DisplayNames;
    localNames: Intl.DisplayNames;
    regions: Intl.DisplayNames;
    localRegions: Intl.DisplayNames;
  }
>();

export function currencyChoice(code: string, locale = "en-US"): CurrencyChoice {
  let displayNames = displayNamesByLocale.get(locale);
  if (!displayNames) {
    displayNames = {
      names: new Intl.DisplayNames(["en-US"], { type: "currency" }),
      localNames: new Intl.DisplayNames([locale], { type: "currency" }),
      regions: new Intl.DisplayNames(["en-US"], { type: "region" }),
      localRegions: new Intl.DisplayNames([locale], { type: "region" }),
    };
    displayNamesByLocale.set(locale, displayNames);
  }
  const { names, localNames, regions, localRegions } = displayNames;
  const countries = currencyCountries[code] ?? [];
  const name = code === "RUP" ? "Transnistrian Ruble" : (names.of(code) ?? code);
  return {
    code,
    label: `${name} (${code})`,
    symbol: currencySymbol(code, locale),
    keywords: [
      localNames.of(code) ?? code,
      ...countries.flatMap((country) => [
        regions.of(country) ?? country,
        localRegions.of(country) ?? country,
      ]),
      ...(code === "RUP"
        ? [
            "Transnistria",
            "Pridnestrovie",
            "Pridnestrovian Moldovan Republic",
            "PMR",
            "Приднестровье",
            "Приднестровский рубль",
            "ПМР",
          ]
        : []),
    ],
  };
}

/** One entry per currency; country, currency name and code are all searchable. */
export function currencyChoices(locale = "en-US"): CurrencyChoice[] {
  return Object.keys(currencyCountries)
    .map((code) => currencyChoice(code, locale))
    .sort((a, b) => a.label.localeCompare(b.label, "en"));
}
