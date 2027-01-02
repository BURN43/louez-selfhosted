import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// The archive takes a closed reservation out of the dashboard's daily list and
// its planning, never out of the store's records: the reservations and
// payments exports hold an archived reservation and its money as they hold any
// other.

const STORE = "store_export_archive";
const OTHER_STORE = "store_export_other";
const CUSTOMER = "cus_export_archive";
const CREATED_AT = new Date("2030-06-01T09:00:00.000Z");
const RANGE = {
  startDate: new Date("2030-01-01T00:00:00.000Z"),
  endDate: new Date("2030-12-31T23:59:59.000Z"),
};

describe("exports of archived reservations (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let exports: typeof import("./queries");

  before(async () => {
    database = await createTestDatabase("export_archive");
    louezDb = await import("@louez/db");
    exports = await import("./queries");
    await louezDb.db.insert(louezDb.customers).values({
      id: CUSTOMER,
      storeId: STORE,
      email: "renter@example.test",
      firstName: "Renter",
      lastName: "Test",
    });
    for (const [id, archivedAt] of [
      ["res_exp_archived", new Date("2030-07-01T10:00:00.000Z")],
      ["res_exp_active", null],
    ] as const) {
      await louezDb.db.insert(louezDb.reservations).values({
        id,
        storeId: STORE,
        customerId: CUSTOMER,
        number: id,
        status: "completed",
        startDate: CREATED_AT,
        endDate: new Date("2030-06-03T09:00:00.000Z"),
        subtotalAmount: "70.00",
        depositAmount: "0.00",
        totalAmount: "70.00",
        archivedAt,
        createdAt: CREATED_AT,
      });
      await louezDb.db.insert(louezDb.payments).values({
        id: `pay_${id.slice(4)}`,
        reservationId: id,
        amount: "70.00",
        type: "rental",
        method: "cash",
        status: "completed",
        currency: "EUR",
        paidAt: CREATED_AT,
        createdAt: CREATED_AT,
      });
    }
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  test("the reservations export holds the archived reservation", async () => {
    const data = await exports.queryExportData(STORE, {
      type: "reservations",
      format: "json",
      ...RANGE,
    });
    assert.deepEqual(data.json.map((row) => row.id).sort(), ["res_exp_active", "res_exp_archived"]);
    assert.equal(data.rows.length, 2);
  });

  test("the payments export holds its payment", async () => {
    const data = await exports.queryExportData(STORE, {
      type: "payments",
      format: "json",
      ...RANGE,
    });
    assert.deepEqual(data.json.map((row) => row.paymentId).sort(), [
      "pay_exp_active",
      "pay_exp_archived",
    ]);
  });

  test("the service requests export holds the store's requests of the period, with what was asked", async () => {
    const request = (id: string, more: object = {}) => ({
      id,
      storeId: STORE,
      number: id,
      submissionKey: id,
      services: [
        { id: "a", name: "Garden" },
        { id: "b", name: "Winter" },
      ],
      message: "Hedge, 20 m",
      urgency: "date" as const,
      wishedDate: "2030-06-20",
      name: "Erika Beispiel",
      phone: "0100 000000",
      postalCode: "12345",
      city: "Musterstadt",
      photos: [`${STORE}/service-requests/${id}/1.jpg`],
      createdAt: CREATED_AT,
      ...more,
    });
    await louezDb.db.insert(louezDb.users).values({ id: "user_export", email: "x@example.test" });
    await louezDb.db.insert(louezDb.stores).values(
      [STORE, OTHER_STORE].map((id) => ({
        id,
        userId: "user_export",
        name: id,
        slug: id.replaceAll("_", "-"),
      })),
    );
    await louezDb.db
      .insert(louezDb.serviceRequests)
      .values([
        request("2030-0001", { status: "done", doneAt: CREATED_AT, note: "Called" }),
        request("2029-0001", { createdAt: new Date("2029-06-01T09:00:00.000Z") }),
        request("2030-0002", { storeId: OTHER_STORE }),
      ]);
    const data = await exports.queryExportData(STORE, {
      type: "service_requests",
      format: "csv",
      ...RANGE,
    });
    assert.equal(data.rows.length, 1);
    assert.deepEqual(
      Object.fromEntries(data.headers.map((header, index) => [header, data.rows[0]?.[index]])),
      {
        "Request #": "A-2030-0001",
        Status: "done",
        Services: "Garden, Winter",
        Description: "Hedge, 20 m",
        Urgency: "date",
        "Wished Date": "2030-06-20",
        Name: "Erika Beispiel",
        Phone: "0100 000000",
        Email: "",
        "Postal Code": "12345",
        City: "Musterstadt",
        Street: "",
        Notes: "Called",
        "Created At": CREATED_AT.toISOString(),
      },
    );
  });
});
