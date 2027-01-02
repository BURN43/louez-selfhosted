import assert from "node:assert/strict";
import * as nodeModule from "node:module";
import { after, before, describe, test } from "node:test";

import { eq } from "drizzle-orm";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";
import type { SaveExtraInput } from "@louez/validations";

// The checkout modules import Next.js-only guards and the file storage SDK.
// Plain Node is already a server, and these tests store no file.
Reflect.get(
  nodeModule,
  "registerHooks",
)({
  resolve(
    specifier: string,
    context: unknown,
    next: (specifier: string, context: unknown) => unknown,
  ) {
    return specifier === "server-only" || specifier === "@/lib/storage/files"
      ? { url: "node:module", shortCircuit: true }
      : next(specifier, context);
  },
});

const STORE = "store_extras";
const OTHER_STORE = "store_extras_other";
const START = new Date("2030-06-03T09:00:00Z");
const END = new Date("2030-06-05T09:00:00Z");

describe(
  "extras from the dashboard to the booking (database)",
  { skip: skipWithoutTestDatabase() },
  () => {
    let database: TestDatabase;
    let louezDb: typeof import("@louez/db");
    let creation: typeof import("./create-reservation");
    let extras: typeof import("@louez/api/services/extras");
    let validations: typeof import("@louez/validations");
    let loadedDb: typeof import("@louez/db");

    const ids = { trailer: "prd_trailer", plate: "prd_plate" };
    const extraIds: Record<"km100" | "km300" | "insurance" | "driver", string> = {
      km100: "",
      km300: "",
      insurance: "",
      driver: "",
    };

    const save = (input: Partial<SaveExtraInput> & { name: string }, storeId = STORE) =>
      extras.saveExtra(
        storeId,
        validations.saveExtraInputSchema.parse({
          description: "",
          price: "10",
          priceKind: "fixed",
          isActive: true,
          kind: "standard",
          chargePer: "booking",
          choiceGroup: "",
          productIds: [],
          categoryIds: [],
          includedKm: null,
          extraKmPrice: "",
          ...input,
        }),
      );

    before(async () => {
      database = await createTestDatabase("extras");
      louezDb = await import("@louez/db");
      creation = await import("./create-reservation");
      // As the app loads them: validations is no ES module.
      const load = nodeModule.createRequire(import.meta.url);
      extras = load("@louez/api/services/extras");
      validations = load("@louez/validations");
      loadedDb = load("@louez/db");

      for (const id of [STORE, OTHER_STORE]) {
        await louezDb.db.insert(louezDb.stores).values({
          id,
          userId: "owner",
          name: "Extras",
          slug: id.replaceAll("_", "-"),
          settings: {
            reservationMode: "request",
            currency: "EUR",
            advanceNoticeMinutes: 0,
            pendingBlocksAvailability: false,
          },
        });
      }
      for (const [id, name] of [
        [ids.trailer, "Trailer"],
        [ids.plate, "Plate"],
      ]) {
        await louezDb.db.insert(louezDb.products).values({
          id,
          storeId: STORE,
          name,
          price: "50.00",
          pricingMode: "day",
          basePeriodMinutes: 1440,
          quantity: 5,
        });
      }
      const mileage = {
        kind: "mileage" as const,
        choiceGroup: "Kilometres",
        productIds: [ids.trailer],
      };
      extraIds.km100 = (
        await save({ ...mileage, name: "100 km", includedKm: 100, extraKmPrice: "0,35" })
      ).id;
      extraIds.km300 = (
        await save({ ...mileage, name: "300 km", price: "25", includedKm: 300 })
      ).id;
      extraIds.insurance = (
        await save({ name: "Insurance", price: "8", priceKind: "day", chargePer: "item" })
      ).id;
      extraIds.driver = (
        await save({ name: "Driver", kind: "driver", price: "5", driverFieldLabel: "Driver name" })
      ).id;
    });

    after(async () => {
      await louezDb?.db.$client.end();
      if (loadedDb !== louezDb) await loadedDb?.db.$client.end();
      await database?.drop();
    });

    const book = (
      lines: [productId: string, quantity: number][],
      itemDetails?: Parameters<typeof creation.createReservation>[0]["itemDetails"],
    ) =>
      creation.createReservation({
        source: "online",
        storeId: STORE,
        customer: { email: "ada@extras.test", firstName: "Ada", lastName: "Lovelace" },
        items: lines.map(([productId, quantity]) => ({
          productId,
          quantity,
          startDate: START.toISOString(),
          endDate: END.toISOString(),
          // What a browser claims is never what is charged.
          unitPrice: 0.01,
          depositPerUnit: 0,
        })),
        subtotalAmount: 0.01,
        depositAmount: 0,
        totalAmount: 0.01,
        ...(itemDetails ? { itemDetails } : {}),
      });

    const reservationCount = async () =>
      (
        await louezDb.db
          .select({ id: louezDb.reservations.id })
          .from(louezDb.reservations)
          .where(eq(louezDb.reservations.storeId, STORE))
      ).length;

    test("the shop offers what fits the cart, with the units each one books", async () => {
      const offered = async (lines: [string, number][]) =>
        (
          await extras.listCartExtras(
            STORE,
            lines.map(([productId, quantity]) => ({ productId, quantity })),
          )
        ).map((extra) => [extra.name, extra.quantity]);
      assert.deepEqual((await offered([[ids.trailer, 2]])).sort(), [
        ["100 km", 1],
        ["300 km", 1],
        ["Driver", 1],
        ["Insurance", 2],
      ]);
      assert.deepEqual((await offered([[ids.plate, 1]])).sort(), [
        ["Driver", 1],
        ["Insurance", 1],
      ]);
      assert.deepEqual(await offered([]), []);
    });

    test("the booking charges the server's prices and keeps the package's terms", async () => {
      const result = await book([
        [ids.trailer, 2],
        [extraIds.km100, 1],
        [extraIds.insurance, 2],
      ]);
      assert.ok(result.ok, JSON.stringify(result));
      const lines = await louezDb.db
        .select()
        .from(louezDb.reservationItems)
        .where(eq(louezDb.reservationItems.reservationId, result.reservationId));
      const line = (productId: string) => lines.find((item) => item.productId === productId);
      assert.equal(line(ids.trailer)?.totalPrice, "200.00");
      assert.equal(line(extraIds.km100)?.totalPrice, "10.00");
      assert.equal(line(extraIds.insurance)?.totalPrice, "32.00");
      assert.deepEqual(line(extraIds.km100)?.productSnapshot.mileage, {
        includedKm: 100,
        extraKmPrice: "0.35",
      });
    });

    test("a cart that breaks an extra's rules is refused, and writes nothing", async () => {
      const before = await reservationCount();
      for (const lines of [
        // Alone, for another product, twice per booking, for one of two items,
        // two choices of one group.
        [[extraIds.insurance, 1]],
        [
          [ids.plate, 1],
          [extraIds.km100, 1],
        ],
        [
          [ids.trailer, 1],
          [extraIds.km100, 2],
        ],
        [
          [ids.trailer, 2],
          [extraIds.insurance, 1],
        ],
        [
          [ids.trailer, 1],
          [extraIds.km100, 1],
          [extraIds.km300, 1],
        ],
      ] as [string, number][][]) {
        const result = await book(lines);
        assert.ok(!result.ok);
        assert.equal(result.error, "errors.extraNotAvailable");
      }
      assert.equal(await reservationCount(), before);
    });

    test("an additional driver is booked with a name only", async () => {
      const lines: [string, number][] = [
        [ids.trailer, 1],
        [extraIds.driver, 1],
      ];
      assert.equal((await book(lines)).ok, false);

      const [field] = await louezDb.db
        .select()
        .from(louezDb.customerFieldDefinitions)
        .where(eq(louezDb.customerFieldDefinitions.storeId, STORE));
      assert.equal(field.label, "Driver name");
      const result = await book(lines, [
        { lineIndex: 1, units: [{ values: { [field.id]: "Grace Hopper" } }] },
      ]);
      assert.ok(result.ok, JSON.stringify(result));
      const details = await louezDb.db
        .select({ values: louezDb.reservationItemDetails.values })
        .from(louezDb.reservationItemDetails);
      assert.deepEqual(
        details.map((detail) => Object.values(detail.values)),
        [["Grace Hopper"]],
      );
    });

    test("an extra switched off is neither offered nor booked, and another store cannot touch it", async () => {
      const { id } = await save({ name: "Straps" });
      await assert.rejects(save({ id, name: "Mine now" }, OTHER_STORE));
      await assert.rejects(save({ name: "Foreign", productIds: [ids.trailer] }, OTHER_STORE));
      await save({ id, name: "Straps", isActive: false });
      const offered = await extras.listCartExtras(STORE, [{ productId: ids.trailer, quantity: 1 }]);
      assert.ok(!offered.some((extra) => extra.id === id));
      assert.equal(
        (
          await book([
            [ids.trailer, 1],
            [id, 1],
          ])
        ).ok,
        false,
      );
      const listed = (await extras.listExtras(STORE)).find((extra) => extra.id === id);
      assert.equal(listed?.isActive, false);
    });
  },
);
