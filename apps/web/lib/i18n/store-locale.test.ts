import assert from "node:assert/strict";
import { test } from "node:test";

import { getLocaleFromCountry } from "@/lib/email/i18n";

import { getCountryLocale, resolveStoreLocale } from "./store-locale";

test("the owner's language wins over the country's", () => {
  assert.equal(resolveStoreLocale({ locale: "en", country: "DE" }), "en");
});

test("without a choice the store speaks its country's language", () => {
  for (const [country, locale] of [
    ["DE", "de"],
    ["at", "de"],
    ["FR", "fr"],
    ["IT", "it"],
    ["BR", "pt"],
    ["GB", "en"],
    // Several languages: the documented one.
    ["CH", "fr"],
    ["BE", "fr"],
    ["LU", "fr"],
    ["CA", "en"],
  ]) {
    assert.equal(resolveStoreLocale({ locale: null, country }), locale, country);
  }
});

test("an unknown language is no choice, an unknown country falls back to the app default", () => {
  assert.equal(resolveStoreLocale({ locale: "xx", country: "DE" }), "de");
  assert.equal(resolveStoreLocale({ country: "ZZ" }), "fr");
  assert.equal(resolveStoreLocale(null), "fr");
});

test("e-mails keep English for a country without a language", () => {
  assert.equal(getCountryLocale("ZZ"), null);
  assert.equal(getLocaleFromCountry("ZZ"), "en");
  assert.equal(getLocaleFromCountry("DE"), "de");
});
