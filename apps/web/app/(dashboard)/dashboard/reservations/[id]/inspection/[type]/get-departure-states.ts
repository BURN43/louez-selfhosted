import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import {
  db,
  inspectionFieldValues,
  inspectionItems,
  inspectionPhotos,
  inspections,
} from "@louez/db";
import type { InspectionDefect } from "@louez/db/schema";
import type { ConditionRating } from "@louez/types";
import { meterUnitNamed } from "@louez/utils";

import type { DepartureState } from "./components/departure-state";

/** A line of the protocol: a reservation's line, and its unit when it has one. */
export const inspectedLineKey = (reservationItemId: string, productUnitId: string | null) =>
  `${reservationItemId}:${productUnitId ?? ""}`;

/** As the return shows it, and the defects it left with; null on inspections made before. */
type RecordedDeparture = DepartureState & { defects: InspectionDefect[] | null };

/** What the departure inspection recorded, by line. The caller has checked the store. */
export const getDepartureStates = async (
  reservationId: string,
): Promise<Map<string, RecordedDeparture>> => {
  const items = await db
    .select({
      id: inspectionItems.id,
      reservationItemId: inspectionItems.reservationItemId,
      productUnitId: inspectionItems.productUnitId,
      condition: inspectionItems.overallCondition,
      notes: inspectionItems.notes,
      defects: inspectionItems.defects,
    })
    .from(inspectionItems)
    .innerJoin(inspections, eq(inspections.id, inspectionItems.inspectionId))
    .where(and(eq(inspections.reservationId, reservationId), eq(inspections.type, "departure")));
  if (items.length === 0) return new Map();
  const itemIds = items.map(({ id }) => id);
  const values = await db
    .select()
    .from(inspectionFieldValues)
    .where(inArray(inspectionFieldValues.inspectionItemId, itemIds));
  const photos = await db
    .select({
      id: inspectionPhotos.id,
      itemId: inspectionPhotos.inspectionItemId,
      url: inspectionPhotos.photoUrl,
      thumbnailUrl: inspectionPhotos.thumbnailUrl,
    })
    .from(inspectionPhotos)
    .where(inArray(inspectionPhotos.inspectionItemId, itemIds));
  return new Map(
    items.map((item) => [
      inspectedLineKey(item.reservationItemId, item.productUnitId),
      {
        condition: item.condition as ConditionRating,
        notes: item.notes,
        defects: item.defects,
        photos: photos
          .filter(({ itemId }) => itemId === item.id)
          .map(({ id, url, thumbnailUrl }) => ({ id, url, thumbnailUrl })),
        kilometres:
          values.find(
            ({ inspectionItemId, fieldSnapshot, numberValue }) =>
              inspectionItemId === item.id &&
              numberValue !== null &&
              meterUnitNamed(fieldSnapshot.numberUnit) === "km",
          )?.numberValue ?? null,
        points: Object.fromEntries(
          values
            .filter(({ inspectionItemId }) => inspectionItemId === item.id)
            .map((value) => [
              value.templateFieldId,
              value.checkboxValue ??
                (value.numberValue === null
                  ? (value.textValue ?? "")
                  : String(Number(value.numberValue))),
            ]),
        ),
      },
    ]),
  );
};
