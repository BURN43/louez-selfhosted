import assert from "node:assert/strict";
import { test } from "node:test";

import {
  generateItemListSchema,
  generateLocalBusinessSchema,
  generateProductMetadata,
  generateProductSchema,
  generateStoreMetadata,
  generateWebSiteSchema,
  getCanonicalUrl,
} from "./seo";

const store = {
  id: "s1",
  name: "Atelier Rando",
  slug: "atelier-rando",
  address: "Hafenstr. 1, 50667 Köln",
  latitude: "50.94",
  longitude: "6.96",
  settings: { reservationMode: "payment", advanceNoticeMinutes: 0, country: "DE" } as const,
};
const product = {
  id: "p1",
  name: "Zelt",
  slug: "zelt",
  description: "<p>Zelt &amp; Plane</p>",
  price: "18.00",
  quantity: 4,
  pricingMode: "day" as const,
  images: ["https://img.example.test/zelt.jpg"],
};
const plain = (value: unknown): Record<string, unknown> => JSON.parse(JSON.stringify(value));
/** Every key of `expected` holds that value; other keys do not matter. */
const assertIncludes = (actual: unknown, expected: Record<string, unknown>): void => {
  for (const [key, value] of Object.entries(expected)) {
    const found: unknown = Reflect.get(Object(actual), key);
    if (Array.isArray(value) && Array.isArray(found)) {
      value.forEach((entry, index) => assertIncludes(found[index], entry));
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      assertIncludes(found, plain(value));
    } else {
      assert.deepEqual(found, value, key);
    }
  }
};
const text = { title: "Zelt mieten", description: "Automatisch" };

test("canonical, og:url and og:locale agree with the page and the store's language", () => {
  const metadata = plain(generateStoreMetadata(store, { path: "/catalog?category=zelte" }));
  const url = getCanonicalUrl("atelier-rando", "/catalog?category=zelte");
  assert.deepEqual(metadata.alternates, { canonical: url });
  assertIncludes(metadata.openGraph, { url, locale: "de_DE" });
  assertIncludes(plain(generateStoreMetadata(store, { locale: "en" })).openGraph, {
    locale: "en_US",
  });
});

test("a funnel page names no canonical URL, a filtered list names its unfiltered one", () => {
  assert.equal(generateStoreMetadata(store, { noIndex: true }).alternates, undefined);
  assert.deepEqual(generateStoreMetadata(store, { noIndex: true, path: "/catalog" }).alternates, {
    canonical: getCanonicalUrl("atelier-rando", "/catalog"),
  });
});

test("an image's alternative text says what it shows, and no size is made up", () => {
  const own = plain(
    generateStoreMetadata(store, { title: "Zelte", image: { url: "/files/a.jpg", alt: "Zelte" } }),
  );
  const images: unknown = Reflect.get(Object(own.openGraph), "images");
  assert.ok(Array.isArray(images));
  assert.equal(images[0].alt, "Zelte");
  assert.equal(images[0].width, undefined);

  const shared = plain(
    generateStoreMetadata({
      ...store,
      theme: { mode: "light", primaryColor: "#000000", shareImageUrl: "/files/share.jpg" },
    }),
  );
  assertIncludes(shared.openGraph, {
    images: [{ alt: "Atelier Rando", width: 1200, height: 630 }],
  });
});

test("a product's own text is plain text; an emptied one gives way to the automatic text", () => {
  assert.equal(generateProductMetadata(store, product, text).description, "Zelt & Plane");
  assert.equal(
    generateProductMetadata(store, { ...product, description: "<p></p>" }, text).description,
    "Automatisch",
  );
});

test("the store is a LocalBusiness with its address in parts", () => {
  const schema = plain(generateLocalBusinessSchema(store));
  assert.equal(schema["@type"], "LocalBusiness");
  assert.deepEqual(schema.address, {
    "@type": "PostalAddress",
    streetAddress: "Hafenstr. 1",
    postalCode: "50667",
    addressLocality: "Köln",
    addressCountry: "DE",
  });
});

test("a store without an address is an Organization without a place", () => {
  const schema = plain(
    generateLocalBusinessSchema(
      { ...store, address: null },
      { openingHoursSpecification: [{}], mapUrl: "https://maps.example.test" },
    ),
  );
  assert.equal(schema["@type"], "Organization");
  for (const key of ["address", "geo", "openingHoursSpecification", "hasMap"]) {
    assert.ok(!(key in schema), key);
  }
});

test("a daily rate is never an offer's own price, on the product page or in a list", () => {
  const list = plain(generateItemListSchema(store, [product], "Zelte"));
  const offers = [
    plain(generateProductSchema(store, product)).offers,
    plain(Reflect.get(Object(Reflect.get(Object(list.itemListElement), 0)), "item")).offers,
  ];
  for (const offer of offers) {
    assert.ok(!("price" in Object(offer)));
    assertIncludes(offer, {
      businessFunction: "http://purl.org/goodrelations/v1#LeaseOut",
      priceSpecification: { price: 18, priceCurrency: "EUR", unitCode: "DAY" },
    });
  }
});

test("a promotional price ends with its promotion", () => {
  const schema = plain(generateProductSchema(store, { ...product, priceEndsOn: "2027-02-01" }));
  assertIncludes(schema.offers, { priceValidUntil: "2027-02-01" });
  assert.ok(!("brand" in schema), "the store is the lessor, not the maker");
});

test("the site names its language", () => {
  assert.equal(plain(generateWebSiteSchema(store)).inLanguage, "de");
  assert.equal(plain(generateWebSiteSchema(store, "en")).inLanguage, "en");
});
