import "server-only";

import { cache } from "react";

import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm";

import {
  customers,
  db,
  excludeTestReservations,
  productUnits,
  products,
  reservationItemUnits,
  reservationItems,
  reservations,
} from "@louez/db";
import { shiftIsoDate, toStoreDate, UNIT_CHECK_NOTICE_DAYS, unitChecksOf } from "@louez/utils";

import { env } from "@/env";

/** More than a list is read for: past it, the search narrows. */
export const UNIT_LIST_LIMIT = 300;

const UNIT_COLUMNS = {
  id: productUnits.id,
  productId: products.id,
  productName: products.name,
  assetType: products.assetType,
  identifier: productUnits.identifier,
  assetNumber: productUnits.assetNumber,
  lifecycleStatus: productUnits.lifecycleStatus,
  storageLocation: productUnits.storageLocation,
  licensePlate: productUnits.licensePlate,
  vin: productUnits.vin,
  serialNumber: productUnits.serialNumber,
  huUntil: productUnits.huUntil,
  inspectionUntil: productUnits.inspectionUntil,
  meterReading: productUnits.meterReading,
  notes: productUnits.notes,
  purchasePrice: productUnits.purchasePrice,
  purchasedAt: productUnits.purchasedAt,
};

const containing = (term: string) => `%${term.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;

/** The store's units in service, by number: those the search, the product and the due dates keep. */
export const getUnitList = async (
  store: { id: string; timezone: string | null | undefined },
  filters: { search?: string; productId?: string; due?: boolean },
) => {
  const pattern = filters.search ? containing(filters.search) : null;
  const limit = shiftIsoDate(toStoreDate(new Date(), store.timezone), UNIT_CHECK_NOTICE_DAYS);
  const units = await db
    .select(UNIT_COLUMNS)
    .from(productUnits)
    .innerJoin(products, eq(products.id, productUnits.productId))
    .where(
      and(
        eq(products.storeId, store.id),
        eq(productUnits.lifecycleStatus, "active"),
        filters.productId ? eq(products.id, filters.productId) : undefined,
        pattern
          ? or(
              like(productUnits.assetNumber, pattern),
              like(productUnits.identifier, pattern),
              like(products.name, pattern),
              like(productUnits.storageLocation, pattern),
              like(productUnits.licensePlate, pattern),
              like(productUnits.vin, pattern),
              like(productUnits.serialNumber, pattern),
            )
          : undefined,
        filters.due
          ? or(
              sql`${productUnits.huUntil} <= ${limit}`,
              sql`${productUnits.inspectionUntil} <= ${limit}`,
            )
          : undefined,
      ),
    )
    .orderBy(asc(productUnits.assetNumber), asc(productUnits.id))
    .limit(UNIT_LIST_LIMIT);
  // A date the unit's type does not use is not due.
  return filters.due
    ? units.filter((unit) => unitChecksOf(unit).some(({ until }) => until <= limit))
    : units;
};

export type UnitListRow = Awaited<ReturnType<typeof getUnitList>>[number];

/** The units named, of this store alone, by number: a sheet of labels. */
export const getUnitsById = (storeId: string, ids: string[]) =>
  ids.length === 0
    ? Promise.resolve([])
    : db
        .select(UNIT_COLUMNS)
        .from(productUnits)
        .innerJoin(products, eq(products.id, productUnits.productId))
        .where(and(eq(products.storeId, storeId), inArray(productUnits.id, ids)))
        .orderBy(asc(productUnits.assetNumber), asc(productUnits.id));

/** What the labels of these units say, on the screen and on paper. */
export const getLabelsById = async (storeId: string, ids: string[]) =>
  (await getUnitsById(storeId, ids)).map(
    ({ id, assetNumber, identifier, productName, storageLocation }) => ({
      id,
      number: assetNumber ?? identifier,
      name: productName,
      storageLocation,
      url: new URL(`/u/${id}`, env.NEXT_PUBLIC_APP_URL).href,
    }),
  );

/** One unit of this store, or null. */
export const getUnit = cache(
  async (storeId: string, unitId: string) => (await getUnitsById(storeId, [unitId]))[0] ?? null,
);

/** The rental the unit is out on, then its confirmed ones, soonest first. */
export const getUnitBookings = (storeId: string, unitId: string) =>
  db
    .select({
      id: reservations.id,
      number: reservations.number,
      status: reservations.status,
      startDate: reservations.startDate,
      endDate: reservations.endDate,
      firstName: customers.firstName,
      lastName: customers.lastName,
    })
    .from(reservationItemUnits)
    .innerJoin(reservationItems, eq(reservationItems.id, reservationItemUnits.reservationItemId))
    .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
    .leftJoin(customers, eq(customers.id, reservations.customerId))
    .where(
      and(
        eq(reservationItemUnits.productUnitId, unitId),
        eq(reservations.storeId, storeId),
        inArray(reservations.status, ["ongoing", "confirmed"]),
        excludeTestReservations(),
      ),
    )
    .orderBy(sql`${reservations.status} = 'ongoing' DESC`, asc(reservations.startDate))
    .limit(3);
