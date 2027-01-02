import assert from "node:assert/strict";
import { test } from "node:test";

import { parsePostalAddress } from "./util.postal-address";

test("the town is read after the postal code", () => {
  for (const [address, country, street, postalCode, city] of [
    ["Hafenstr. 1, 50667 Köln, Deutschland", "DE", "Hafenstr. 1", "50667", "Köln"],
    ["Hafenstr. 1\n50667 Köln", "DE", "Hafenstr. 1", "50667", "Köln"],
    ["Hafenstr. 1 D-60311 Frankfurt am Main", "DE", "Hafenstr. 1", "60311", "Frankfurt am Main"],
    ["Ring 3, 1010 Wien, Österreich", "AT", "Ring 3", "1010", "Wien"],
    ["1 quai des Pêcheurs, 56340 Carnac, France", "FR", "1 quai des Pêcheurs", "56340", "Carnac"],
    ["Kade 2, 1011 AB Amsterdam, Nederland", "NL", "Kade 2", "1011 AB", "Amsterdam"],
    ["Via Roma 1, 20121 Milano MI, Italia", "IT", "Via Roma 1", "20121", "Milano"],
    ["Hafenstr. 1, 50667 Köln Deutschland", "DE", "Hafenstr. 1", "50667", "Köln"],
  ] as const) {
    assert.deepEqual(parsePostalAddress(address, country), { street, postalCode, city }, address);
  }
});

test("a doubtful address stays whole", () => {
  for (const [address, country] of [
    ["1 quai des Pêcheurs, Carnac", "FR"],
    ["10 High Street, London SW1A 1AA", "GB"],
    ["Hafenstr. 1, 50667", "DE"],
    ["Hafenstr. 1, 50667 Köln", undefined],
  ] as const) {
    assert.deepEqual(parsePostalAddress(address, country), {
      street: address,
      postalCode: null,
      city: null,
    });
  }
  assert.equal(parsePostalAddress("  ", "DE"), null);
  assert.equal(parsePostalAddress(null, "DE"), null);
});
