import {
  db,
  inspectionFieldValues,
  inspectionItems,
  inspections,
  reservationItems,
  reservations,
  stores,
} from "@louez/db";
import {
  type ExtraKilometres,
  extraKilometres,
  meterUnitNamed,
  mileageDays,
  mileageLineOf,
} from "@louez/utils";
import { and, asc, eq, isNotNull } from "drizzle-orm";

/** An item of a report, and what its meter showed. */
export interface ReturnedItem {
  reservationItemId: string;
  productUnitId: string | null;
  kilometres: number | null;
}

/** Names an item of a report: its line, and its unit when it has one. */
export const returnedItemKey = (item: {
  reservationItemId: string;
  productUnitId?: string | null;
}): string => `${item.reservationItemId}:${item.productUnitId || ""}`;

/**
 * The kilometres a return charges, by item: counted from the booking as it is
 * now, its departure's readings and the ones given. The caller has checked
 * the store.
 */
export async function countReturnKilometres(
  reservationId: string,
  returned: readonly ReturnedItem[],
): Promise<Map<string, ExtraKilometres>> {
  const [[booking], lines, departed] = await Promise.all([
    db
      .select({
        startDate: reservations.startDate,
        endDate: reservations.endDate,
        pickupDayUnbilled: reservations.pickupDayUnbilled,
        pricingTimezone: reservations.pricingTimezone,
        settings: stores.settings,
      })
      .from(reservations)
      .innerJoin(stores, eq(stores.id, reservations.storeId))
      .where(eq(reservations.id, reservationId)),
    db
      .select({
        id: reservationItems.id,
        quantity: reservationItems.quantity,
        productSnapshot: reservationItems.productSnapshot,
      })
      .from(reservationItems)
      .where(eq(reservationItems.reservationId, reservationId)),
    db
      .select({
        reservationItemId: inspectionItems.reservationItemId,
        productUnitId: inspectionItems.productUnitId,
        field: inspectionFieldValues.fieldSnapshot,
        value: inspectionFieldValues.numberValue,
      })
      .from(inspectionFieldValues)
      .innerJoin(inspectionItems, eq(inspectionItems.id, inspectionFieldValues.inspectionItemId))
      .innerJoin(inspections, eq(inspections.id, inspectionItems.inspectionId))
      .where(
        and(
          eq(inspections.reservationId, reservationId),
          eq(inspections.type, "departure"),
          isNotNull(inspectionFieldValues.numberValue),
        ),
      )
      .orderBy(asc(inspectionFieldValues.id)),
  ]);
  if (!booking) return new Map();
  const rows = extraKilometres({
    lines: lines.map(mileageLineOf),
    days: mileageDays({
      ...booking,
      timezone: booking.pricingTimezone ?? booking.settings?.timezone,
    }),
    readings: returned.map((item) => {
      const key = returnedItemKey(item);
      const left = departed.find(
        (row) => returnedItemKey(row) === key && meterUnitNamed(row.field.numberUnit) === "km",
      );
      const ofLine = (other: { reservationItemId: string }) =>
        other.reservationItemId === item.reservationItemId;
      const units = returned.filter((other) => ofLine(other) && other.productUnitId).length;
      const booked = lines.find(({ id }) => id === item.reservationItemId)?.quantity ?? 1;
      return {
        key,
        lineId: item.reservationItemId,
        quantity: item.productUnitId ? 1 : booked - units,
        start: left?.value ? Number(left.value) : null,
        end: item.kilometres,
      };
    }),
  });
  return new Map(rows.map((row) => [row.key, row]));
}
