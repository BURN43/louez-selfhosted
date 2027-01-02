import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { after, before, beforeEach, describe, test } from "node:test";

import { eq } from "drizzle-orm";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// The rental terms of a store in Germany, from the settings to what a contract
// prints: each reservation keeps the version of when it was made.

Reflect.get(
  nodeModule,
  "registerHooks",
)({
  resolve(
    specifier: string,
    context: unknown,
    next: (specifier: string, context: unknown) => unknown,
  ) {
    if (specifier === "server-only") return { url: "node:module", shortCircuit: true };
    return next(specifier, context);
  },
});

const STORE = "store_rental_contract";
const CUSTOMER = "cus_rental_contract_1";
const TRAILERS = "cat_rental_trailers_1";
const MACHINES = "cat_rental_machines_1";

describe("a store's rental contract (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let service: typeof import("@louez/api/services/rental-contract");
  let company: typeof import("@louez/api/services/company-identity");
  let settings: typeof import("@louez/api/services/settings");
  let content: typeof import("./contract-content");

  before(async () => {
    database = await createTestDatabase("rental_contract");
    louezDb = await import("@louez/db");
    await import("@louez/mcp/testing/cjs-named-exports");
    service = await import("@louez/api/services/rental-contract");
    company = await import("@louez/api/services/company-identity");
    settings = await import("@louez/api/services/settings");
    content = await import("./contract-content");
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  const actor = {
    storeId: STORE,
    store: { id: STORE, slug: "rental-contract" },
    afterCommit: () => undefined,
  } as unknown as Parameters<typeof settings.updateCompanyIdentity>[0];

  const COMPANY = {
    legalName: "Muster Verleih",
    legalForm: "Einzelunternehmen",
    ownerName: "Mia Muster",
    street: "Beispielstraße 1",
    postalCode: "12345",
    city: "Musterstadt",
    phone: "",
    email: "info@example.test",
    pickupAddress: "",
    smallBusiness: true,
    taxNumber: "12/345/67890",
    vatNumber: "",
    registerCourt: "",
    registerNumber: "",
  };

  beforeEach(async () => {
    const { db } = louezDb;
    for (const table of [
      louezDb.reservationItems,
      louezDb.reservations,
      louezDb.productCategories,
      louezDb.products,
      louezDb.categories,
      louezDb.customers,
      louezDb.contractTemplates,
      louezDb.storeLegalProfiles,
      louezDb.stores,
    ]) {
      await db.delete(table);
    }
    await db.insert(louezDb.stores).values({
      id: STORE,
      userId: "user_rental_contract",
      name: "Verleih",
      slug: "rental-contract",
      settings: {
        reservationMode: "request",
        minRentalMinutes: 60,
        maxRentalMinutes: null,
        advanceNoticeMinutes: 0,
        country: "DE",
        currency: "EUR",
        tax: { enabled: true, defaultRate: 19, displayMode: "inclusive" },
      },
    });
    await db.insert(louezDb.customers).values({
      id: CUSTOMER,
      storeId: STORE,
      email: "renter@example.test",
      firstName: "Renter",
      lastName: "Test",
    });
    await db.insert(louezDb.categories).values([
      { id: TRAILERS, storeId: STORE, name: "Anhänger" },
      { id: MACHINES, storeId: STORE, name: "Maschinen" },
    ]);
  });

  let counter = 0;
  async function reservation(categoryIds: string[]) {
    const id = `res_rental_ctr_${++counter}`;
    await louezDb.db.transaction((tx) =>
      louezDb.insertReservation(tx, {
        id,
        storeId: STORE,
        customerId: CUSTOMER,
        number: String(counter),
        contractNumber: `C-${counter}`,
        status: "confirmed",
        startDate: new Date("2030-06-01T09:00:00.000Z"),
        endDate: new Date("2030-06-03T09:00:00.000Z"),
        subtotalAmount: "80.00",
        depositAmount: "250.00",
        totalAmount: "80.00",
      }),
    );
    for (const [index, categoryId] of categoryIds.entries()) {
      const productId = `prod_rc_${counter}_${index}`;
      await louezDb.db.insert(louezDb.products).values({
        id: productId,
        storeId: STORE,
        name: "Artikel",
        price: "40.00",
        pricingMode: "day",
        quantity: 1,
      });
      await louezDb.db.insert(louezDb.productCategories).values({ productId, categoryId });
      await louezDb.db.insert(louezDb.reservationItems).values({
        reservationId: id,
        productId,
        quantity: 1,
        // Two days of 40 €, as the checkout records them.
        unitPrice: "80.00",
        depositPerUnit: "0.00",
        totalPrice: "80.00",
        pricingBreakdown: {
          basePrice: 40,
          effectivePrice: 80,
          duration: 2,
          pricingMode: "day",
          discountPercent: null,
          discountAmount: 0,
          tierApplied: null,
          taxRate: 19,
          taxAmount: 12.77,
          subtotalExclTax: 67.23,
          subtotalInclTax: 80,
        },
        productSnapshot: { name: "Artikel", description: null, images: [] },
      });
    }
    return id;
  }

  const storeRow = async () => {
    const row = await louezDb.db.query.stores.findFirst({ where: eq(louezDb.stores.id, STORE) });
    assert.ok(row);
    return row;
  };
  const draft = async () => (await service.getRentalContractDraft(await storeRow())).template;
  const termsOf = async (id: string) =>
    (await content.readContractContent(louezDb.db, id))?.cgvHtml ?? "";

  test("the company is saved once, and read by the contract and the terms page", async () => {
    await settings.updateCompanyIdentity(actor, COMPANY);
    await service.saveRentalContract(STORE, await draft());
    const identity = await company.getCompanyIdentity(STORE);
    assert.deepEqual(identity?.missing, ["phone"]);
    const store = await storeRow();
    assert.equal(store.address, "Beispielstraße 1, 12345 Musterstadt");
    assert.equal(store.settings?.tax?.enabled, false, "a small business charges no VAT");
    assert.match(store.cgv ?? "", /Muster Verleih, Einzelunternehmen, Mia Muster/);

    const read = await content.readContractContent(louezDb.db, await reservation([TRAILERS]));
    assert.equal(read?.store.legalName, "Muster Verleih, Einzelunternehmen");
    assert.deepEqual(read?.store.owner, { name: "Mia Muster", isOwner: true });

    await settings.updateCompanyIdentity(actor, { ...COMPANY, legalName: "Neuer Verleih" });
    assert.match((await storeRow()).cgv ?? "", /Neuer Verleih/, "the terms page follows");
  });

  test("a reservation keeps the terms of when it was made", async () => {
    const before = await reservation([TRAILERS]);
    const first = await draft();
    await service.saveRentalContract(STORE, {
      ...first,
      values: { ...first.values, cleaningFee: "40.00" },
    });
    const old = await reservation([TRAILERS]);
    const oldTerms = await termsOf(old);
    assert.match(oldTerms, /40,00/);
    assert.equal(await termsOf(before), oldTerms, "an open one without terms takes the first");

    await service.saveRentalContract(STORE, {
      ...first,
      values: { ...first.values, cleaningFee: "55.00" },
    });
    const later = await reservation([TRAILERS]);
    assert.equal(await termsOf(old), oldTerms);
    assert.equal(await termsOf(before), oldTerms);
    assert.match(await termsOf(later), /55,00/);
  });

  test("only the additions of the rented categories are printed", async () => {
    const template = await draft();
    const [vehicle, trailer, machine] = template.additions;
    await service.saveRentalContract(STORE, {
      ...template,
      additions: [
        vehicle,
        { ...trailer, categoryIds: [TRAILERS, "category_of_others_12"] },
        { ...machine, categoryIds: [MACHINES] },
      ],
    });
    const both = await termsOf(await reservation([TRAILERS, MACHINES]));
    assert.ok(both.includes(trailer.title) && both.includes(machine.title));
    assert.match(both, /einen Tagespreis \(80,00\s€\)/, "one day of both items, not the rental");
    const one = await termsOf(await reservation([MACHINES]));
    assert.ok(!one.includes(trailer.title) && one.includes(machine.title));
  });

  test("the additions start with the categories of their kind, and an older version still prints", async () => {
    const { contractTemplates, db, productCategories, products, stores } = louezDb;
    const cars = "prod_rc_first_open_01";
    await db.insert(products).values({
      id: cars,
      storeId: STORE,
      name: "Kleinwagen",
      price: "35.00",
      pricingMode: "day",
      assetType: "vehicle",
      quantity: 1,
    });
    await db.insert(productCategories).values({ productId: cars, categoryId: MACHINES });
    const categoriesOf = (template: Awaited<ReturnType<typeof draft>>) =>
      Object.fromEntries(template.additions.map(({ key, categoryIds }) => [key, categoryIds]));
    const first = await draft();
    assert.deepEqual(categoriesOf(first), { vehicles: [MACHINES], trailers: [], machines: [] });

    // As saved before an addition could have several categories, and before the vehicles' one.
    const { additions, ...rest } = first;
    const old = additions
      .filter(({ key }) => key !== "vehicles")
      .map((addition) => ({
        ...addition,
        categoryIds: undefined,
        categoryId: addition.key === "trailers" ? TRAILERS : null,
      }));
    await db.insert(contractTemplates).values({
      id: "template_rc_old_00001",
      storeId: STORE,
      content: { ...rest, additions: old },
    });
    await db
      .update(stores)
      .set({ contractTemplateId: "template_rc_old_00001" })
      .where(eq(stores.id, STORE));
    assert.match(await termsOf(await reservation([TRAILERS])), /Zusatz für Anhänger/);
    const opened = await draft();
    assert.deepEqual(categoriesOf(opened), {
      vehicles: [MACHINES],
      trailers: [TRAILERS],
      machines: [],
    });
    assert.deepEqual(
      opened.additions.map(({ enabled }) => enabled),
      [false, true, true],
      "nothing is added to terms in force before the store says so",
    );
  });

  test("a new free cancellation in the reservation rules reaches the next contract", async () => {
    await service.saveRentalContract(STORE, await draft());
    const old = await reservation([]);
    const oldTerms = await termsOf(old);
    assert.match(oldTerms, /24 Stunden/);
    const { settings: stored } = await storeRow();
    assert.equal(stored?.cancellationPolicy?.freeCancellationHours, 24);
    await settings.updateReservationRules(actor, {
      cancellationPolicy: { enabled: true, freeCancellationHours: 48 },
    });
    assert.match(await termsOf(await reservation([])), /48 Stunden/);
    assert.equal(await termsOf(old), oldTerms);
  });
});
