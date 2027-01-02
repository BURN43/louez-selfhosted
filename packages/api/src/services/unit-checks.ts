import {
  db,
  productUnits,
  products,
  reservationItemUnits,
  reservationItems,
  reservations,
  type Transaction,
} from "@louez/db";
import type { AssetType } from "@louez/types";
import {
  shiftIsoDate,
  toStoreDate,
  toStoreInstant,
  UNIT_CHECK_NOTICE_DAYS,
  unitChecksOf,
  unitCheckStage,
  unitCheckStageStart,
  type UnitCheckKind,
  type UnitCheckStage,
} from "@louez/utils";
import { and, asc, eq, lte, or } from "drizzle-orm";

/**
 * The dated checks of a store's units: the roadworthiness test (HU) and the
 * safety inspection (UVV). Read from the units' own dates on the store's
 * calendar: nothing is stored about a check being due.
 */

export interface DueUnitCheck {
  unitId: string;
  productId: string;
  productName: string;
  identifier: string;
  assetNumber: string | null;
  kind: UnitCheckKind;
  /** The last valid day, `YYYY-MM-DD`. */
  until: string;
  stage: UnitCheckStage;
  /** When it entered the stage, or was last saved if that is later. */
  since: Date;
}

/** The checks of the store's units in service that run out within 30 days or have, soonest first. */
export async function listDueUnitChecks(
  store: { id: string; timezone: string | null | undefined },
  now: Date = new Date(),
): Promise<DueUnitCheck[]> {
  const today = toStoreDate(now, store.timezone);
  const limit = shiftIsoDate(today, UNIT_CHECK_NOTICE_DAYS);
  const rows = await db
    .select({
      unitId: productUnits.id,
      productId: products.id,
      productName: products.name,
      assetType: products.assetType,
      identifier: productUnits.identifier,
      assetNumber: productUnits.assetNumber,
      huUntil: productUnits.huUntil,
      inspectionUntil: productUnits.inspectionUntil,
      updatedAt: productUnits.updatedAt,
    })
    .from(productUnits)
    .innerJoin(products, eq(products.id, productUnits.productId))
    .where(
      and(
        eq(products.storeId, store.id),
        eq(productUnits.lifecycleStatus, "active"),
        or(lte(productUnits.huUntil, limit), lte(productUnits.inspectionUntil, limit)),
      ),
    );

  return rows
    .flatMap(({ assetType, huUntil, inspectionUntil, updatedAt, ...unit }) =>
      unitChecksOf({ assetType, huUntil, inspectionUntil }).flatMap(({ kind, until }) => {
        const stage = unitCheckStage(until, today);
        if (!stage) return [];
        const entered = toStoreInstant(unitCheckStageStart(until, stage), store.timezone);
        return [{ ...unit, kind, until, stage, since: entered > updatedAt ? entered : updatedAt }];
      }),
    )
    .sort(
      (a, b) =>
        a.until.localeCompare(b.until) ||
        a.unitId.localeCompare(b.unitId) ||
        a.kind.localeCompare(b.kind),
    );
}

export interface ReservationUnitRecord {
  reservationItemId: string;
  unitId: string;
  productId: string;
  productName: string;
  assetType: AssetType | null;
  identifier: string;
  assetNumber: string | null;
  licensePlate: string | null;
  vin: string | null;
  serialNumber: string | null;
  huUntil: string | null;
  inspectionUntil: string | null;
  meterReading: string | null;
}

/**
 * The units assigned to a reservation with their numbers and papers, by line:
 * what its page warns about, the pickup checks, and a document can print.
 * Internal: never sent to a customer as it is.
 */
export async function getReservationUnitRecords(
  scope: { storeId: string; reservationId: string },
  executor: Pick<Transaction, "select"> = db,
): Promise<ReservationUnitRecord[]> {
  return executor
    .select({
      reservationItemId: reservationItems.id,
      unitId: productUnits.id,
      productId: products.id,
      productName: products.name,
      assetType: products.assetType,
      identifier: productUnits.identifier,
      assetNumber: productUnits.assetNumber,
      licensePlate: productUnits.licensePlate,
      vin: productUnits.vin,
      serialNumber: productUnits.serialNumber,
      huUntil: productUnits.huUntil,
      inspectionUntil: productUnits.inspectionUntil,
      meterReading: productUnits.meterReading,
    })
    .from(reservationItemUnits)
    .innerJoin(reservationItems, eq(reservationItems.id, reservationItemUnits.reservationItemId))
    .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
    .innerJoin(productUnits, eq(productUnits.id, reservationItemUnits.productUnitId))
    .innerJoin(products, eq(products.id, productUnits.productId))
    .where(and(eq(reservations.id, scope.reservationId), eq(reservations.storeId, scope.storeId)))
    .orderBy(asc(productUnits.assetNumber), asc(productUnits.id));
}

export interface ReservationUnitCheck {
  unitId: string;
  /** Its asset number, or its identifier without one. */
  label: string;
  productName: string;
  kind: UnitCheckKind;
  until: string;
}

/** The checks of a reservation's units that run out before `day` (`YYYY-MM-DD`), its last day for instance. */
export const unitChecksEndingBefore = (
  units: readonly ReservationUnitRecord[],
  day: string,
): ReservationUnitCheck[] =>
  units.flatMap((unit) =>
    unitChecksOf(unit)
      .filter(({ until }) => until < day)
      .map((check) => ({
        unitId: unit.unitId,
        label: unit.assetNumber ?? unit.identifier,
        productName: unit.productName,
        ...check,
      })),
  );
