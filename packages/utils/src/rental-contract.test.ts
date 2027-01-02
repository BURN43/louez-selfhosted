import assert from "node:assert/strict";
import { test } from "node:test";

import {
  fromStoredRentalContract,
  missingRentalContractValues,
  rentalContractInsurance,
  rentalContractHtml,
  rentalContractPlaceholdersIn,
  withRentalContractInsurance,
} from "./rental-contract";
import { defaultRentalContract, withProductCategories } from "./rental-contract-defaults";

const options = { company: "Muster Verleih, Weg 1, 12345 Ort", currency: "EUR" };
const booking = {
  rentTotal: "225.00",
  deposit: "250.00",
  dailyPrice: "75.00",
  categoryIds: [],
  extraDrivers: null,
};
/** The HTML with the spaces Intl puts before "€" made plain. */
const html = (...args: Parameters<typeof rentalContractHtml>) =>
  rentalContractHtml(...args).replaceAll("\u00a0", " ");

test("the default texts use only known names", () => {
  const { sections, additions } = defaultRentalContract();
  for (const section of [...sections, ...additions]) {
    assert.deepEqual(rentalContractPlaceholdersIn(section.text).unknown, [], section.key);
  }
});

test("prints the booking's amounts and the store's values", () => {
  const result = html(defaultRentalContract(), { ...options, booking });
  assert.match(result, /Die Miete beträgt 225,00 €, die Kaution 250,00 €\./);
  assert.match(result, /Tag der Verspätung einen Tagespreis \(75,00 €\)\./);
  assert.match(result, /für die Reinigung 40,00 €\./);
  assert.match(result, /bis 24 Stunden vor der vereinbarten Abholung/);
  assert.match(result, /Das Mindestalter beträgt 21 Jahre\./);
  assert.match(result, /Fahrten ins Ausland sind nicht gestattet\./);
  assert.doesNotMatch(result, /\[/);
});

test("leaves out what waits for a value, and says which", () => {
  const template = defaultRentalContract();
  assert.deepEqual(missingRentalContractValues(template), ["ownExpenses"]);
  const without = html(template, { ...options, booking });
  assert.match(without, /nur nach vorheriger Zustimmung des Vermieters/);
  assert.doesNotMatch(without, /Ausgaben bis/);

  template.values.ownExpenses = "50.00";
  const complete = html(template, { ...options, booking });
  assert.match(complete, /dringende Ausgaben bis 50,00 € selbst/);
  assert.deepEqual(missingRentalContractValues(template), []);
});

test("nothing is said of an insurance until the store answers", () => {
  const template = defaultRentalContract();
  const answered = (answer: "open" | "no" | "yes") => {
    const next = { ...template, sections: withRentalContractInsurance(template.sections, answer) };
    assert.equal(rentalContractInsurance(next), answer);
    return [html(next, { ...options, booking }), html(next, { ...options, booking: null })];
  };
  assert.equal(rentalContractInsurance(template), "open");
  for (const text of answered("open")) {
    // What the privacy section says of a claim is no statement about cover.
    const rest = text.replace("an beteiligte Versicherungen weiter", "");
    assert.doesNotMatch(rest, /versicher|Selbstbeteiligung|\[/i);
    const numbers = [...text.matchAll(/<h3>(\d+)\./g)].map((match) => Number(match[1]));
    assert.deepEqual(
      numbers,
      numbers.map((_, index) => index + 1),
    );
  }
  assert.match(answered("no")[0]!, /nicht über den Vermieter versichert/);
  assert.match(answered("yes")[0]!, /Es besteht eine Versicherung des Vermieters/);
  assert.doesNotMatch(answered("yes")[0]!, /nicht über den Vermieter versichert/);
});

test("an insurance promises no more than the store entered", () => {
  const template = defaultRentalContract();
  assert.doesNotMatch(html(template, { ...options, booking }), /Versicherung des Vermieters/);
  const insurance = template.sections.find(({ key }) => key === "insurance");
  insurance!.enabled = true;
  const plain = html(template, { ...options, booking });
  assert.match(plain, /Es besteht eine Versicherung des Vermieters\./);
  assert.match(plain, /Soweit die Versicherung nicht zahlt, bleibt die Haftung des Mieters/);
  assert.doesNotMatch(plain, /Versichert ist|beträgt .* je Schaden/);
  assert.ok(missingRentalContractValues(template).includes("excess"));
  template.values.excess = "500.00";
  assert.match(html(template, { ...options, booking }), /beträgt 500,00 € je Schaden/);
});

test("numbers only the sections printed", () => {
  const template = defaultRentalContract();
  template.sections[0]!.enabled = false;
  const result = html(template, { ...options, booking });
  assert.match(result, /^<h3>1\. Abholung und Ausweis<\/h3>/);
  // The insurance stays off until the store decides: 16 sections are left.
  assert.match(result, /<h3>16\. Datenschutz<\/h3>/);
});

test("adds the texts of the categories rented, and all of them in the shop", () => {
  const template = defaultRentalContract();
  for (const addition of template.additions) addition.categoryIds = [addition.key, "both"];
  const rented = html(template, {
    ...options,
    booking: { ...booking, categoryIds: ["trailers", "other"] },
  });
  assert.match(rented, /Zusatz für Anhänger/);
  assert.doesNotMatch(rented, /Zusatz für Maschinen/);

  assert.doesNotMatch(rented, /Zusatz für Fahrzeuge/);
  const both = html(template, { ...options, booking: { ...booking, categoryIds: ["both"] } });
  assert.match(both, /Zusatz für Fahrzeuge.*Zusatz für Anhänger.*Zusatz für Maschinen/);

  const shop = html(template, { ...options, booking: null });
  assert.match(shop, /Zusatz für Anhänger/);
  assert.match(shop, /Zusatz für Maschinen/);
  assert.match(shop, /den bei der Buchung angezeigten Betrag/);
  assert.match(shop, /Summe der Tagespreise/);
});

test("keeps an unknown name as it is and escapes the text", () => {
  const template = defaultRentalContract();
  template.sections = [
    { key: "own", title: "A & B", text: "Ein <b>Wort</b> [Foo]\nzweite Zeile", enabled: true },
  ];
  template.additions = [];
  assert.equal(
    html(template, { ...options, booking: null }),
    "<h3>1. A &amp; B</h3><p>Ein &lt;b&gt;Wort&lt;/b&gt; [Foo]<br>zweite Zeile</p>",
  );
  assert.deepEqual(rentalContractPlaceholdersIn("[Foo] [Kaution]").unknown, ["Foo"]);
});

test("names one daily price when several are charged", () => {
  const template = defaultRentalContract();
  template.values.lateReturnDays = 2;
  assert.match(
    html(template, { ...options, booking }),
    /Verspätung 2 Tagespreise \(je 75,00 €\)\./,
  );
});

test("a booked additional driver needs no further consent, and is named only then", () => {
  const terms = (extraDrivers: string[] | null) =>
    html(defaultRentalContract(), { ...options, booking: { ...booking, extraDrivers } });
  assert.match(terms(["Max Muster"]), /gebuchten Zusatzfahrer \(Max Muster\) ist die Zustimmung/);
  assert.match(terms([]), /\(Name laut Buchung\)/);
  assert.doesNotMatch(terms(null), /Zusatzfahrer/);
});

test("reads a version that named one category for each addition, or none", () => {
  const { additions, ...template } = defaultRentalContract();
  const old = additions.map((addition, index) => ({
    ...addition,
    categoryIds: undefined,
    categoryId: index === 0 ? "cars" : null,
  }));
  const read = fromStoredRentalContract({ ...template, additions: old });
  assert.deepEqual(
    read.additions.map(({ categoryIds }) => categoryIds),
    [["cars"], [], []],
  );
  assert.ok(read.additions.every((addition) => !("categoryId" in addition)));
  const current = defaultRentalContract();
  current.additions[0]!.categoryIds = ["a", "b"];
  assert.deepEqual(fromStoredRentalContract(current), current);
});

test("each kind of product brings its category to the right addition", () => {
  const additions = withProductCategories(defaultRentalContract().additions, [
    { categoryId: "cars", assetType: "vehicle" },
    { categoryId: "cars", assetType: "vehicle" },
    { categoryId: "trailers", assetType: "trailer" },
    { categoryId: "plates", assetType: "machine" },
    { categoryId: "battery", assetType: "tool" },
    { categoryId: "mixed", assetType: "vehicle" },
    { categoryId: "mixed", assetType: null },
    { categoryId: "rest", assetType: "other" },
  ]);
  assert.deepEqual(
    Object.fromEntries(additions.map(({ key, categoryIds }) => [key, categoryIds])),
    {
      vehicles: ["cars", "mixed"],
      trailers: ["trailers"],
      machines: ["plates", "battery"],
    },
  );
});
