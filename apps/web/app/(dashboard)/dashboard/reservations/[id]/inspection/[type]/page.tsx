import { notFound, redirect } from "next/navigation";

import { and, eq, inArray } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import { db } from "@louez/db";
import {
  customers,
  inspectionItems,
  inspectionPhotos,
  inspections,
  productUnits,
  products,
  reservationItemUnits,
  reservationItems,
  reservations,
  users,
} from "@louez/db";
import { DEFAULT_INSPECTION_SETTINGS } from "@louez/types";
import type { AssetType, ConditionRating, InspectionType } from "@louez/types";
import { mileageDays, mileageLineOf } from "@louez/utils";

import { defectsOf, listOpenDefects } from "@louez/api/services/item-defects";
import { inspectionPointsOf } from "@louez/api/services/inspection-checklists";
import { readInspectionDeposit } from "@louez/api/services/inspections";
import { listReservationIncidents } from "@louez/api/services/reservation-incidents";
import { readRentalContract } from "@louez/api/services/rental-contract";

import { DashboardBreadcrumbLabel } from "@/components/dashboard/dashboard-breadcrumbs-context";

import { dailyPriceOf } from "@/lib/pdf/contract-content";
import { readInspectionContent } from "@/lib/pdf/inspection-content";
import { getCurrentStore } from "@/lib/store-context";
import { isGermanStore } from "@/lib/utils/util.german-store";

import { getDepartureStates, inspectedLineKey } from "./get-departure-states";
import { InspectionView } from "./components/inspection-view";
import { InspectionWizard } from "./components/inspection-wizard";
import { withMeterPoint } from "./util.meter-point";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

interface PageProps {
  params: Promise<{
    id: string;
    type: string;
  }>;
}

type InspectionWizardItem = {
  id: string;
  reservationItemId: string;
  quantity: number;
  productUnitId: string | null;
  unitIdentifier: string | null;
  product: {
    id: string;
    name: string;
    assetType: AssetType | null;
    images: string[];
  };
  lastReading?: string | null;
};

export default async function InspectionPage({ params }: PageProps) {
  const { id: reservationId, type } = await params;

  // Validate type
  if (type !== "departure" && type !== "return") {
    notFound();
  }

  const inspectionType = type as InspectionType;

  const store = await getCurrentStore();
  if (!store) {
    redirect("/login");
  }

  const settings = store.settings as {
    inspection?: typeof DEFAULT_INSPECTION_SETTINGS;
  } | null;
  const inspectionSettings = settings?.inspection || DEFAULT_INSPECTION_SETTINGS;

  // Check if inspections are enabled
  if (!inspectionSettings.enabled) {
    redirect(`/dashboard/reservations/${reservationId}`);
  }

  // Everything the page may need, at once: each query is a round trip, and
  // waiting on one before the next made opening the inspection slow.
  const [[reservation], [existingInspection], reservationItemsData] = await Promise.all([
    db
      .select({
        id: reservations.id,
        number: reservations.number,
        status: reservations.status,
        startDate: reservations.startDate,
        endDate: reservations.endDate,
        contractTemplateId: reservations.contractTemplateId,
        isTest: reservations.isTest,
        pickupDayUnbilled: reservations.pickupDayUnbilled,
        pricingTimezone: reservations.pricingTimezone,
        customerFirstName: customers.firstName,
        customerLastName: customers.lastName,
      })
      .from(reservations)
      .leftJoin(customers, eq(customers.id, reservations.customerId))
      .where(and(eq(reservations.id, reservationId), eq(reservations.storeId, store.id)))
      .limit(1),
    db
      .select({
        id: inspections.id,
        type: inspections.type,
        status: inspections.status,
        hasDamage: inspections.hasDamage,
        notes: inspections.notes,
        performedById: inspections.performedById,
        createdAt: inspections.createdAt,
        signedAt: inspections.signedAt,
        customerSignature: inspections.customerSignature,
      })
      .from(inspections)
      .innerJoin(reservations, eq(reservations.id, inspections.reservationId))
      .where(
        and(
          eq(inspections.reservationId, reservationId),
          eq(reservations.storeId, store.id),
          eq(inspections.type, inspectionType),
        ),
      )
      .limit(1),
    db
      .select({
        id: reservationItems.id,
        quantity: reservationItems.quantity,
        productId: reservationItems.productId,
        productName: products.name,
        productImages: products.images,
        assetType: products.assetType,
        extra: products.extra,
        productSnapshot: reservationItems.productSnapshot,
        pricingBreakdown: reservationItems.pricingBreakdown,
        pricingKind: products.pricingKind,
        pricingMode: products.pricingMode,
        basePeriodMinutes: products.basePeriodMinutes,
      })
      .from(reservationItems)
      .innerJoin(products, eq(products.id, reservationItems.productId))
      .innerJoin(reservations, eq(reservations.id, reservationItems.reservationId))
      .where(
        and(eq(reservationItems.reservationId, reservationId), eq(reservations.storeId, store.id)),
      ),
  ]);

  if (!reservation) {
    notFound();
  }

  const tInspection = await getTranslations("dashboard.settings.inspection");
  const inspectionBreadcrumbLabel =
    inspectionType === "departure"
      ? tInspection("wizard.departureInspection")
      : tInspection("wizard.returnInspection");
  const breadcrumbLabels = (
    <>
      <DashboardBreadcrumbLabel
        pathname={`/dashboard/reservations/${reservationId}`}
        label={`#${reservation.number}`}
      />
      <DashboardBreadcrumbLabel label={inspectionBreadcrumbLabel} />
    </>
  );

  const customerName = reservation.customerFirstName
    ? `${reservation.customerFirstName} ${reservation.customerLastName ?? ""}`.trim()
    : "Client";

  // If inspection exists, show the view
  if (existingInspection) {
    const [performer, items, content] = await Promise.all([
      existingInspection.performedById
        ? db
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, existingInspection.performedById))
            .limit(1)
            .then(([row]) => row)
        : Promise.resolve(undefined),
      db
        .select({
          id: inspectionItems.id,
          productSnapshot: inspectionItems.productSnapshot,
          overallCondition: inspectionItems.overallCondition,
          notes: inspectionItems.notes,
        })
        .from(inspectionItems)
        .where(eq(inspectionItems.inspectionId, existingInspection.id)),
      // The points and amounts, as the report prints them.
      readInspectionContent(db, existingInspection.id),
    ]);
    const performedByName = performer?.name || null;

    // Every item's photos in one query.
    const photos =
      items.length > 0
        ? await db
            .select({
              id: inspectionPhotos.id,
              inspectionItemId: inspectionPhotos.inspectionItemId,
              photoUrl: inspectionPhotos.photoUrl,
              thumbnailUrl: inspectionPhotos.thumbnailUrl,
              caption: inspectionPhotos.caption,
            })
            .from(inspectionPhotos)
            .where(
              inArray(
                inspectionPhotos.inspectionItemId,
                items.map((item) => item.id),
              ),
            )
        : [];

    const itemsWithPhotos = items.map((item) => {
      const productSnapshot = item.productSnapshot as {
        name?: string;
        unitIdentifier?: string | null;
      };
      const productName = productSnapshot?.unitIdentifier
        ? `${productSnapshot.name || "Équipement"} — ${productSnapshot.unitIdentifier}`
        : productSnapshot?.name || "Équipement";

      const recorded = content?.items.find(({ id }) => id === item.id);

      return {
        id: item.id,
        productName,
        isClean: recorded?.isClean ?? null,
        points: recorded?.points ?? [],
        defects: recorded?.defects ?? [],
        condition: item.overallCondition as ConditionRating,
        notes: item.notes,
        photos: photos
          .filter((photo) => photo.inspectionItemId === item.id)
          .map((p) => ({
            id: p.id,
            url: p.photoUrl,
            thumbnailUrl: p.thumbnailUrl,
            caption: p.caption,
          })),
      };
    });

    return (
      <>
        {breadcrumbLabels}
        <InspectionView
          inspection={{
            id: existingInspection.id,
            type: existingInspection.type as InspectionType,
            status: existingInspection.status as "draft" | "completed" | "signed",
            hasDamage: existingInspection.hasDamage,
            notes: existingInspection.notes,
            performedByName,
            createdAt: existingInspection.createdAt,
            signedAt: existingInspection.signedAt,
            customerSignature: existingInspection.customerSignature,
            staff: content?.staff ?? null,
            settlement: content?.settlement ?? null,
            currency: content?.currency ?? "EUR",
            items: itemsWithPhotos,
          }}
          reservationId={reservationId}
          reservationNumber={reservation.number}
          customerName={customerName}
          requireSignature={inspectionSettings.requireCustomerSignature}
        />
      </>
    );
  }

  // Validate reservation status for creating new inspection
  if (inspectionType === "departure" && reservation.status !== "confirmed") {
    redirect(`/dashboard/reservations/${reservationId}`);
  }

  if (inspectionType === "return" && reservation.status !== "ongoing") {
    redirect(`/dashboard/reservations/${reservationId}`);
  }

  const reservationItemIds = reservationItemsData.map((item) => item.id);
  const assignedUnits =
    reservationItemIds.length > 0
      ? await db
          .select({
            reservationItemId: reservationItemUnits.reservationItemId,
            productUnitId: productUnits.id,
            identifier: productUnits.identifier,
            assetNumber: productUnits.assetNumber,
            licensePlate: productUnits.licensePlate,
            meterReading: productUnits.meterReading,
          })
          .from(reservationItemUnits)
          .innerJoin(productUnits, eq(productUnits.id, reservationItemUnits.productUnitId))
          .where(inArray(reservationItemUnits.reservationItemId, reservationItemIds))
      : [];

  const assignedUnitsByItemId = new Map<
    string,
    Array<{ productUnitId: string; identifier: string; lastReading: string | null }>
  >();

  for (const unit of assignedUnits) {
    const units = assignedUnitsByItemId.get(unit.reservationItemId) ?? [];
    units.push({
      productUnitId: unit.productUnitId,
      // Its name, then its numbers: each once.
      identifier: [...new Set([unit.identifier, unit.assetNumber, unit.licensePlate])]
        .filter(Boolean)
        .join(" · "),
      lastReading: unit.meterReading,
    });
    assignedUnitsByItemId.set(unit.reservationItemId, units);
  }

  // An insurance or a mileage package is nothing to look at.
  const inspected = reservationItemsData.filter((item) => item.productId !== null && !item.extra);
  const allItems = inspected.flatMap<InspectionWizardItem>((item) => {
    const product = {
      id: item.productId as string,
      name: item.productName,
      assetType: item.assetType,
      images: (item.productImages as string[]) || [],
    };
    const itemAssignedUnits = assignedUnitsByItemId.get(item.id) ?? [];

    if (itemAssignedUnits.length === 0) {
      return [
        {
          id: item.id,
          reservationItemId: item.id,
          quantity: item.quantity,
          productUnitId: null,
          unitIdentifier: null,
          product,
        },
      ];
    }

    const unitRows = itemAssignedUnits.map((unit) => ({
      id: `${item.id}-${unit.productUnitId}`,
      reservationItemId: item.id,
      quantity: 1,
      productUnitId: unit.productUnitId,
      unitIdentifier: unit.identifier,
      product,
      lastReading: unit.lastReading,
    }));

    const unassignedQuantity = item.quantity - itemAssignedUnits.length;
    if (unassignedQuantity <= 0) {
      return unitRows;
    }

    return [
      ...unitRows,
      {
        id: item.id,
        reservationItemId: item.id,
        quantity: unassignedQuantity,
        productUnitId: null,
        unitIdentifier: null,
        product,
      },
    ];
  });

  // Coming back, each item shows how it left. One that was stolen or lost does not come back.
  const isReturn = inspectionType === "return";
  const gone = new Set(
    isReturn
      ? (await listReservationIncidents(store.id, reservationId))
          .filter(
            ({ kind, isWholeItem, closedAt }) =>
              !closedAt && (kind === "theft" || (kind === "loss" && isWholeItem)),
          )
          .flatMap(({ reservationItemId, productUnitId }) => [
            inspectedLineKey(reservationItemId, productUnitId),
            // The unit was named with the problem only, never on the reservation.
            ...(assignedUnitsByItemId.has(reservationItemId)
              ? []
              : [inspectedLineKey(reservationItemId, null)]),
          ])
      : [],
  );
  const isGone = (item: InspectionWizardItem) =>
    item.quantity === 1 && gone.has(inspectedLineKey(item.reservationItemId, item.productUnitId));
  const formattedItems = allItems.some((item) => !isGone(item))
    ? allItems.filter((item) => !isGone(item))
    : allItems;
  const productIds = [...new Set(formattedItems.map((item) => item.product.id))];
  const [departureStates, points, deposit, terms, openDefects] = await Promise.all([
    isReturn ? getDepartureStates(reservationId) : null,
    inspectionPointsOf(store.id, productIds, inspectionType),
    isReturn ? readInspectionDeposit(store.id, reservationId) : null,
    isReturn
      ? readRentalContract(store.id, reservation.contractTemplateId ?? store.contractTemplateId)
      : null,
    listOpenDefects(store.id, productIds),
  ]);
  /** What is wrong with a line: at a return, as its departure listed it. */
  const defectsOfLine = (item: InspectionWizardItem) =>
    (
      departureStates?.get(inspectedLineKey(item.reservationItemId, item.productUnitId))?.defects ??
      defectsOf(openDefects, { productId: item.product.id, productUnitId: item.productUnitId })
    ).map(({ id, description, isUnsafe, photo }) => ({
      id,
      description,
      isUnsafe,
      photoUrl: photo?.url ?? null,
    }));
  const hasMileage = reservationItemsData.some((item) => item.productSnapshot.mileage);
  const mileageLines = reservationItemsData.map(mileageLineOf);
  const chargesKilometres =
    !mileageLines.some(({ mileage }) => mileage?.includedKm === null) &&
    mileageLines.some(({ mileage, mileageAllowance }) =>
      Boolean(mileage?.extraKmPrice ?? mileageAllowance?.extraKmPrice),
    );
  const hasAllowance = mileageLines.some(({ mileageAllowance }) => mileageAllowance);
  /** Whether this item's kilometres are charged: each vehicle's own, else those of the package. */
  const isCharged = (item: InspectionWizardItem) =>
    chargesKilometres &&
    (hasAllowance
      ? mileageLines.some(
          ({ id, mileageAllowance }) => id === item.reservationItemId && mileageAllowance,
        )
      : formattedItems.length === 1);
  const dailyPrice = dailyPriceOf(reservationItemsData.map((item) => ({ ...item, product: item })));
  const tRecord = await getTranslations("assets.record");
  const meterLabels = { km: tRecord("meter_km"), h: tRecord("meter_h"), fuel: tRecord("fuel") };

  return (
    <>
      {breadcrumbLabels}
      <InspectionWizard
        dueAt={inspectionType === "departure" ? reservation.startDate : reservation.endDate}
        reservationId={reservationId}
        reservationNumber={reservation.number}
        customerName={customerName}
        type={inspectionType}
        items={formattedItems.map((item) => ({
          ...item,
          // A test reservation notes nothing on a real item.
          defects: reservation.isTest ? undefined : defectsOfLine(item),
          points: isGone(item)
            ? []
            : withMeterPoint(points.get(item.product.id) ?? [], item, {
                items: formattedItems,
                hasMileage,
                labels: meterLabels,
              }),
          chargesKilometres: !isGone(item) && isCharged(item),
          departure: departureStates?.get(
            inspectedLineKey(item.reservationItemId, item.productUnitId),
          ),
        }))}
        requireSignature={inspectionSettings.requireCustomerSignature}
        maxPhotosPerItem={inspectionSettings.maxPhotosPerItem}
        // Kilometres past the ones included are owed without a deposit too.
        deposit={
          deposit ??
          (isReturn && chargesKilometres ? { deposit: "0.00", isCollected: false } : null)
        }
        cleaningFee={terms?.values.cleaningFee ?? null}
        lateFee={
          terms && dailyPrice ? (Number(dailyPrice) * terms.values.lateReturnDays).toFixed(2) : null
        }
        mileage={
          isReturn && chargesKilometres
            ? {
                lines: mileageLines,
                days: mileageDays({
                  ...reservation,
                  timezone: reservation.pricingTimezone ?? store.settings?.timezone,
                }),
              }
            : null
        }
        asksKind={isGermanStore(store.settings)}
      />
    </>
  );
}
