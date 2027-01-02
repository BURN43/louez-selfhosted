import {
  customers,
  inspectionFieldValues,
  inspectionItems,
  inspectionPhotos,
  inspections,
  reservations,
  stores,
  users,
} from "@louez/db";
import type { ConditionRating } from "@louez/types";
import { and, asc, eq, inArray } from "drizzle-orm";

import {
  companyAddressLine,
  companyNameLine,
  getCompanyIdentity,
} from "@louez/api/services/company-identity";

import { reservationCurrency } from "@/lib/reservations/payment-billing-facts";
import { isGermanStore } from "@/lib/utils/util.german-store";

import type { DocumentReader } from "./contract-content";

/** One recorded point of a checklist, in no language. */
export interface InspectionPointValue {
  type: string;
  checked: boolean | null;
  number: string | null;
  unit: string | null;
  text: string | null;
}

type RecordedPoints = Map<string, { name: string; value: InspectionPointValue }>;

const ITEM_COLUMNS = {
  id: inspectionItems.id,
  reservationItemId: inspectionItems.reservationItemId,
  productUnitId: inspectionItems.productUnitId,
  productSnapshot: inspectionItems.productSnapshot,
  overallCondition: inspectionItems.overallCondition,
  isClean: inspectionItems.isClean,
  defects: inspectionItems.defects,
  notes: inspectionItems.notes,
};

/** The points recorded on each item, by item then by point, in the checklist's order. */
async function readPoints(executor: DocumentReader, itemIds: string[]) {
  const byItem = new Map<string, RecordedPoints>();
  if (itemIds.length === 0) return byItem;
  const rows = await executor
    .select()
    .from(inspectionFieldValues)
    .where(inArray(inspectionFieldValues.inspectionItemId, itemIds));
  const inOrder = rows.toSorted(
    (a, b) => (a.fieldSnapshot.position ?? 0) - (b.fieldSnapshot.position ?? 0),
  );
  for (const row of inOrder) {
    const points: RecordedPoints = byItem.get(row.inspectionItemId) ?? new Map();
    points.set(row.templateFieldId, {
      name: row.fieldSnapshot.name,
      value: {
        type: row.fieldSnapshot.fieldType,
        checked: row.checkboxValue,
        number: row.numberValue === null ? null : String(Number(row.numberValue)),
        unit: row.fieldSnapshot.numberUnit ?? null,
        text: row.textValue,
      },
    });
    byItem.set(row.inspectionItemId, points);
  }
  return byItem;
}

/**
 * Everything an inspection's report prints but its signature, in no
 * language, with every photo in the order the report shows them: read once,
 * it gives the page the customer reads, the PDF they sign and the fingerprint
 * of both (lib/signing/document-snapshot.ts). Null while the report has no
 * number yet (services/document-numbers.ts), or once the inspection is gone.
 */
export async function readInspectionContent(executor: DocumentReader, inspectionId: string) {
  const [inspection] = await executor
    .select({
      id: inspections.id,
      reservationId: inspections.reservationId,
      type: inspections.type,
      status: inspections.status,
      reportNumber: inspections.reportNumber,
      hasDamage: inspections.hasDamage,
      notes: inspections.notes,
      performedById: inspections.performedById,
      createdAt: inspections.createdAt,
      settlement: inspections.depositDeductions,
      staffSignature: inspections.staffSignature,
      staffSignerName: inspections.staffSignerName,
      staffSignedAt: inspections.staffSignedAt,
    })
    .from(inspections)
    .where(eq(inspections.id, inspectionId))
    .limit(1);
  if (!inspection?.reportNumber) return null;
  const [reservation] = await executor
    .select({
      number: reservations.number,
      currency: reservations.currency,
      firstName: customers.firstName,
      lastName: customers.lastName,
      store: {
        id: stores.id,
        name: stores.name,
        logoUrl: stores.logoUrl,
        darkLogoUrl: stores.darkLogoUrl,
        theme: stores.theme,
        address: stores.address,
        phone: stores.phone,
        email: stores.email,
        settings: stores.settings,
      },
    })
    .from(reservations)
    .innerJoin(stores, eq(stores.id, reservations.storeId))
    .innerJoin(customers, eq(customers.id, reservations.customerId))
    .where(eq(reservations.id, inspection.reservationId))
    .limit(1);
  if (!reservation) return null;
  const [performer] = inspection.performedById
    ? await executor
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, inspection.performedById))
        .limit(1)
    : [];

  const items = await executor
    .select(ITEM_COLUMNS)
    .from(inspectionItems)
    .where(eq(inspectionItems.inspectionId, inspectionId))
    .orderBy(asc(inspectionItems.createdAt), asc(inspectionItems.id));
  // A return prints each item beside how it left.
  const departureItems =
    inspection.type === "return"
      ? await executor
          .select({ ...ITEM_COLUMNS, at: inspections.createdAt })
          .from(inspectionItems)
          .innerJoin(inspections, eq(inspections.id, inspectionItems.inspectionId))
          .where(
            and(
              eq(inspections.reservationId, inspection.reservationId),
              eq(inspections.type, "departure"),
            ),
          )
      : [];
  const points = await readPoints(
    executor,
    [...items, ...departureItems].map((item) => item.id),
  );
  const photos =
    items.length > 0
      ? await executor
          .select({
            id: inspectionPhotos.id,
            itemId: inspectionPhotos.inspectionItemId,
            photoKey: inspectionPhotos.photoKey,
            caption: inspectionPhotos.caption,
          })
          .from(inspectionPhotos)
          .where(
            inArray(
              inspectionPhotos.inspectionItemId,
              items.map((item) => item.id),
            ),
          )
          .orderBy(
            asc(inspectionPhotos.displayOrder),
            asc(inspectionPhotos.createdAt),
            asc(inspectionPhotos.id),
          )
      : [];

  const { store } = reservation;
  const identity = isGermanStore(store.settings)
    ? await getCompanyIdentity(store.id, executor)
    : null;
  return {
    number: inspection.reportNumber,
    reservationId: inspection.reservationId,
    inspection: {
      id: inspection.id,
      type: inspection.type,
      // A report is signed only with its signature: an unsigned one is at most completed.
      status: inspection.status === "draft" ? ("draft" as const) : ("completed" as const),
      reservationNumber: reservation.number,
      customerName: `${reservation.firstName} ${reservation.lastName}`.trim(),
      hasDamage: inspection.hasDamage,
      notes: inspection.notes,
      performedByName: performer?.name || null,
      createdAt: inspection.createdAt,
    },
    departureAt: departureItems[0]?.at ?? null,
    currency: reservationCurrency(reservation.currency, store.settings),
    settlement: inspection.settlement,
    staff: inspection.staffSignature
      ? {
          signature: inspection.staffSignature,
          name: inspection.staffSignerName,
          signedAt: inspection.staffSignedAt,
        }
      : null,
    items: items.map((item) => {
      const { name, unitIdentifier, ...unit } = item.productSnapshot;
      const departure = departureItems.find(
        (candidate) =>
          candidate.reservationItemId === item.reservationItemId &&
          candidate.productUnitId === item.productUnitId,
      );
      const own: RecordedPoints = points.get(item.id) ?? new Map();
      const left: RecordedPoints = (departure && points.get(departure.id)) ?? new Map();
      return {
        id: item.id,
        productName: unitIdentifier ? `${name} — ${unitIdentifier}` : name,
        unit,
        condition: item.overallCondition as ConditionRating,
        isClean: item.isClean,
        defects: item.defects ?? [],
        notes: item.notes,
        departure: departure
          ? {
              condition: departure.overallCondition as ConditionRating,
              isClean: departure.isClean,
              notes: departure.notes,
            }
          : null,
        points: [...new Map([...left, ...own])].map(([key, { name: pointName }]) => ({
          name: pointName,
          value: own.get(key)?.value ?? null,
          departure: left.get(key)?.value ?? null,
        })),
        photos: photos
          .filter((photo) => photo.itemId === item.id)
          // A photo taken again is another row, under another key: its id is its version.
          .map((photo) => ({ id: photo.id, photoKey: photo.photoKey, caption: photo.caption })),
      };
    }),
    store: {
      id: store.id,
      name: store.name,
      legalName: identity ? companyNameLine(identity) : null,
      logoUrl: store.logoUrl,
      darkLogoUrl: store.darkLogoUrl,
      theme: store.theme ? { mode: store.theme.mode } : null,
      address: (identity && companyAddressLine(identity)) ?? store.address,
      phone: store.phone,
      email: store.email,
      primaryColor: store.theme?.primaryColor || "#0066FF",
    },
    timezone: store.settings?.timezone || null,
  };
}

export type InspectionContent = NonNullable<Awaited<ReturnType<typeof readInspectionContent>>>;
