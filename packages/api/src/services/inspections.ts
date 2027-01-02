import {
  db,
  inspectionFieldValues,
  inspectionItems,
  inspectionPhotos,
  inspections,
  inspectionTemplateFields,
  inspectionTemplates,
  type InspectionDepositSettlement,
  isTestReservation,
  mergeStoreRow,
  products,
  productUnits,
  reservationActivity,
  reservationItems,
  reservationItemUnits,
  reservations,
  shareStoreRow,
  signingLinks,
  stores,
  type Transaction,
  users,
} from "@louez/db";
import type { InspectionSettings, StoreSettings } from "@louez/types";
import type { CompleteInspectionInput, CreateInspectionInput } from "@louez/validations";
import {
  FUEL_POINT_ID,
  handoverMeterUnit,
  METER_POINT_ID,
  meterUnitNamed,
  meterUnitOf,
  unitFieldsOf,
} from "@louez/utils";
import { and, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import { nanoid } from "nanoid";

import { inspectionErrors, type RepairDowntimeSuggestion } from "../contracts/inspections";
import { reservationErrors } from "../contracts/reservations";
import type { ApiEvent, ApiEventStore, ApiPorts, StoragePort } from "../platform/ports";
import { readDepositBalance } from "./deposit-returns";
import {
  defectFacts,
  defectsOf,
  keepNewDamages,
  listOpenDefects,
  reportedDefect,
} from "./item-defects";
import { countReturnKilometres, type ReturnedItem, returnedItemKey } from "./return-kilometres";
import { currentInspectionReport, latestSignedDocument, signatureDate } from "./signed-documents";
import { updateUnits } from "./unit-mutations";
import { recordTestReservationEvent, testReservationAnalytics } from "./test-reservations";

/**
 * A reservation's departure and return inspections: drafted with their items
 * and photos, completed, then signed by the customer on a signing link
 * (services/signing-links.ts).
 */

/** What tells a unit apart, kept with the inspection as it was. */
const UNIT_NUMBERS = [
  "unitIdentifier",
  "assetNumber",
  "licensePlate",
  "vin",
  "serialNumber",
] as const;

/** Who inspects, and what the app lends. */
export interface InspectionCaller {
  /** The signed-in person, recorded as who did it. */
  userId: string;
  store: ApiEventStore;
  ports: Pick<ApiPorts, "afterCommit" | "dispatchEffects"> & {
    storage: Pick<StoragePort, "url">;
  };
}

type InspectionChange = Extract<ApiEvent, { type: "inspection.changed" }>;

/**
 * Locks the reservation's row in the write's transaction, before any of its
 * rows (the lock order: reservations, then their rows). False when it is gone:
 * a test reservation's purge (services/test-reservations.ts)
 * may delete it between the checks before and this write, which then writes
 * nothing rather than leave rows of a reservation that no longer exists.
 */
async function lockStoreReservation(
  tx: Transaction,
  storeId: string,
  reservationId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: reservations.id })
    .from(reservations)
    .where(and(eq(reservations.id, reservationId), eq(reservations.storeId, storeId)))
    .for("update");
  return row !== undefined;
}

/** The pages and the analytics event of a change; `facts` are the event's. */
function emit(
  caller: InspectionCaller,
  change: Pick<InspectionChange, "reservationId" | "inspectionType" | "step" | "facts">,
) {
  caller.ports.afterCommit({ type: "inspection.changed", store: caller.store, ...change });
}

/** `test_reservation_managed`, for an inspection of a test reservation; nothing for any other. */
async function recordTestInspection(
  caller: InspectionCaller,
  reservationId: string,
  action: `inspection_${"departure" | "return"}_${"created" | "completed"}`,
) {
  if (!(await isTestReservation(db, reservationId).catch(() => false))) return;
  caller.ports.dispatchEffects(
    await recordTestReservationEvent(
      testReservationAnalytics("test_reservation_managed", {
        storeId: caller.store.id,
        distinctId: caller.userId,
        properties: { action },
      }),
    ),
  );
}

/**
 * The deposit a return settles: what the store still holds of it, or the one
 * agreed while no payment of it was recorded. Null without a deposit.
 */
export async function readInspectionDeposit(
  storeId: string,
  reservationId: string,
): Promise<Omit<InspectionDepositSettlement, "deductions"> | null> {
  const [row] = await db
    .select({
      agreed: reservations.depositAmount,
      currency: reservations.currency,
      settings: stores.settings,
    })
    .from(reservations)
    .innerJoin(stores, eq(stores.id, reservations.storeId))
    .where(and(eq(reservations.id, reservationId), eq(reservations.storeId, storeId)));
  if (!row) return null;
  const { collected, returned } = await readDepositBalance(db, {
    id: reservationId,
    currency: row.currency ?? row.settings?.currency ?? "EUR",
  });
  const isCollected = collected > 0;
  const deposit = isCollected ? Math.max(0, collected - returned) / 100 : Number(row.agreed);
  return deposit > 0 ? { deposit: deposit.toFixed(2), isCollected } : null;
}

export async function createInspection(
  caller: InspectionCaller,
  input: CreateInspectionInput,
): Promise<{ inspectionId: string }> {
  const { store } = caller;
  const { reservationId, type, templateId, notes, items, depositDeductions = [] } = input;

  const [reservation] = await db
    .select({ id: reservations.id })
    .from(reservations)
    .where(and(eq(reservations.id, reservationId), eq(reservations.storeId, store.id)))
    .limit(1);
  if (!reservation) throw reservationErrors.notFound(reservationId);

  const [existing] = await db
    .select({ id: inspections.id })
    .from(inspections)
    .where(and(eq(inspections.reservationId, reservationId), eq(inspections.type, type)))
    .limit(1);
  if (existing) throw inspectionErrors.alreadyExists(existing.id);

  const inspectionId = nanoid();
  const now = new Date();
  const inspectionItemRows: Array<typeof inspectionItems.$inferInsert> = [];
  const inspectionPhotoRows: Array<typeof inspectionPhotos.$inferInsert> = [];
  const fieldValueRows: Array<typeof inspectionFieldValues.$inferInsert> = [];
  const returned: ReturnedItem[] = [];

  const pointIds = items.flatMap((item) => item.fieldValues.map((value) => value.templateFieldId));
  const points = new Map(
    pointIds.length > 0
      ? (
          await db
            .select({
              id: inspectionTemplateFields.id,
              name: inspectionTemplateFields.name,
              fieldType: inspectionTemplateFields.fieldType,
              numberUnit: inspectionTemplateFields.numberUnit,
            })
            .from(inspectionTemplateFields)
            .innerJoin(
              inspectionTemplates,
              eq(inspectionTemplates.id, inspectionTemplateFields.templateId),
            )
            .where(
              and(
                eq(inspectionTemplates.storeId, store.id),
                inArray(inspectionTemplateFields.id, pointIds),
              ),
            )
        ).map((point) => [point.id, point])
      : [],
  );
  // Without a deposit, what is kept is what the customer owes.
  const settlement =
    type === "return"
      ? ((await readInspectionDeposit(store.id, reservationId)) ??
        (depositDeductions.length > 0 ? { deposit: "0.00", isCollected: false } : null))
      : null;

  const departed =
    type === "return"
      ? await db
          .select({
            reservationItemId: inspectionItems.reservationItemId,
            productUnitId: inspectionItems.productUnitId,
            defects: inspectionItems.defects,
          })
          .from(inspectionItems)
          .innerJoin(inspections, eq(inspections.id, inspectionItems.inspectionId))
          .where(
            and(eq(inspections.reservationId, reservationId), eq(inspections.type, "departure")),
          )
      : [];

  // Validate and prepare inspection items before writing the inspection.
  for (const item of items) {
    const itemId = nanoid();

    // Product info for the snapshot.
    const [reservationItemData] = await db
      .select({
        productId: products.id,
        productName: products.name,
        assetType: products.assetType,
      })
      .from(reservationItems)
      .innerJoin(products, eq(products.id, reservationItems.productId))
      .where(
        and(
          eq(reservationItems.id, item.reservationItemId),
          eq(reservationItems.reservationId, reservationId),
        ),
      )
      .limit(1);
    if (!reservationItemData) throw inspectionErrors.itemInvalid(item.reservationItemId);

    const unitNumbers: Omit<(typeof inspectionItems.$inferInsert)["productSnapshot"], "name"> = {};
    if (item.productUnitId) {
      const [assignedUnit] = await db
        .select({
          unitIdentifier: productUnits.identifier,
          assetNumber: productUnits.assetNumber,
          licensePlate: productUnits.licensePlate,
          vin: productUnits.vin,
          serialNumber: productUnits.serialNumber,
        })
        .from(reservationItemUnits)
        .innerJoin(productUnits, eq(productUnits.id, reservationItemUnits.productUnitId))
        .where(
          and(
            eq(reservationItemUnits.reservationItemId, item.reservationItemId),
            eq(reservationItemUnits.productUnitId, item.productUnitId),
          ),
        )
        .limit(1);
      if (!assignedUnit) throw inspectionErrors.itemInvalid(item.reservationItemId);
      for (const key of UNIT_NUMBERS) {
        const number = assignedUnit[key];
        if (number) unitNumbers[key] = number;
      }
    }

    const left = departed.find(
      (line) =>
        line.reservationItemId === item.reservationItemId &&
        line.productUnitId === (item.productUnitId || null),
    );
    const { productId } = reservationItemData;
    // What was there when the item left, as its departure listed it; else what is open on it.
    const defects = [
      ...(left?.defects ??
        defectsOf(await listOpenDefects(store.id, [productId]), {
          productId,
          productUnitId: item.productUnitId || null,
        }).map(reportedDefect)),
    ];
    if (type === "return") {
      for (const damage of item.newDamages ?? []) {
        const facts = await defectFacts(store.id, caller.ports.storage, damage);
        defects.push({ id: nanoid(), ...facts, isNew: true });
      }
    }

    inspectionItemRows.push({
      id: itemId,
      inspectionId,
      reservationItemId: item.reservationItemId,
      productUnitId: item.productUnitId || null,
      productSnapshot: {
        name: reservationItemData.productName,
        ...unitNumbers,
      },
      overallCondition: item.overallCondition,
      isClean: item.isClean ?? null,
      defects,
      notes: item.notes || null,
      createdAt: now,
    });
    const read: ReturnedItem = {
      reservationItemId: item.reservationItemId,
      productUnitId: item.productUnitId || null,
      kilometres: null,
    };
    returned.push(read);
    for (const [position, value] of item.fieldValues.entries()) {
      const point =
        points.get(value.templateFieldId) ??
        (value.templateFieldId === METER_POINT_ID && value.label
          ? {
              id: METER_POINT_ID,
              name: value.label,
              fieldType: "number" as const,
              numberUnit: handoverMeterUnit(reservationItemData.assetType),
            }
          : value.templateFieldId === FUEL_POINT_ID && value.label
            ? {
                id: FUEL_POINT_ID,
                name: value.label,
                fieldType: "number" as const,
                numberUnit: "%",
              }
            : undefined);
      // Taken off the list while the inspection was being filled: not recorded.
      if (!point) continue;
      if (point.fieldType === "number" && meterUnitNamed(point.numberUnit) === "km") {
        read.kilometres ??= value.numberValue ?? null;
      }
      fieldValueRows.push({
        id: nanoid(),
        inspectionItemId: itemId,
        templateFieldId: point.id,
        fieldSnapshot: {
          name: point.name,
          fieldType: point.fieldType,
          position,
          ...(point.numberUnit ? { numberUnit: point.numberUnit } : {}),
        },
        checkboxValue: value.checkboxValue ?? null,
        textValue: value.textValue || null,
        numberValue: value.numberValue?.toString() ?? null,
        hasIssue: value.hasIssue,
        createdAt: now,
      });
    }
    for (const [displayOrder, photo] of item.photos.entries()) {
      // A bare file name (inspectionPhotoSchema) can only point into the
      // store's own folder. The URL comes from the key, never from the
      // browser: "/files/…" or the bucket's, whatever the storage mode.
      const photoKey = `${store.id}/inspections/${photo.key}`;
      inspectionPhotoRows.push({
        id: nanoid(),
        inspectionItemId: itemId,
        photoKey,
        photoUrl: await caller.ports.storage.url(photoKey),
        caption: photo.caption || null,
        displayOrder,
        createdAt: now,
      });
    }
  }

  if (type === "return" && depositDeductions.some(({ mileageOf }) => mileageOf)) {
    const counted = await countReturnKilometres(reservationId, returned);
    for (const { mileageOf, amount } of depositDeductions) {
      if (mileageOf && counted.get(returnedItemKey(mileageOf))?.amount !== Number(amount)) {
        throw inspectionErrors.kilometresChanged();
      }
    }
  }

  const written = await db.transaction(async (tx) => {
    // The store's row for share first (an image delete holds it while it
    // checks the photos records use), then the reservation.
    await shareStoreRow(tx, store.id);
    if (!(await lockStoreReservation(tx, store.id, reservationId))) return false;
    await tx.insert(inspections).values({
      id: inspectionId,
      storeId: store.id,
      reservationId,
      type,
      status: "draft",
      templateId: templateId || null,
      notes: notes || null,
      performedById: caller.userId,
      performedAt: now,
      hasDamage: false,
      depositDeductions: settlement && {
        ...settlement,
        deductions: depositDeductions.map(({ label, amount, kind }) => ({ label, amount, kind })),
      },
    });

    await tx.insert(inspectionItems).values(inspectionItemRows);

    if (fieldValueRows.length > 0) {
      await tx.insert(inspectionFieldValues).values(fieldValueRows);
    }

    if (inspectionPhotoRows.length > 0) {
      await tx.insert(inspectionPhotos).values(inspectionPhotoRows);
    }

    await tx.insert(reservationActivity).values({
      reservationId,
      activityType:
        type === "departure" ? "inspection_departure_started" : "inspection_return_started",
      userId: caller.userId,
    });
    return true;
  });
  if (!written) throw reservationErrors.notFound(reservationId);

  emit(caller, {
    reservationId,
    inspectionType: type,
    step: "created",
    facts: { item_count: inspectionItemRows.length, photo_count: inspectionPhotoRows.length },
  });
  await recordTestInspection(caller, reservationId, `inspection_${type}_created`);

  return { inspectionId };
}

/** The store's inspection, as the writes on it check it. */
async function findInspection(storeId: string, inspectionId: string) {
  const [inspection] = await db
    .select({
      reservationId: inspections.reservationId,
      type: inspections.type,
      status: inspections.status,
    })
    .from(inspections)
    .where(and(eq(inspections.id, inspectionId), eq(inspections.storeId, storeId)))
    .limit(1);
  if (!inspection) throw inspectionErrors.notFound(inspectionId);
  return inspection;
}

/** The units the inspection found damaged, each once. */
async function damagedUnitsOf(
  storeId: string,
  inspectionId: string,
): Promise<RepairDowntimeSuggestion["units"]> {
  const rows = await db
    .select({
      id: productUnits.id,
      identifier: productUnits.identifier,
      productName: products.name,
      productId: productUnits.productId,
    })
    .from(inspectionItems)
    .innerJoin(productUnits, eq(productUnits.id, inspectionItems.productUnitId))
    .innerJoin(products, eq(products.id, productUnits.productId))
    .where(
      and(
        eq(inspectionItems.inspectionId, inspectionId),
        eq(inspectionItems.overallCondition, "damaged"),
        eq(products.storeId, storeId),
      ),
    );
  return [...new Map(rows.map((unit) => [unit.id, unit])).values()];
}

/**
 * The readings of a finished inspection become those of its units: entered once, at the counter.
 * A meter only goes up, so a reading below the unit's own changes nothing.
 */
async function recordMeterReadings(
  tx: Transaction,
  scope: { storeId: string; userId: string; inspectionId: string },
) {
  const rows = await tx
    .select({
      unitId: productUnits.id,
      identifier: productUnits.identifier,
      current: productUnits.meterReading,
      assetType: products.assetType,
      field: inspectionFieldValues.fieldSnapshot,
      reading: inspectionFieldValues.numberValue,
    })
    .from(inspectionFieldValues)
    .innerJoin(inspectionItems, eq(inspectionItems.id, inspectionFieldValues.inspectionItemId))
    .innerJoin(productUnits, eq(productUnits.id, inspectionItems.productUnitId))
    .innerJoin(products, eq(products.id, productUnits.productId))
    .innerJoin(inspections, eq(inspections.id, inspectionItems.inspectionId))
    .innerJoin(reservations, eq(reservations.id, inspections.reservationId))
    .where(
      and(
        eq(inspectionItems.inspectionId, scope.inspectionId),
        isNotNull(inspectionFieldValues.numberValue),
        eq(reservations.isTest, false),
      ),
    );
  const updates = rows.flatMap(({ unitId, identifier, current, assetType, field, reading }) => {
    const isOwnMeter =
      unitFieldsOf(assetType).includes("meterReading") &&
      meterUnitNamed(field.numberUnit) === meterUnitOf(assetType);
    if (!isOwnMeter || Number(reading) <= Number(current ?? 0)) return [];
    const meterReading = Number(reading).toFixed(1);
    return [
      {
        unitId,
        values: { meterReading },
        event: {
          storeId: scope.storeId,
          type: "updated" as const,
          actorUserId: scope.userId,
          identifierSnapshot: identifier,
          payload: { changes: { meterReading: { from: current, to: meterReading } } },
        },
      },
    ];
  });
  await updateUnits(tx, updates);
}

export async function completeInspection(
  caller: InspectionCaller,
  inspectionId: string,
  input: CompleteInspectionInput,
): Promise<{ repairDowntimeSuggestion: RepairDowntimeSuggestion | null }> {
  const { store } = caller;
  const { notes, hasDamage, damageDescription, estimatedDamageCost, staffSignature } = input;

  const inspection = await findInspection(store.id, inspectionId);
  if (inspection.status !== "draft") throw inspectionErrors.alreadyCompleted(inspectionId);

  const [member] = staffSignature
    ? await db.select({ name: users.name }).from(users).where(eq(users.id, caller.userId))
    : [];

  // A test inspection leaves real items as they are (services/test-reservations.ts).
  const isTest = await isTestReservation(db, inspection.reservationId);
  const written = await db.transaction(async (tx) => {
    if (!(await lockStoreReservation(tx, store.id, inspection.reservationId))) return false;
    await tx
      .update(inspections)
      .set({
        status: "completed",
        notes: notes || null,
        hasDamage,
        damageDescription: damageDescription || null,
        estimatedDamageCost: estimatedDamageCost?.toString() || null,
        staffSignature: staffSignature ?? null,
        staffSignerName: member?.name ?? null,
        staffSignedAt: staffSignature ? signatureDate() : null,
        updatedAt: new Date(),
      })
      .where(and(eq(inspections.id, inspectionId), eq(inspections.storeId, store.id)));

    await tx.insert(reservationActivity).values({
      reservationId: inspection.reservationId,
      activityType:
        inspection.type === "departure"
          ? "inspection_departure_completed"
          : "inspection_return_completed",
      userId: caller.userId,
    });

    const scope = { storeId: store.id, userId: caller.userId, inspectionId };
    await recordMeterReadings(tx, scope);
    if (inspection.type === "return" && !isTest) {
      const found = await tx
        .select({
          productId: products.id,
          productUnitId: inspectionItems.productUnitId,
          defects: inspectionItems.defects,
        })
        .from(inspectionItems)
        .innerJoin(reservationItems, eq(reservationItems.id, inspectionItems.reservationItemId))
        .innerJoin(products, eq(products.id, reservationItems.productId))
        .where(eq(inspectionItems.inspectionId, inspectionId));
      await keepNewDamages(tx, scope, found);
    }

    if (hasDamage) {
      await tx.insert(reservationActivity).values({
        reservationId: inspection.reservationId,
        activityType: "inspection_damage_detected",
        userId: caller.userId,
        metadata: {
          inspectionId,
          description: damageDescription,
          estimatedCost: estimatedDamageCost,
        },
      });
    }
    return true;
  });
  if (!written) throw inspectionErrors.notFound(inspectionId);

  const damagedUnits =
    inspection.type === "return" && !isTest ? await damagedUnitsOf(store.id, inspectionId) : [];

  emit(caller, {
    reservationId: inspection.reservationId,
    inspectionType: inspection.type,
    step: "completed",
    facts: { has_damage: hasDamage, damaged_unit_count: damagedUnits.length },
  });
  await recordTestInspection(
    caller,
    inspection.reservationId,
    `inspection_${inspection.type}_completed`,
  );

  return { repairDowntimeSuggestion: damagedUnits.length > 0 ? { units: damagedUnits } : null };
}

/**
 * Opens a working revision of a completed or signed inspection: a draft
 * again, without its signatures, its signing links closed. Its
 * signed versions stay as they were, downloadable; signing the revision keeps
 * the next one. A signature from before Louez kept signed reports, of which
 * no PDF was stored, is set aside on the inspection (`legacySignature`: its
 * image, date and address) with the version number it was, and the history
 * says its PDF was not kept: the revision is signed as the version after it.
 * A draft is left as it is.
 */
export async function reopenInspection(
  caller: InspectionCaller,
  target: { reservationId: string; type: "departure" | "return" },
): Promise<{ ok: true }> {
  const { store } = caller;
  const [inspection] = await db
    .select({ id: inspections.id, status: inspections.status })
    .from(inspections)
    .where(
      and(
        eq(inspections.storeId, store.id),
        eq(inspections.reservationId, target.reservationId),
        eq(inspections.type, target.type),
      ),
    )
    .limit(1);
  if (!inspection) throw inspectionErrors.missing(target.reservationId, target.type);
  if (inspection.status === "draft") return { ok: true };
  const inspectionId = inspection.id;
  const reservationId = target.reservationId;

  const written = await db.transaction(async (tx) => {
    if (!(await lockStoreReservation(tx, store.id, reservationId))) return false;
    // Read again under the reservation's lock: a signature recorded meanwhile is seen.
    const [current] = await tx
      .select({
        status: inspections.status,
        signedAt: inspections.signedAt,
        signatureIp: inspections.signatureIp,
        customerSignature: inspections.customerSignature,
        legacySignature: inspections.legacySignature,
      })
      .from(inspections)
      .where(and(eq(inspections.id, inspectionId), eq(inspections.storeId, store.id)))
      .for("update");
    if (!current) return false;
    if (current.status === "draft") return true;

    const documentType = `${target.type}_inspection` as const;
    const unkept =
      current.status === "signed" &&
      current.signedAt &&
      current.customerSignature &&
      !(await currentInspectionReport({ id: inspectionId, ...current }, tx))
        ? {
            version:
              Math.max(
                (await latestSignedDocument(tx, reservationId, documentType))?.version ?? 0,
                current.legacySignature?.version ?? 0,
              ) + 1,
            signedAt: current.signedAt.toISOString(),
            signatureIp: current.signatureIp,
            image: current.customerSignature,
          }
        : null;

    const now = new Date();
    await tx
      .update(inspections)
      .set({
        status: "draft",
        customerSignature: null,
        signedAt: null,
        signatureIp: null,
        staffSignature: null,
        staffSignerName: null,
        staffSignedAt: null,
        customerObjection: null,
        ...(unkept ? { legacySignature: unkept } : {}),
        updatedAt: now,
      })
      .where(and(eq(inspections.id, inspectionId), eq(inspections.storeId, store.id)));
    await tx
      .update(signingLinks)
      .set({ revokedAt: now })
      .where(
        and(
          eq(signingLinks.inspectionId, inspectionId),
          isNull(signingLinks.usedAt),
          isNull(signingLinks.revokedAt),
          gt(signingLinks.expiresAt, now),
        ),
      );
    await tx.insert(reservationActivity).values({
      reservationId,
      activityType: "inspection_reopened",
      userId: caller.userId,
      metadata: {
        inspectionId,
        documentType,
        ...(unkept ? { unkeptVersion: unkept.version, unkeptSignedAt: unkept.signedAt } : {}),
      },
      createdAt: now,
    });
    return true;
  });
  if (!written) throw inspectionErrors.missing(reservationId, target.type);
  return { ok: true };
}

/** The settings a store without any is taken to have. */
const NO_SETTINGS: StoreSettings = {
  reservationMode: "request",
  minRentalMinutes: 60,
  maxRentalMinutes: null,
  advanceNoticeMinutes: 1440,
  turnoverBufferMinutes: 0,
};

/**
 * Whether and how the store inspects. Merged into the settings as stored now,
 * under the store's lock: a section saved meanwhile is kept.
 */
export async function updateInspectionSettings(storeId: string, inspection: InspectionSettings) {
  await mergeStoreRow(db, storeId, ({ settings }) => ({
    set: { settings: { ...(settings ?? NO_SETTINGS), inspection } },
  }));
}
