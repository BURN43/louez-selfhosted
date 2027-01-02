import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, afterEach, before, describe, mock, test } from "node:test";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// tsx loads this package as CommonJS, whose `export *` names ESM cannot see.
const utils: Record<string, unknown> = createRequire(import.meta.url)("@louez/utils");
mock.module("@louez/utils", { namedExports: utils });

// The storefront's and the API's random numbers: two bookings that draw the same one
// at the same moment end with two numbers, and only that collision draws again.

const STORE = "store_numbers";

describe("random reservation numbers (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let orm: typeof import("drizzle-orm");
  let service: typeof import("./reservation-number");
  let counter = 0;

  before(async () => {
    database = await createTestDatabase("api_reservation_number");
    louezDb = await import("@louez/db");
    orm = await import("drizzle-orm");
    service = await import("./reservation-number");
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  afterEach(() => mock.restoreAll());

  /** Makes the next draws fall on these values, then random again. */
  const draw = (...values: number[]) => {
    const random = crypto.getRandomValues.bind(crypto);
    mock.method(crypto, "getRandomValues", (array: Uint32Array) => {
      const next = array instanceof Uint32Array && array.length === 1 ? values.shift() : undefined;
      if (next === undefined) return random(array);
      array[0] = next;
      return array;
    });
  };

  const values = (patch: { storeId?: string } = {}) => ({
    id: `res_number_${++counter}`,
    storeId: STORE,
    customerId: "cus_numbers",
    status: "pending" as const,
    startDate: new Date("2031-03-01T09:00:00Z"),
    endDate: new Date("2031-03-02T09:00:00Z"),
    subtotalAmount: "0.00",
    depositAmount: "0.00",
    totalAmount: "0.00",
    ...patch,
  });

  const storedNumbers = async () =>
    (
      await louezDb.db
        .select({ number: louezDb.reservations.number })
        .from(louezDb.reservations)
        .where(orm.eq(louezDb.reservations.storeId, STORE))
    ).map((row) => row.number);

  test("a number another booking is taking at this moment is drawn again", async () => {
    draw(1234, 1234, 5678);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let inserted = () => {};
    const firstInserted = new Promise<void>((resolve) => (inserted = resolve));

    const first = louezDb.db.transaction(async (tx) => {
      const { number } = await service.insertNumberedReservation(tx, values(), "UTC");
      inserted();
      await held;
      return number;
    });
    await firstInserted;
    // It cannot see the first one's number, and waits for it on the index.
    const second = louezDb.db.transaction(async (tx) => {
      const { number } = await service.insertNumberedReservation(tx, values(), "UTC");
      return number;
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    release();

    const numbers = await Promise.all([first, second]);
    assert.match(numbers[0], /-1234$/);
    assert.match(numbers[1], /-5678$/);
    assert.deepEqual((await storedNumbers()).sort(), [...numbers].sort());
  });

  test("another store gives the same number", async () => {
    draw(1234);
    const number = await louezDb.db.transaction(
      async (tx) =>
        (await service.insertNumberedReservation(tx, values({ storeId: "store_other" }), "UTC"))
          .number,
    );
    assert.match(number, /-1234$/);
  });

  test("a duplicate of another key is the caller's: nothing is drawn again", async () => {
    const taken = values();
    await louezDb.db.transaction((tx) => service.insertNumberedReservation(tx, taken, "UTC"));
    const before = (await storedNumbers()).length;
    await assert.rejects(
      louezDb.db.transaction((tx) => service.insertNumberedReservation(tx, taken, "UTC")),
      (error) => louezDb.isDuplicateKeyError(error, "PRIMARY"),
    );
    assert.equal((await storedNumbers()).length, before);
  });
});
