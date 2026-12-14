import test from "node:test";
import assert from "node:assert/strict";
import {
  certificateBackground,
  certificateLookup,
  certificateLanguageName,
  certificateVerificationUrl,
} from "./presentation.ts";

test("verification links always use the public deployment and encode the token", () => {
  assert.equal(
    certificateVerificationUrl("test/token"),
    "https://aura-academy.uk/verify/test%2Ftoken",
  );
});

test("course language names recognize current and historical certificate codes", () => {
  for (const code of ["zh", "ZH", "ZHO", "chi", " ZHO "])
    assert.equal(certificateLanguageName(code), "Chinese");
  for (const code of ["en", "ENG"]) assert.equal(certificateLanguageName(code), "English");
  assert.equal(certificateLanguageName("RUS"), "Russian");
  assert.equal(certificateLanguageName("fr"), "French");
  assert.equal(certificateLanguageName("XYZ"), "XYZ");
  assert.equal(certificateLanguageName("invalid_code"), "invalid_code");
});

test("current and historical language codes select the corresponding artwork", () => {
  for (const code of ["zh", "ZH", "ZHO", "chi"])
    assert.equal(certificateBackground(code), "/certificates/chinese-background.png");
  for (const code of ["en", "ENG"])
    assert.equal(certificateBackground(code), "/certificates/english-background.png");
});

test("lookup accepts a serial or the academy link, without following other URLs", () => {
  const token = "90000000-aaaa-4000-8000-000000000001";
  assert.equal(certificateLookup("  ab-eng-12345 "), "AB-ENG-12345");
  assert.equal(certificateLookup(certificateVerificationUrl(token) + "?ref=email"), token);
  assert.equal(certificateLookup("https://example.org/verify/" + token), null);
  assert.equal(certificateLookup(certificateVerificationUrl("../other")), null);
  assert.equal(certificateLookup("  "), null);
});
