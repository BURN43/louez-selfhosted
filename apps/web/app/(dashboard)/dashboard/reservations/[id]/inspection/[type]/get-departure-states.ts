import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db, inspectionItems, inspectionPhotos, inspections } from "@louez/db";
import type { ConditionRating } from "@louez/types";

import type { DepartureState } from "./components/departure-state";

/** A line of the protocol: a reservation's line, and its unit when it has one. */
export const inspectedLineKey = (reservationItemId: string, productUnitId: string | null) =>
  `${reservationItemId}:${productUnitId ?? ""}`;

/** What the departure inspection recorded, by line. The caller has checked the store. */
export const getDepartureStates = async (
  reservationId: string,
): Promise<Map<string, DepartureState>> => {
  const items = await db
    .select({
      id: inspectionItems.id,
      reservationItemId: inspectionItems.reservationItemId,
      productUnitId: inspectionItems.productUnitId,
      condition: inspectionItems.overallCondition,
      notes: inspectionItems.notes,
    })
    .from(inspectionItems)
    .innerJoin(inspections, eq(inspections.id, inspectionItems.inspectionId))
    .where(and(eq(inspections.reservationId, reservationId), eq(inspections.type, "departure")));
  if (items.length === 0) return new Map();
  const photos = await db
    .select({
      id: inspectionPhotos.id,
      itemId: inspectionPhotos.inspectionItemId,
      url: inspectionPhotos.photoUrl,
      thumbnailUrl: inspectionPhotos.thumbnailUrl,
    })
    .from(inspectionPhotos)
    .where(
      inArray(
        inspectionPhotos.inspectionItemId,
        items.map(({ id }) => id),
      ),
    );
  return new Map(
    items.map((item) => [
      inspectedLineKey(item.reservationItemId, item.productUnitId),
      {
        condition: item.condition as ConditionRating,
        notes: item.notes,
        photos: photos
          .filter(({ itemId }) => itemId === item.id)
          .map(({ id, url, thumbnailUrl }) => ({ id, url, thumbnailUrl })),
      },
    ]),
  );
};
