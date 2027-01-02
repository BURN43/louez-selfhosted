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

// A problem on a rented item: what it records, and how it takes the item out of the offer and back.

const STORE = "store_incidents_00001";
const OTHER_STORE = "store_incidents_00002";
const USER = "user_incidents_000001";
const CUSTOMER = "cus_incidents_0000001";
const RESERVATION = "res_incidents_0000001";
const LATER = "res_incidents_0000002";
const STOCKED = { product: "prod_incident_stocked", line: "line_incident_stocked" };
const TRACKED = { product: "prod_incident_tracked", line: "line_incident_tracked" };
const UNIT = "unit_incident_0000001";

describe("reservation incidents (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let orm: typeof import("drizzle-orm");
  let incidents: typeof import("./reservation-incidents");

  before(async () => {
    database = await createTestDatabase("api_reservation_incidents");
    louezDb = await import("@louez/db");
    orm = await import("drizzle-orm");
    incidents = await import("./reservation-incidents");
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  const changed: string[] = [];
  const actor = (storeId = STORE) =>
    ({
      storeId,
      userId: USER,
      transport: "session",
      store: { id: storeId, name: "Verleih", slug: "incidents", ownerUserId: USER, settings: null },
      afterCommit: (event: { type: string; productId?: string }) => {
        changed.push(event.productId ?? event.type);
      },
    }) as unknown as Parameters<typeof incidents.createIncident>[0];
  const storage = { url: async (key: string) => `/files/${key}` };

  const theft = {
    reservationId: RESERVATION,
    reservationItemId: STOCKED.line,
    productUnitId: null,
    kind: "theft" as const,
    occurredAt: new Date("2030-01-10T06:30:00.000Z"),
    place: "Beispielstraße",
    description: "Morgens nicht mehr da.",
    isWholeItem: null,
    usability: null,
    othersInvolved: null,
    policeStation: null,
    policeReference: null,
    photos: [{ key: "anzeige.webp" }],
    rentDecision: "ended" as const,
    rentReduction: "40.00",
    depositDecision: "held" as const,
    isBlocked: true,
  };

  const stockOf = async (id: string) =>
    (
      await louezDb.db.query.products.findFirst({
        where: orm.eq(louezDb.products.id, id),
        columns: { quantity: true },
      })
    )?.quantity;
  const downtimes = () => louezDb.db.select().from(louezDb.productUnitDowntimes);
  const only = async () => {
    const [incident, ...others] = await incidents.listReservationIncidents(STORE, RESERVATION);
    assert.ok(incident);
    assert.equal(others.length, 0);
    return incident;
  };

  beforeEach(async () => {
    const { db } = louezDb;
    changed.length = 0;
    for (const table of [
      louezDb.reservationIncidents,
      louezDb.productUnitEvents,
      louezDb.productUnitDowntimes,
      louezDb.reservationItemUnits,
      louezDb.reservationItems,
      louezDb.reservations,
      louezDb.productUnits,
      louezDb.products,
      louezDb.customers,
      louezDb.stores,
    ]) {
      await db.delete(table);
    }
    await db
      .insert(louezDb.stores)
      .values({ id: STORE, userId: USER, name: "Verleih", slug: "incidents" });
    await db.insert(louezDb.customers).values({
      id: CUSTOMER,
      storeId: STORE,
      email: "renter@example.test",
      firstName: "Jonas",
      lastName: "Beispiel",
    });
    for (const [id, status, from, to] of [
      [RESERVATION, "ongoing", "2030-01-08T09:00:00.000Z", "2030-01-11T09:00:00.000Z"],
      [LATER, "confirmed", "2030-01-15T09:00:00.000Z", "2030-01-17T09:00:00.000Z"],
    ] as const) {
      await db.insert(louezDb.reservations).values({
        id,
        storeId: STORE,
        customerId: CUSTOMER,
        number: id.slice(-4),
        status,
        startDate: new Date(from),
        endDate: new Date(to),
        subtotalAmount: "120.00",
        depositAmount: "0.00",
        totalAmount: "120.00",
      });
    }
    for (const [ids, trackUnits] of [
      [STOCKED, false],
      [TRACKED, true],
    ] as const) {
      await db.insert(louezDb.products).values({
        id: ids.product,
        storeId: STORE,
        name: "Artikel",
        price: "40.00",
        pricingMode: "day",
        quantity: 1,
        trackUnits,
      });
    }
    const line = {
      quantity: 1,
      unitPrice: "40.00",
      depositPerUnit: "0.00",
      totalPrice: "120.00",
      productSnapshot: { name: "Autohänger", description: null, images: [] },
    };
    await db.insert(louezDb.reservationItems).values([
      { ...line, id: STOCKED.line, reservationId: RESERVATION, productId: STOCKED.product },
      { ...line, id: TRACKED.line, reservationId: RESERVATION, productId: TRACKED.product },
      { ...line, id: "line_incident_later_1", reservationId: LATER, productId: STOCKED.product },
    ]);
    await db.insert(louezDb.productUnits).values({
      id: UNIT,
      productId: TRACKED.product,
      identifier: "A1",
    });
    await db.insert(louezDb.reservationItemUnits).values({
      reservationItemId: TRACKED.line,
      productUnitId: UNIT,
      identifierSnapshot: "A1",
    });
  });

  test("a stolen item leaves the stock, and comes back once", async () => {
    await incidents.createIncident(actor(), storage, theft);
    const incident = await only();
    assert.equal(await stockOf(STOCKED.product), 0);
    assert.equal(incident.blockKind, "stock");
    assert.equal(incident.itemName, "Autohänger");
    assert.deepEqual(incident.photos, [
      {
        key: `${STORE}/inspections/anzeige.webp`,
        url: `/files/${STORE}/inspections/anzeige.webp`,
      },
    ]);
    assert.deepEqual(changed, [STOCKED.product]);

    await Promise.all([
      incidents.releaseIncident(actor(), incident.id),
      incidents.releaseIncident(actor(), incident.id),
    ]);
    assert.equal(await stockOf(STOCKED.product), 1);
    assert.ok((await only()).releasedAt);
  });

  test("an item told apart is blocked by its unit's downtime, and freed again", async () => {
    await incidents.createIncident(actor(), storage, {
      ...theft,
      kind: "defect",
      usability: "unusable",
      reservationItemId: TRACKED.line,
      productUnitId: UNIT,
    });
    const incident = await only();
    assert.equal(incident.itemName, "Autohänger, A1");
    const [downtime] = await downtimes();
    assert.equal(downtime?.id, incident.downtimeId);
    assert.equal(downtime?.reason, "repair");
    assert.equal(downtime?.endsAt, null);
    assert.equal(await stockOf(TRACKED.product), 1);
    await incidents.releaseIncident(actor(), incident.id);
    assert.ok((await downtimes())[0]?.endsAt);
  });

  test("a unit never noted on the reservation is named with the problem", async () => {
    await louezDb.db.delete(louezDb.reservationItemUnits);
    const lines = await incidents.listIncidentLines(STORE, RESERVATION);
    assert.deepEqual(
      lines.map(({ productUnitId }) => productUnitId).toSorted(),
      [UNIT, null].toSorted(),
    );
    await incidents.createIncident(actor(), storage, {
      ...theft,
      reservationItemId: TRACKED.line,
      productUnitId: UNIT,
    });
    assert.equal((await only()).blockKind, "unit");
  });

  test("without blocking, the offer stays as it is", async () => {
    await incidents.createIncident(actor(), storage, { ...theft, isBlocked: false });
    assert.equal(await stockOf(STOCKED.product), 1);
    const incident = await only();
    await incidents.releaseIncident(actor(), incident.id);
    assert.equal(await stockOf(STOCKED.product), 1);
  });

  test("the police's reference is added later, then the matter closed", async () => {
    const { incidentId } = await incidents.createIncident(actor(), storage, theft);
    await incidents.updateIncident(STORE, { incidentId, policeReference: "123/30" });
    await incidents.updateIncident(STORE, { incidentId, isClosed: true });
    const incident = await only();
    assert.equal(incident.policeReference, "123/30");
    assert.ok(incident.closedAt);
    await incidents.updateIncident(STORE, { incidentId, isClosed: false });
    assert.equal((await only()).closedAt, null);
  });

  test("the later booking left without the item is named", async () => {
    const line = { productId: STOCKED.product, productUnitId: null };
    const [booking, ...others] = await incidents.listLaterBookings(STORE, RESERVATION, line);
    assert.equal(others.length, 0);
    assert.equal(booking?.reservationId, LATER);
    assert.equal(booking?.customerName, "Jonas Beispiel");
    await louezDb.db
      .update(louezDb.products)
      .set({ quantity: 2 })
      .where(orm.eq(louezDb.products.id, STOCKED.product));
    assert.deepEqual(await incidents.listLaterBookings(STORE, RESERVATION, line), []);
  });

  test("another store neither reports on the reservation nor changes its problems", async () => {
    await assert.rejects(incidents.createIncident(actor(OTHER_STORE), storage, theft));
    const { incidentId } = await incidents.createIncident(actor(), storage, theft);
    await assert.rejects(incidents.updateIncident(OTHER_STORE, { incidentId, isClosed: true }));
    await assert.rejects(incidents.releaseIncident(actor(OTHER_STORE), incidentId));
    assert.equal(await stockOf(STOCKED.product), 0);
  });
});
