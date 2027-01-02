import {
  customers,
  db,
  lockProductRows,
  productUnitDowntimes,
  productUnits,
  products,
  reservationIncidents,
  reservationItemUnits,
  reservationItems,
  reservations,
  shareStoreRow,
  type Transaction,
} from "@louez/db";
import type { CreateIncidentInput, UpdateIncidentInput } from "@louez/validations";
import { and, asc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { nanoid } from "nanoid";

import { incidentErrors } from "../contracts/incidents";
import type { StoragePort } from "../platform/ports";
import { closeDowntime, declareDowntime, deleteDowntime } from "./product-units";
import { emit, eventStore, type ProductActor } from "./products";

/**
 * A problem with a rented item: a theft, a loss, a defect or an accident. It
 * is a note on the reservation, which pays nothing out and changes no amount.
 * It may take the item out of the offer: its unit with a downtime, or one
 * less in stock where the units are not told apart.
 */

export type ReservationIncident = typeof reservationIncidents.$inferSelect;

export const listReservationIncidents = (storeId: string, reservationId: string) =>
  db
    .select()
    .from(reservationIncidents)
    .where(
      and(
        eq(reservationIncidents.storeId, storeId),
        eq(reservationIncidents.reservationId, reservationId),
      ),
    )
    .orderBy(asc(reservationIncidents.createdAt), asc(reservationIncidents.id));

/** One item of the reservation a problem can be about. */
export interface IncidentLine {
  reservationItemId: string;
  productUnitId: string | null;
  productId: string | null;
  name: string;
  identifier: string | null;
  images: string[];
  /** The rent of one of them, for the whole rental. */
  rent: number;
}

/**
 * The reservation's items, a line for each unit it was given. Where the units
 * are told apart but none was noted on the reservation, each one it can be is
 * a line: the member says which.
 */
export async function listIncidentLines(
  storeId: string,
  reservationId: string,
): Promise<IncidentLine[]> {
  const rows = await db
    .select({
      reservationItemId: reservationItems.id,
      productId: reservationItems.productId,
      snapshot: reservationItems.productSnapshot,
      quantity: reservationItems.quantity,
      totalPrice: reservationItems.totalPrice,
      trackUnits: products.trackUnits,
      productUnitId: productUnits.id,
      identifier: productUnits.identifier,
    })
    .from(reservationItems)
    .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
    .leftJoin(products, eq(products.id, reservationItems.productId))
    .leftJoin(reservationItemUnits, eq(reservationItemUnits.reservationItemId, reservationItems.id))
    .leftJoin(productUnits, eq(productUnits.id, reservationItemUnits.productUnitId))
    .where(and(eq(reservations.id, reservationId), eq(reservations.storeId, storeId)))
    .orderBy(
      asc(reservationItems.createdAt),
      asc(reservationItems.id),
      asc(productUnits.identifier),
    );
  const withoutUnit = rows.flatMap(({ trackUnits, productUnitId, productId }) =>
    trackUnits && !productUnitId && productId ? [productId] : [],
  );
  const units = withoutUnit.length
    ? await db
        .select({
          id: productUnits.id,
          productId: productUnits.productId,
          identifier: productUnits.identifier,
        })
        .from(productUnits)
        .where(
          and(
            inArray(productUnits.productId, withoutUnit),
            eq(productUnits.lifecycleStatus, "active"),
          ),
        )
        .orderBy(asc(productUnits.identifier))
    : [];

  return rows.flatMap(({ snapshot, quantity, totalPrice, trackUnits, ...row }) => {
    const line = {
      ...row,
      name: snapshot.name,
      images: snapshot.images ?? [],
      rent: Number(totalPrice) / Math.max(1, quantity),
    };
    const candidates =
      trackUnits && !row.productUnitId
        ? units.filter(({ productId }) => productId === row.productId)
        : [];
    return candidates.length > 0
      ? candidates.map((unit) => ({
          ...line,
          productUnitId: unit.id,
          identifier: unit.identifier,
        }))
      : [line];
  });
}

/** A later booking that counts on the item. */
export interface LaterBooking {
  reservationId: string;
  customerName: string;
  startDate: Date;
  endDate: Date;
}

/** The store's later bookings left without the item once it is out of the offer. */
export async function listLaterBookings(
  storeId: string,
  reservationId: string,
  line: Pick<IncidentLine, "productId" | "productUnitId">,
): Promise<LaterBooking[]> {
  if (!line.productId) return [];
  const rows = await db
    .select({
      reservationId: reservations.id,
      firstName: customers.firstName,
      lastName: customers.lastName,
      startDate: reservations.startDate,
      endDate: reservations.endDate,
      quantity: reservationItems.quantity,
      stock: products.quantity,
      productUnitId: reservationItemUnits.productUnitId,
    })
    .from(reservationItems)
    .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
    .innerJoin(products, eq(products.id, reservationItems.productId))
    .leftJoin(customers, eq(customers.id, reservations.customerId))
    .leftJoin(
      reservationItemUnits,
      line.productUnitId
        ? and(
            eq(reservationItemUnits.reservationItemId, reservationItems.id),
            eq(reservationItemUnits.productUnitId, line.productUnitId),
          )
        : sql`FALSE`,
    )
    .where(
      and(
        eq(reservations.storeId, storeId),
        eq(reservationItems.productId, line.productId),
        ne(reservations.id, reservationId),
        inArray(reservations.status, ["pending", "confirmed"]),
        gt(reservations.startDate, new Date()),
      ),
    )
    .orderBy(asc(reservations.startDate));
  const affected = rows.filter((row) =>
    line.productUnitId
      ? row.productUnitId === line.productUnitId
      : rows
          .filter((other) => other.startDate < row.endDate && other.endDate > row.startDate)
          .reduce((sum, { quantity }) => sum + quantity, 0) >
        row.stock - 1,
  );
  return affected.map(({ firstName, lastName, ...row }) => ({
    reservationId: row.reservationId,
    customerName: [firstName, lastName].filter(Boolean).join(" "),
    startDate: row.startDate,
    endDate: row.endDate,
  }));
}

const unitsChanged = (actor: ProductActor, productId: string) =>
  emit(actor, { type: "product.units.changed", store: eventStore(actor), productId });

/** Takes one off the stock, or puts it back. False when the units are counted one by one, or none is left. */
async function changeStock(tx: Transaction, storeId: string, productId: string, by: 1 | -1) {
  await lockProductRows(tx, storeId, [productId]);
  const [result] = await tx
    .update(products)
    .set({ quantity: sql`${products.quantity} + ${by}`, updatedAt: new Date() })
    .where(
      and(
        eq(products.id, productId),
        eq(products.storeId, storeId),
        eq(products.trackUnits, false),
        by < 0 ? gt(products.quantity, 0) : undefined,
      ),
    );
  return result.affectedRows > 0;
}

export async function createIncident(
  actor: ProductActor,
  storage: Pick<StoragePort, "url">,
  input: CreateIncidentInput,
): Promise<{ incidentId: string }> {
  const { storeId } = actor;
  const line = (await listIncidentLines(storeId, input.reservationId)).find(
    (candidate) =>
      candidate.reservationItemId === input.reservationItemId &&
      candidate.productUnitId === input.productUnitId,
  );
  if (!line) throw incidentErrors.itemNotFound(input.reservationItemId);
  const itemName = [line.name, line.identifier].filter(Boolean).join(", ").slice(0, 255);
  const photos = await Promise.all(
    input.photos.map(async (photo) => {
      const key = `${storeId}/inspections/${photo.key}`;
      return { key, url: await storage.url(key) };
    }),
  );

  const downtimeId =
    input.isBlocked && line.productUnitId
      ? (
          await declareDowntime(actor, {
            unitId: line.productUnitId,
            reason: input.kind === "defect" || input.kind === "accident" ? "repair" : "other",
            // In whole seconds, as the column keeps them, and past: it can be lifted at once.
            startsAt: new Date(Math.floor(Date.now() / 1000) * 1000 - 1000),
            endsAt: null,
            note: input.description.slice(0, 500),
            excludeReservationItemIds: [],
          })
        ).downtimeId
      : null;

  const incidentId = nanoid();
  const { isBlocked, reservationId, reservationItemId, productUnitId, ...facts } = input;
  let isOutOfStock = false;
  try {
    await db.transaction(async (tx) => {
      // Before the photos are recorded: a deletion of the same files waits, or came first.
      await shareStoreRow(tx, storeId);
      isOutOfStock =
        isBlocked &&
        downtimeId === null &&
        line.productId !== null &&
        (await changeStock(tx, storeId, line.productId, -1));
      await tx.insert(reservationIncidents).values({
        ...facts,
        id: incidentId,
        storeId,
        reservationId,
        reservationItemId,
        productId: line.productId,
        productUnitId,
        itemName,
        photos,
        blockKind: downtimeId ? "unit" : isOutOfStock ? "stock" : null,
        downtimeId,
        createdByUserId: actor.userId,
      });
    });
  } catch (error) {
    if (downtimeId) await deleteDowntime(actor, downtimeId).catch(() => undefined);
    throw error;
  }
  if (isOutOfStock && line.productId) unitsChanged(actor, line.productId);
  return { incidentId };
}

async function lockIncident(tx: Transaction, storeId: string, incidentId: string) {
  const [incident] = await tx
    .select()
    .from(reservationIncidents)
    .where(and(eq(reservationIncidents.id, incidentId), eq(reservationIncidents.storeId, storeId)))
    .for("update");
  if (!incident) throw incidentErrors.notFound(incidentId);
  return incident;
}

/** Adds what the police gave, or closes the matter. A field left out stays as it is. */
export async function updateIncident(
  storeId: string,
  { incidentId, isClosed, ...police }: UpdateIncidentInput,
): Promise<void> {
  await db.transaction(async (tx) => {
    const incident = await lockIncident(tx, storeId, incidentId);
    await tx
      .update(reservationIncidents)
      .set({
        ...police,
        ...(isClosed === undefined
          ? {}
          : { closedAt: isClosed ? (incident.closedAt ?? new Date()) : null }),
        updatedAt: new Date(),
      })
      .where(eq(reservationIncidents.id, incidentId));
  });
}

/** Puts the item back in the offer, once. */
export async function releaseIncident(actor: ProductActor, incidentId: string): Promise<void> {
  const { storeId } = actor;
  const released = await db.transaction(async (tx) => {
    const incident = await lockIncident(tx, storeId, incidentId);
    if (!incident.blockKind || incident.releasedAt) return null;
    if (incident.blockKind === "stock" && incident.productId) {
      await changeStock(tx, storeId, incident.productId, 1);
    }
    await tx
      .update(reservationIncidents)
      .set({ releasedAt: new Date(), updatedAt: new Date() })
      .where(eq(reservationIncidents.id, incidentId));
    return incident;
  });
  if (!released) return;
  if (released.downtimeId) {
    // The team may have lifted it on the unit's own page already.
    const [open] = await db
      .select({ id: productUnitDowntimes.id })
      .from(productUnitDowntimes)
      .where(
        and(
          eq(productUnitDowntimes.id, released.downtimeId),
          sql`(${productUnitDowntimes.endsAt} IS NULL OR ${productUnitDowntimes.endsAt} > NOW())`,
        ),
      );
    if (open) await closeDowntime(actor, { downtimeId: open.id, endsAt: undefined });
  } else if (released.productId) {
    unitsChanged(actor, released.productId);
  }
}
