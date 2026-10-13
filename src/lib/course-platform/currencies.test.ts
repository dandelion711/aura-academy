import test from "node:test";
import assert from "node:assert/strict";
import { currencyCountries } from "./country-currencies.ts";
import {
  currencyChoices,
  currencyDigits,
  formatCurrencyAmount,
  isSupportedCurrency,
} from "./currencies.ts";
import { setupMoney, setupPrice } from "./cohort-setup.ts";

test("suggestions give each country one primary currency and deduplicate shared currencies", () => {
  const countries = Object.values(currencyCountries).flat();
  assert.equal(new Set(countries).size, countries.length);
  assert.ok(countries.length >= 240);
  const choices = currencyChoices();
  assert.equal(new Set(choices.map((choice) => choice.code)).size, choices.length);
  for (const excluded of [
    "XAU",
    "XAG",
    "XDR",
    "XXX",
    "CHE",
    "CHW",
    "CLF",
    "USN",
    "BOV",
    "BGN",
    "ANG",
  ])
    assert.ok(!choices.some((choice) => choice.code === excluded), excluded);
  for (const [country, currency] of [
    ["RU", "RUB"],
    ["BG", "EUR"],
    ["CW", "XCG"],
    ["ZW", "ZWG"],
    ["LS", "LSL"],
  ])
    assert.ok(currencyCountries[currency].includes(country));
});

test("every suggested currency displays a symbol rather than falling back to its code", () => {
  for (const locale of ["en-US", "ru-RU"])
    for (const choice of currencyChoices(locale)) {
      assert.ok(choice.symbol.trim());
      assert.notEqual(choice.symbol, choice.code, `${locale}: ${choice.code}`);
      assert.ok(formatCurrencyAmount(12.5, choice.code, locale).includes(choice.symbol));
      assert.ok(isSupportedCurrency(choice.code));
    }
});

test("country searches work in English and Russian; RUP is distinct from RUB and MDL", () => {
  const choices = currencyChoices("ru-RU");
  const rub = choices.find((choice) => choice.code === "RUB")!;
  assert.equal(rub.symbol, "₽");
  assert.ok(rub.keywords.includes("Russia"));
  assert.ok(rub.keywords.includes("Россия"));
  const rup = choices.find((choice) => choice.code === "RUP")!;
  assert.equal(rup.label, "Transnistrian Ruble (RUP)");
  assert.ok(rup.keywords.includes("Приднестровье"));
  assert.ok(rup.keywords.includes("Pridnestrovian Moldovan Republic"));
  assert.notEqual(rup.symbol, rub.symbol);
});

test("RUP supports exact two-decimal amounts while invalid codes still fail", () => {
  assert.equal(currencyDigits("RUP"), 2);
  assert.equal(setupMoney("123.45", "rup"), 12345);
  assert.throws(() => setupMoney("123.456", "RUP"), /decimal places/);
  assert.match(setupPrice(12345, "RUP"), /руб\./);
  assert.match(setupPrice(12345, "RUP"), /123\.45/);
  assert.equal(setupPrice(12345, " rup "), setupPrice(12345, "RUP"));
  assert.ok(formatCurrencyAmount(12, " aed ").includes("د.إ"));
  assert.ok(isSupportedCurrency("BGN"), "keep historical stored currencies valid");
  for (const code of ["ZZZ", "RUPP", "", "rup"]) assert.equal(isSupportedCurrency(code), false);
});
