import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, beforeEach, describe, mock, test } from "node:test";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// tsx loads these packages as CommonJS, whose `export *` names ESM cannot see.
const require = createRequire(import.meta.url);
for (const name of ["@louez/types", "@louez/utils", "@louez/validations"]) {
  const namedExports: Record<string, unknown> = require(name);
  mock.module(name, { namedExports });
}

// What is wrong with an item, from one rental to the next, until it is fixed.

const STORE = "store_defects_0000001";
const OTHER_STORE = "store_defects_0000002";
const PRODUCT = "prod_defects_00000001";
const UNIT = "unit_defects_00000001";
const OTHER_UNIT = "unit_defects_00000002";
const FIRST = { reservation: "res_defects_000000001", line: "line_defects_00000001" };
const NEXT = { reservation: "res_defects_000000002", line: "line_defects_00000002" };

describe("item defects (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let orm: typeof import("drizzle-orm");
  let defects: typeof import("./item-defects");
  let inspections: typeof import("./inspections");

  before(async () => {
    database = await createTestDatabase("api_item_defects");
    louezDb = await import("@louez/db");
    orm = await import("drizzle-orm");
    defects = await import("./item-defects");
    inspections = await import("./inspections");
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  const storage = { url: async (key: string) => `/files/${key}` };
  const team = { storeId: STORE, userId: "user_defects_00000001" };
  const caller = {
    userId: team.userId,
    store: { id: STORE },
    ports: { afterCommit: () => undefined, dispatchEffects: () => undefined, storage },
  } as unknown as Parameters<typeof inspections.createInspection>[0];

  beforeEach(async () => {
    const { db } = louezDb;
    for (const table of [
      louezDb.itemDefects,
      louezDb.inspectionItems,
      louezDb.inspections,
      louezDb.reservationItemUnits,
      louezDb.productUnits,
      louezDb.reservationItems,
      louezDb.reservations,
      louezDb.products,
      louezDb.customers,
      louezDb.stores,
    ]) {
      await db.delete(table);
    }
    await db.insert(louezDb.stores).values([
      { id: STORE, userId: team.userId, name: "Verleih", slug: "defects" },
      { id: OTHER_STORE, userId: "user_defects_00000002", name: "Other", slug: "defects-other" },
    ]);
    await db.insert(louezDb.customers).values({
      id: "cus_defects_000000001",
      storeId: STORE,
      email: "renter@example.test",
      firstName: "Renter",
      lastName: "Test",
    });
    await db.insert(louezDb.products).values({
      id: PRODUCT,
      storeId: STORE,
      name: "Trailer",
      price: "40.00",
      pricingMode: "day",
      quantity: 2,
      trackUnits: true,
    });
    await db.insert(louezDb.productUnits).values([
      { id: UNIT, productId: PRODUCT, identifier: "Trailer 1" },
      { id: OTHER_UNIT, productId: PRODUCT, identifier: "Trailer 2" },
    ]);
    for (const [{ reservation, line }, number] of [
      [FIRST, "1"],
      [NEXT, "2"],
    ] as const) {
      await db.insert(louezDb.reservations).values({
        id: reservation,
        storeId: STORE,
        customerId: "cus_defects_000000001",
        number,
        status: "ongoing",
        startDate: new Date("2030-06-01T09:00:00.000Z"),
        endDate: new Date("2030-06-03T09:00:00.000Z"),
        subtotalAmount: "80.00",
        depositAmount: "250.00",
        totalAmount: "80.00",
      });
      await db.insert(louezDb.reservationItems).values({
        id: line,
        reservationId: reservation,
        productId: PRODUCT,
        quantity: 1,
        unitPrice: "40.00",
        depositPerUnit: "0.00",
        totalPrice: "40.00",
        productSnapshot: { name: "Trailer", description: null, images: [] },
      });
      await db.insert(louezDb.reservationItemUnits).values({
        reservationItemId: line,
        productUnitId: UNIT,
        identifierSnapshot: "Trailer 1",
      });
    }
  });

  const draft = async (
    { reservation, line }: typeof FIRST,
    type: "departure" | "return",
    damages: string[] = [],
  ) => {
    const { inspectionId } = await inspections.createInspection(caller, {
      reservationId: reservation,
      type,
      items: [
        {
          reservationItemId: line,
          productUnitId: UNIT,
          overallCondition: damages.length > 0 ? "damaged" : "excellent",
          fieldValues: [],
          photos: [],
          newDamages: damages.map((description) => ({
            description,
            isUnsafe: false,
            photoKey: null,
          })),
        },
      ],
    });
    return inspectionId;
  };
  const finish = (inspectionId: string) =>
    inspections.completeInspection(caller, inspectionId, {
      hasDamage: false,
      estimatedDamageCost: null,
    });
  const report = async (
    reservation: typeof FIRST,
    type: "departure" | "return",
    damages?: string[],
  ) => {
    const inspectionId = await draft(reservation, type, damages);
    await finish(inspectionId);
    return inspectionId;
  };
  const listed = async (inspectionId: string) => {
    const [item] = await louezDb.db
      .select({ defects: louezDb.inspectionItems.defects })
      .from(louezDb.inspectionItems)
      .where(orm.eq(louezDb.inspectionItems.inspectionId, inspectionId));
    // Noted in the same second, they come in any order.
    return item?.defects
      ?.map(({ description, isNew }) => [description, isNew] as const)
      .sort(([a], [b]) => a.localeCompare(b));
  };
  const open = async () =>
    (await defects.listOpenDefects(STORE, [PRODUCT])).map(({ description }) => description).sort();

  const scratch = {
    productId: PRODUCT,
    productUnitId: UNIT,
    description: "Scratch",
    isUnsafe: false,
    photoKey: null,
  };

  test("what a return finds is on the item at its next handover, apart from what it left with", async () => {
    await defects.createDefect(team, storage, scratch);
    assert.deepEqual(await listed(await report(FIRST, "departure")), [["Scratch", false]]);

    const returned = await draft(FIRST, "return", ["Dent"]);
    assert.deepEqual(await listed(returned), [
      ["Dent", true],
      ["Scratch", false],
    ]);
    assert.deepEqual(await open(), ["Scratch"]);
    await finish(returned);
    assert.deepEqual(await open(), ["Dent", "Scratch"]);

    assert.deepEqual(await listed(await report(NEXT, "departure")), [
      ["Dent", false],
      ["Scratch", false],
    ]);
  });

  test("a return opened again and finished again keeps one defect", async () => {
    const returned = await report(FIRST, "return", ["Dent"]);
    await inspections.reopenInspection(caller, {
      reservationId: FIRST.reservation,
      type: "return",
    });
    await finish(returned);
    assert.deepEqual(await open(), ["Dent"]);
  });

  test("a fixed defect is no longer listed, and what was reported stays as it was", async () => {
    const { id } = await defects.createDefect(team, storage, scratch);
    const before = await report(FIRST, "departure");
    await defects.fixDefect(STORE, id);

    assert.deepEqual(await listed(before), [["Scratch", false]]);
    // It left with it: its return does not take it for a new one.
    assert.deepEqual(await listed(await report(FIRST, "return")), [["Scratch", false]]);
    assert.deepEqual(await listed(await report(NEXT, "departure")), []);
  });

  test("a unit answers for its own defects only", async () => {
    await defects.createDefect(team, storage, { ...scratch, productUnitId: OTHER_UNIT });
    assert.deepEqual(await listed(await report(FIRST, "departure")), []);
  });

  test("another store neither notes, reads nor fixes a defect here", async () => {
    await assert.rejects(
      defects.createDefect({ ...team, storeId: OTHER_STORE }, storage, scratch),
      /no such item/,
    );
    const { id } = await defects.createDefect(team, storage, scratch);
    assert.deepEqual(await defects.listOpenDefects(OTHER_STORE, [PRODUCT]), []);
    await defects.fixDefect(OTHER_STORE, id);
    assert.deepEqual(await open(), ["Scratch"]);
  });

  test("a photo is kept in the store's own folder", async () => {
    const { photo } = await defects.createDefect(team, storage, { ...scratch, photoKey: "a.webp" });
    assert.deepEqual(photo, {
      key: `${STORE}/inspections/a.webp`,
      url: `/files/${STORE}/inspections/a.webp`,
    });
  });
});
