import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { after, before, describe, test } from "node:test";

import type { DueUnitCheck } from "@louez/api/services";
import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

Reflect.get(
  nodeModule,
  "registerHooks",
)({
  resolve(
    specifier: string,
    context: unknown,
    next: (specifier: string, context: unknown) => unknown,
  ) {
    return specifier === "server-only"
      ? { url: "node:module", shortCircuit: true }
      : next(specifier, context);
  },
});

describe("unit check reminders", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let schema: typeof import("@louez/db");
  let reminders: typeof import("./unit-checks");

  before(async () => {
    database = await createTestDatabase("unit_checks");
    schema = await import("@louez/db");
    reminders = await import("./unit-checks");
    const { db, products, productUnits, stores, users } = schema;
    await db.insert(users).values({ id: "owner", email: "owner@example.test" });
    await db.insert(stores).values({
      id: "store-a",
      userId: "owner",
      name: "Trailers",
      slug: "trailers",
      settings: {
        reservationMode: "request",
        advanceNoticeMinutes: 0,
        timezone: "Europe/Berlin",
      },
    });
    await db.insert(products).values({
      id: "trailer",
      storeId: "store-a",
      name: "Trailer",
      price: "10",
      pricingMode: "day",
      assetType: "trailer",
    });
    await db.insert(productUnits).values([
      {
        id: "unit-1",
        productId: "trailer",
        identifier: "1",
        assetNumber: "ANH-0001",
        huUntil: "2027-03-31",
        inspectionUntil: "2027-03-31",
      },
      { id: "unit-2", productId: "trailer", identifier: "2", huUntil: "2027-09-30" },
    ]);
  });

  after(async () => {
    await schema?.db.$client.end();
    await database?.drop();
  });

  test("a store is told once at 30 days, at 7 days and once it has run out, in its morning", async () => {
    const told: Array<[string, string[]]> = [];
    const dispatch = async (storeId: string, checks: DueUnitCheck[]) => {
      told.push([storeId, checks.map(({ unitId, kind, stage }) => `${unitId}:${kind}:${stage}`)]);
    };
    const runAt = async (now: string, send = dispatch) => {
      told.length = 0;
      const result = await reminders.processUnitCheckReminders(new Date(now), send);
      return { told: [...told], errors: result.errors.length };
    };
    const both = (stage: string) => [
      ["store-a", [`unit-1:hu:${stage}`, `unit-1:inspection:${stage}`]],
    ];

    assert.deepEqual((await runAt("2027-02-28T10:00:00Z")).told, []);
    // 30 days before, and still night in the store.
    assert.deepEqual((await runAt("2027-03-01T03:20:00Z")).told, []);
    // A message that does not go is sent again at the next run.
    const failed = await runAt("2027-03-01T10:20:00Z", async () => {
      throw new Error("mail is down");
    });
    assert.equal(failed.errors, 1);
    // Two runs at once tell it once.
    told.length = 0;
    const now = new Date("2027-03-01T11:20:00Z");
    await Promise.all([
      reminders.processUnitCheckReminders(now, dispatch),
      reminders.processUnitCheckReminders(now, dispatch),
    ]);
    assert.deepEqual(told.flatMap(([, checks]) => checks).sort(), both("due_30")[0][1]);

    assert.deepEqual((await runAt("2027-03-10T10:20:00Z")).told, []);
    assert.deepEqual((await runAt("2027-03-24T10:20:00Z")).told, both("due_7"));
    // The last valid day itself is not expired.
    assert.deepEqual((await runAt("2027-03-31T10:20:00Z")).told, []);
    assert.deepEqual((await runAt("2027-04-01T10:20:00Z")).told, both("expired"));
    assert.deepEqual((await runAt("2027-04-02T10:20:00Z")).told, []);
  });
});
