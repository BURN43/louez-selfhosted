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

// The store's checklists, what an inspection records of them, and the deposit a return settles.

/** `METER_POINT_ID`, which the mocked module gives only once it runs. */
const METER_POINT_ID = "inspection-meter-read";

const STORE = "store_checklists_0001";
const TRAILERS = "cat_checklist_trailer";
const MACHINES = "cat_checklist_machine";
const CUSTOMER = "cus_checklists_000001";
const RESERVATION = "res_checklists_000001";
const TRAILER = { product: "prod_checklist_traile", line: "line_checklist_traile" };
const MACHINE = { product: "prod_checklist_machin", line: "line_checklist_machin" };
const SIGNATURE = `data:image/png;base64,${"A".repeat(120)}`;

describe("inspection checklists (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let orm: typeof import("drizzle-orm");
  let checklists: typeof import("./inspection-checklists");
  let inspections: typeof import("./inspections");

  before(async () => {
    database = await createTestDatabase("api_inspection_checklists");
    louezDb = await import("@louez/db");
    orm = await import("drizzle-orm");
    checklists = await import("./inspection-checklists");
    inspections = await import("./inspections");
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  const caller = {
    userId: "user_checklists_00001",
    store: { id: STORE },
    ports: {
      afterCommit: () => undefined,
      dispatchEffects: () => undefined,
      storage: { url: async (key: string) => `/files/${key}` },
    },
  } as unknown as Parameters<typeof inspections.createInspection>[0];

  const point = {
    id: null,
    fieldType: "checkbox" as const,
    numberUnit: null,
    appliesTo: "both" as const,
    isRequired: false,
  };

  beforeEach(async () => {
    const { db } = louezDb;
    for (const table of [
      louezDb.inspectionFieldValues,
      louezDb.inspectionItems,
      louezDb.inspections,
      louezDb.inspectionTemplateFields,
      louezDb.inspectionTemplates,
      louezDb.payments,
      louezDb.reservationItemUnits,
      louezDb.productUnitEvents,
      louezDb.productUnits,
      louezDb.reservationItems,
      louezDb.reservations,
      louezDb.productCategories,
      louezDb.products,
      louezDb.categories,
      louezDb.customers,
      louezDb.users,
      louezDb.stores,
    ]) {
      await db.delete(table);
    }
    await db
      .insert(louezDb.users)
      .values({ id: caller.userId, email: "team@example.test", name: "Mia Muster" });
    await db
      .insert(louezDb.stores)
      .values({ id: STORE, userId: caller.userId, name: "Verleih", slug: "checklists" });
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
    await db.insert(louezDb.reservations).values({
      id: RESERVATION,
      storeId: STORE,
      customerId: CUSTOMER,
      number: "1042",
      status: "ongoing",
      startDate: new Date("2030-06-01T09:00:00.000Z"),
      endDate: new Date("2030-06-03T09:00:00.000Z"),
      subtotalAmount: "80.00",
      depositAmount: "250.00",
      totalAmount: "80.00",
    });
    for (const [ids, categoryId] of [
      [TRAILER, TRAILERS],
      [MACHINE, MACHINES],
    ] as const) {
      await db.insert(louezDb.products).values({
        id: ids.product,
        storeId: STORE,
        name: categoryId,
        price: "40.00",
        pricingMode: "day",
        quantity: 1,
      });
      await db.insert(louezDb.productCategories).values({ productId: ids.product, categoryId });
      await db.insert(louezDb.reservationItems).values({
        id: ids.line,
        reservationId: RESERVATION,
        productId: ids.product,
        quantity: 1,
        unitPrice: "40.00",
        depositPerUnit: "0.00",
        totalPrice: "40.00",
        productSnapshot: { name: categoryId, description: null, images: [] },
      });
    }
  });

  const pointsOf = async (type: "departure" | "return") => {
    const points = await checklists.inspectionPointsOf(
      STORE,
      [TRAILER.product, MACHINE.product],
      type,
    );
    return {
      trailer: points.get(TRAILER.product) ?? [],
      machine: points.get(MACHINE.product) ?? [],
    };
  };
  const names = (points: Array<{ name: string }>) => points.map(({ name }) => name);
  const listFor = (name: string, categoryIds: string[] = [], productIds: string[] = []) => ({
    name,
    targets: { categoryIds, productIds },
    previous: null,
  });

  test("each item gets its own category's points, after the ones of every item", async () => {
    await checklists.saveInspectionChecklist(STORE, {
      ...listFor("Anhänger", [TRAILERS]),
      points: [
        { ...point, name: "Ersatzrad" },
        { ...point, name: "Beleuchtung", appliesTo: "departure" },
      ],
    });
    await checklists.saveInspectionChecklist(STORE, {
      ...listFor("Maschinen", [MACHINES]),
      points: [{ ...point, name: "Betriebsstunden", fieldType: "number", numberUnit: "Std." }],
    });
    await checklists.saveInspectionChecklist(STORE, {
      ...listFor("Alle"),
      points: [{ ...point, name: "Zubehör" }],
    });
    const departure = await pointsOf("departure");
    assert.deepEqual(names(departure.trailer), ["Zubehör", "Ersatzrad", "Beleuchtung"]);
    assert.deepEqual(names(departure.machine), ["Zubehör", "Betriebsstunden"]);
    assert.deepEqual(names((await pointsOf("return")).trailer), ["Zubehör", "Ersatzrad"]);
  });

  test("a saved point keeps its id, and a list exists once", async () => {
    const save = (points: Parameters<typeof checklists.saveInspectionChecklist>[1]["points"]) =>
      checklists.saveInspectionChecklist(STORE, { ...listFor("Alle"), points });
    await Promise.all([save([{ ...point, name: "A" }]), save([{ ...point, name: "A" }])]);
    const [list, ...others] = await checklists.listInspectionChecklists(STORE);
    assert.equal(others.length, 0);
    const first = list?.points[0];
    assert.ok(first);
    await save([
      { ...point, name: "B" },
      { ...first, name: "A2" },
    ]);
    const [after] = await checklists.listInspectionChecklists(STORE);
    assert.deepEqual(names(after?.points ?? []), ["B", "A2"]);
    assert.equal(after?.points[1]?.id, first.id);
  });

  test("one list serves several targets, a product's own comes before its category's", async () => {
    const both = listFor("Geräte", [TRAILERS, MACHINES]);
    const save = checklists.saveInspectionChecklist;
    await save(STORE, { ...both, points: [{ ...point, name: "Reifen" }] });
    await save(STORE, {
      ...listFor("Alle"),
      points: [
        { ...point, name: "Zubehör" },
        { ...point, name: "Zähler", fieldType: "number", numberUnit: "h" },
      ],
    });
    await save(STORE, {
      ...listFor("Bagger", [], [MACHINE.product]),
      points: [
        { ...point, name: "Betriebsstunden", fieldType: "number", numberUnit: "Std." },
        { ...point, name: "zubehör" },
      ],
    });
    const departure = await pointsOf("departure");
    assert.deepEqual(names(departure.trailer), ["Zubehör", "Zähler", "Reifen"]);
    assert.deepEqual(names(departure.machine), ["Betriebsstunden", "zubehör"], "asked once");

    const shared = async () =>
      (await checklists.listInspectionChecklists(STORE)).find(({ name }) => name === "Geräte");
    const list = await shared();
    assert.deepEqual(new Set(list?.targets.categoryIds), new Set([TRAILERS, MACHINES]));
    const tireId = departure.trailer[2]?.id;
    await save(STORE, {
      name: "Geräte",
      targets: { categoryIds: [TRAILERS], productIds: [] },
      previous: list!.targets,
      points: [{ ...list!.points[0]!, name: "Reifen geprüft" }],
    });
    assert.deepEqual((await shared())?.targets.categoryIds, [TRAILERS]);
    const [changed] = (await pointsOf("departure")).trailer.slice(-1);
    assert.deepEqual([changed?.id, changed?.name], [tireId, "Reifen geprüft"]);

    await save(STORE, {
      ...listFor("Fremd", ["cat_of_another_store"]),
      points: [{ ...point, name: "X" }],
    });
    const all = await checklists.listInspectionChecklists(STORE);
    assert.ok(!all.some(({ name }) => name === "Fremd"));
  });

  test("a return records its points, the deposit and both reasons to keep a part of it", async () => {
    await checklists.saveInspectionChecklist(STORE, {
      ...listFor("Maschinen", [MACHINES]),
      points: [{ ...point, name: "Betriebsstunden", fieldType: "number", numberUnit: "Std." }],
    });
    const [hours] = (await pointsOf("return")).machine;
    assert.ok(hours);
    assert.deepEqual(await inspections.readInspectionDeposit(STORE, RESERVATION), {
      deposit: "250.00",
      isCollected: false,
    });
    await louezDb.db.insert(louezDb.payments).values({
      reservationId: RESERVATION,
      amount: "250.00",
      type: "deposit",
      method: "cash",
      status: "completed",
      paidAt: new Date(),
    });
    const item = { overallCondition: "good" as const, fieldValues: [], photos: [] };
    const { inspectionId } = await inspections.createInspection(caller, {
      reservationId: RESERVATION,
      type: "return",
      items: [
        { ...item, reservationItemId: TRAILER.line, isClean: false },
        {
          ...item,
          reservationItemId: MACHINE.line,
          isClean: true,
          fieldValues: [{ templateFieldId: hours.id, numberValue: 118, hasIssue: false }],
        },
      ],
      depositDeductions: [
        { label: "Reinigung", amount: "40.00", kind: "service" },
        { label: "Griff verbogen", amount: "45.00", kind: "damage" },
      ],
    });
    await inspections.completeInspection(caller, inspectionId, {
      hasDamage: false,
      estimatedDamageCost: null,
      staffSignature: SIGNATURE,
    });
    const stored = await louezDb.db.query.inspections.findFirst({
      where: orm.eq(louezDb.inspections.id, inspectionId),
    });
    assert.deepEqual(stored?.depositDeductions, {
      deposit: "250.00",
      isCollected: true,
      deductions: [
        { label: "Reinigung", amount: "40.00", kind: "service" },
        { label: "Griff verbogen", amount: "45.00", kind: "damage" },
      ],
    });
    assert.equal(stored?.staffSignerName, "Mia Muster");
    const [value, ...others] = await louezDb.db.select().from(louezDb.inspectionFieldValues);
    assert.equal(others.length, 0);
    assert.equal(Number(value?.numberValue), 118);
    assert.equal(value?.fieldSnapshot.name, "Betriebsstunden");

    await inspections.reopenInspection(caller, { reservationId: RESERVATION, type: "return" });
    const reopened = await louezDb.db.query.inspections.findFirst({
      where: orm.eq(louezDb.inspections.id, inspectionId),
    });
    assert.equal(reopened?.staffSignature, null, "the corrected report is signed again");
  });

  test("a reading at the counter becomes the machine's own, and never goes back", async () => {
    const { db, productUnits, products, reservationItemUnits } = louezDb;
    const unitId = "unit_checklists_00001";
    await db
      .update(products)
      .set({ assetType: "machine" })
      .where(orm.eq(products.id, MACHINE.product));
    await db.insert(productUnits).values({
      id: unitId,
      productId: MACHINE.product,
      identifier: "Rüttelplatte 1",
      assetNumber: "BAU-0001",
      serialNumber: "4711",
      meterReading: "100.0",
    });
    await db.insert(reservationItemUnits).values({
      reservationItemId: MACHINE.line,
      productUnitId: unitId,
      identifierSnapshot: "Rüttelplatte 1",
    });
    const read = async (type: "departure" | "return", numberValue: number) => {
      const { inspectionId } = await inspections.createInspection(caller, {
        reservationId: RESERVATION,
        type,
        items: [
          {
            reservationItemId: MACHINE.line,
            productUnitId: unitId,
            overallCondition: "good",
            fieldValues: [
              {
                templateFieldId: METER_POINT_ID,
                label: "Betriebsstunden",
                numberValue,
                hasIssue: false,
              },
            ],
            photos: [],
          },
        ],
      });
      await inspections.completeInspection(caller, inspectionId, {
        hasDamage: false,
        estimatedDamageCost: null,
      });
      const [unit] = await db
        .select({ reading: productUnits.meterReading })
        .from(productUnits)
        .where(orm.eq(productUnits.id, unitId));
      return unit?.reading;
    };
    assert.equal(await read("departure", 118.5), "118.5");
    assert.equal(await read("return", 12), "118.5", "a typing error does not turn it back");
    const [value] = await db.select().from(louezDb.inspectionFieldValues);
    assert.deepEqual(value?.fieldSnapshot, {
      name: "Betriebsstunden",
      fieldType: "number",
      numberUnit: "h",
      position: 0,
    });
    const [item] = await db.select().from(louezDb.inspectionItems);
    assert.equal(item?.productSnapshot.assetNumber, "BAU-0001");
    assert.equal(item?.productSnapshot.serialNumber, "4711");
  });

  test("extra kilometres are counted again from both readings, the days and the booking", async () => {
    const {
      db,
      inspections: table,
      reservations,
      reservationItems,
      reservationItemUnits,
    } = louezDb;
    const units = ["unit_checklists_car01", "unit_checklists_car02"];
    await db
      .update(louezDb.products)
      .set({ assetType: "vehicle" })
      .where(orm.eq(louezDb.products.id, TRAILER.product));
    await db
      .update(reservationItems)
      .set({
        quantity: 2,
        productSnapshot: {
          name: "Kleinwagen",
          description: null,
          images: [],
          mileageAllowance: { kmPerDay: 150, extraKmPrice: "0.25" },
        },
      })
      .where(orm.eq(reservationItems.id, TRAILER.line));
    for (const id of units) {
      await db
        .insert(louezDb.productUnits)
        .values({ id, productId: TRAILER.product, identifier: id, meterReading: "10000.0" });
      await db.insert(reservationItemUnits).values({
        reservationItemId: TRAILER.line,
        productUnitId: id,
        identifierSnapshot: id,
      });
    }
    const report = (
      type: "departure" | "return",
      readings: Array<number | null>,
      amounts: string[] = [],
    ) =>
      inspections.createInspection(caller, {
        reservationId: RESERVATION,
        type,
        items: units.map((productUnitId, index) => ({
          reservationItemId: TRAILER.line,
          productUnitId,
          overallCondition: "good",
          photos: [],
          fieldValues: [
            {
              templateFieldId: METER_POINT_ID,
              label: "Kilometerstand",
              numberValue: readings[index] ?? null,
              hasIssue: false,
            },
            {
              templateFieldId: "inspection-fuel-level",
              label: "Tankfüllung",
              numberValue: 75,
              hasIssue: false,
            },
          ],
        })),
        depositDeductions: amounts.map((amount, index) => ({
          label: "Mehrkilometer",
          amount,
          kind: "service",
          mileageOf: { reservationItemId: TRAILER.line, productUnitId: units[index]! },
        })),
      });
    await report("departure", [10_000, 20_000]);
    const fuel = (await db.select().from(louezDb.inspectionFieldValues)).filter(
      ({ templateFieldId }) => templateFieldId === "inspection-fuel-level",
    );
    assert.deepEqual(
      fuel.map(({ fieldSnapshot, numberValue }) => [
        fieldSnapshot.name,
        fieldSnapshot.numberUnit,
        Number(numberValue),
      ]),
      [
        ["Tankfüllung", "%", 75],
        ["Tankfüllung", "%", 75],
      ],
    );

    // Two days: 300 km of each car are included, whatever the other left unused.
    await assert.rejects(
      report("return", [10_420, 20_010], ["31.00"]),
      /kilometres charged are not/,
    );
    await assert.rejects(report("return", [null, 20_010], ["30.00"]), /kilometres charged are not/);
    // Extended by a day since the page was read: 450 km, and the amount is refused.
    const extend = (day: number) =>
      db
        .update(reservations)
        .set({ endDate: new Date(Date.UTC(2030, 5, day, 9)) })
        .where(orm.eq(reservations.id, RESERVATION));
    await extend(4);
    await assert.rejects(
      report("return", [10_420, 20_010], ["30.00"]),
      /kilometres charged are not/,
    );
    await extend(3);
    const { inspectionId } = await report("return", [10_420, 20_340], ["30.00", "10.00"]);
    const [stored] = await db.select().from(table).where(orm.eq(table.id, inspectionId));
    assert.deepEqual(stored?.depositDeductions?.deductions, [
      { label: "Mehrkilometer", amount: "30.00", kind: "service" },
      { label: "Mehrkilometer", amount: "10.00", kind: "service" },
    ]);
  });
});
