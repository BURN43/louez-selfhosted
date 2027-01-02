import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { hasOwnPrivacyText } from "./own-privacy-text";

test("a legal notice that speaks of personal data is the store's own text, in every language", () => {
  const folder = new URL("../../messages/", import.meta.url);
  const files = readdirSync(folder).filter((name) => name.endsWith(".json"));
  assert.equal(files.length, 13);
  for (const file of files) {
    const { legal } = JSON.parse(readFileSync(new URL(file, folder), "utf8")).storefront;
    assert.ok(hasOwnPrivacyText(`<h2>${legal.personalData.title}</h2><p>…</p>`), file);
  }
});

test("a store's name and address alone are not", () => {
  assert.equal(hasOwnPrivacyText(null), false);
  assert.equal(
    hasOwnPrivacyText(
      "<h2>Impressum</h2><p>Muster GmbH, Musterstraße 1, 12345 Musterstadt</p><p>USt-IdNr. DE000000000</p>",
    ),
    false,
  );
});
