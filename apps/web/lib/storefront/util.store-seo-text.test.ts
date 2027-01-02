import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { createTranslator } from "next-intl";

import { locales } from "@/i18n/config";

import {
  type StoreMetaTranslator,
  type StoreSeoTextInput,
  buildHomeSeo,
  listRentableCategoryNames,
} from "./util.store-seo-text";

const readMeta = (locale: string): { homeTitle: string; description: string } =>
  JSON.parse(readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), "utf8"))
    .storefront.meta;

const translator = (locale: string): StoreMetaTranslator => {
  const { homeTitle, description } = readMeta(locale);
  const t = createTranslator({ locale, messages: { homeTitle, description } });
  return (key, values) => t(key, values);
};

const store: StoreSeoTextInput = {
  name: "Atelier Rando",
  address: "Hafenstr. 1, 50667 Köln",
  settings: { country: "DE" },
  categoryNames: ["Zelte", "Rucksäcke"],
  locale: "de",
  t: translator("de"),
};

test("the German text names the store, its town and what it rents", () => {
  assert.deepEqual(buildHomeSeo(store), {
    title: "Atelier Rando · Zelte und Rucksäcke mieten in Köln",
    description:
      "Zelte und Rucksäcke mieten bei Atelier Rando in Köln: Preise ansehen, Verfügbarkeit prüfen und direkt online reservieren.",
  });
});

test("what is unknown is left out without a trace", () => {
  assert.deepEqual(buildHomeSeo({ ...store, address: null, categoryNames: [] }), {
    title: "Atelier Rando · Online mieten",
    description:
      "Online mieten bei Atelier Rando: Preise ansehen, Verfügbarkeit prüfen und direkt online reservieren.",
  });
});

test("every language writes the four cases without a leftover", () => {
  for (const locale of locales) {
    for (const address of [store.address, null]) {
      for (const categoryNames of [["Zelte"], []]) {
        const seo = buildHomeSeo({
          ...store,
          address,
          categoryNames,
          locale,
          t: translator(locale),
        });
        for (const text of Object.values(seo)) {
          assert.ok(text.includes("Atelier Rando"), `${locale}: ${text}`);
          assert.doesNotMatch(text, /[{}]|undefined| {2}| [.,]|\(\)|（）/, `${locale}: ${text}`);
        }
        assert.equal(seo.description.includes("Köln"), address !== null, locale);
      }
    }
  }
});

test("categories are dropped rather than cut when the title gets long", () => {
  const { title } = buildHomeSeo({
    ...store,
    categoryNames: ["Zelte", "Veranstaltungstechnik", "Lautsprecheranlagen"],
  });
  assert.equal(title, "Atelier Rando · Zelte mieten in Köln");
});

test("the owner's text wins, each field on its own, as plain text within its limit", () => {
  const own = buildHomeSeo({
    ...store,
    settings: {
      country: "DE",
      seo: { homeTitle: "<b>Zelte &amp; mehr</b>", homeDescription: " " },
    },
  });
  assert.equal(own.title, "Zelte & mehr");
  assert.match(own.description, /^Zelte und Rucksäcke mieten/);

  const long = buildHomeSeo({ ...store, settings: { seo: { homeTitle: "a".repeat(300) } } });
  assert.equal(long.title.length, 70);
});

test("a saved value of another type is ignored", () => {
  const seo: object = { homeTitle: 12, homeDescription: ["x"] };
  assert.match(buildHomeSeo({ ...store, settings: { country: "DE", seo } }).title, /Köln$/);
});

test("the tagline is the description when there is one", () => {
  assert.equal(
    buildHomeSeo({ ...store, tagline: "<p>Zelte &amp; Kocher</p>" }).description,
    "Zelte & Kocher",
  );
});

test("empty categories are not named", () => {
  assert.deepEqual(
    listRentableCategoryNames([
      { name: "Zelte", productCount: 2 },
      { name: "Kajaks", productCount: 0 },
    ]),
    ["Zelte"],
  );
});
