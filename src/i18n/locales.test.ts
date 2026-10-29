import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveLocalePreference } from "./locales.ts";

test("first visits select the first supported browser language, including regional tags", () => {
  assert.equal(resolveLocalePreference(null, ["ru-RU", "en-US"]), "ru");
  assert.equal(resolveLocalePreference(null, ["en-US", "ru-RU"]), "en");
  assert.equal(resolveLocalePreference(null, ["fr-FR", "ru-KZ", "en"]), "ru");
  assert.equal(resolveLocalePreference(null, ["RU-ru"]), "ru");
  assert.equal(resolveLocalePreference(null, ["ru"]), "ru");
});

test("saved manual selections take precedence over browser preferences", () => {
  assert.equal(resolveLocalePreference("en", ["ru-RU"]), "en");
  assert.equal(resolveLocalePreference("ru", ["en-GB"]), "ru");
});

test("invalid saved values fall back to browser detection", () => {
  for (const saved of ["fr", "constructor", "", null, undefined]) {
    assert.equal(resolveLocalePreference(saved, ["ru-RU"]), "ru");
  }
});

test("unsupported or missing browser preferences default to English", () => {
  assert.equal(resolveLocalePreference(null, ["ja-JP", "fr-FR"]), "en");
  assert.equal(resolveLocalePreference(null, []), "en");
  assert.equal(resolveLocalePreference(null, ["", "constructor"]), "en");
});

test("Chinese regional preferences resolve to Simplified Chinese and respect saved choices", () => {
  for (const language of ["zh", "zh-CN", "zh-SG", "zh-Hans", "ZH-cn"])
    assert.equal(resolveLocalePreference(null, [language, "en"]), "zh");
  assert.equal(resolveLocalePreference("zh", ["en-GB"]), "zh");
  assert.equal(resolveLocalePreference("en", ["zh-CN"]), "en");
  assert.equal(resolveLocalePreference(null, ["en-GB", "zh-CN"]), "en");
});
