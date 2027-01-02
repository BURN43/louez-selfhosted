import { db, lockStoreRow, nextServiceSlug, services, stores, type Transaction } from "@louez/db";
import { isOwnedImageUrl } from "@louez/validations";
import { and, asc, eq, sql } from "drizzle-orm";
import type { z } from "zod";

import {
  storeServiceErrors,
  type createServiceInput,
  type StoreService,
  type updateServiceInput,
} from "../contracts/store-services";
import { SERVICE_STORE_MAX } from "../contracts/service-requests";

/**
 * The services a store offers besides its rentals. Every function takes the
 * store id from its caller and filters on it: another store's id is "not found".
 */

const serviceColumns = {
  id: services.id,
  name: services.name,
  slug: services.slug,
  description: services.description,
  points: services.points,
  icon: services.icon,
  images: services.images,
  isActive: services.isActive,
};

const ofStore = (storeId: string, id: string) =>
  and(eq(services.id, id), eq(services.storeId, storeId));

/** In the storefront's order. */
const inOrder = [asc(services.position), asc(services.createdAt), asc(services.id)];

/** The images a write adds must be the store's own; those kept were checked before. */
function assertOwnedImages(storeId: string, images: string[], kept: string[] = []) {
  const added = images.filter((image) => !kept.includes(image));
  if (added.some((image) => !isOwnedImageUrl(image, `${storeId}/services`))) {
    throw storeServiceErrors.imageNotOwned();
  }
}

export async function listServices(
  storeId: string,
): Promise<{ serviceArea: string | null; items: StoreService[] }> {
  const [[store], items] = await Promise.all([
    db.select({ settings: stores.settings }).from(stores).where(eq(stores.id, storeId)).limit(1),
    db
      .select(serviceColumns)
      .from(services)
      .where(eq(services.storeId, storeId))
      .orderBy(...inOrder),
  ]);
  return { serviceArea: store?.settings?.serviceArea ?? null, items };
}

/** What the storefront shows. */
export const listActiveServices = (storeId: string) =>
  db
    .select({ ...serviceColumns, updatedAt: services.updatedAt })
    .from(services)
    .where(and(eq(services.storeId, storeId), eq(services.isActive, true)))
    .orderBy(...inOrder);

export async function createService(
  storeId: string,
  input: z.infer<typeof createServiceInput>,
): Promise<{ id: string }> {
  assertOwnedImages(storeId, input.images);
  return db.transaction(async (tx) => {
    await lockStoreRow(tx, storeId);
    const siblings = await readIds(tx, storeId);
    if (siblings.length >= SERVICE_STORE_MAX) throw storeServiceErrors.limitReached();
    const [last] = await tx
      .select({ position: sql<number>`COALESCE(MAX(${services.position}), -1)`.mapWith(Number) })
      .from(services)
      .where(eq(services.storeId, storeId));
    const [created] = await tx
      .insert(services)
      .values({
        ...input,
        storeId,
        slug: await nextServiceSlug(tx, storeId, input.name),
        position: (last?.position ?? -1) + 1,
      })
      .$returningId();
    return created;
  });
}

export async function updateService(
  storeId: string,
  { id, ...fields }: z.infer<typeof updateServiceInput>,
): Promise<{ id: string }> {
  return db.transaction(async (tx) => {
    await lockStoreRow(tx, storeId);
    const [current] = await tx
      .select({ images: services.images })
      .from(services)
      .where(ofStore(storeId, id))
      .limit(1);
    if (!current) throw storeServiceErrors.notFound();
    assertOwnedImages(storeId, fields.images, current.images);
    await tx
      .update(services)
      .set({ ...fields, updatedAt: new Date() })
      .where(ofStore(storeId, id));
    return { id };
  });
}

export async function setServiceActive(storeId: string, id: string, isActive: boolean) {
  const [result] = await db
    .update(services)
    .set({ isActive, updatedAt: new Date() })
    .where(ofStore(storeId, id));
  if (result.affectedRows === 0) throw storeServiceErrors.notFound();
}

const readIds = async (tx: Transaction, storeId: string) =>
  (await tx.select({ id: services.id }).from(services).where(eq(services.storeId, storeId))).map(
    (row) => row.id,
  );

export async function reorderServices(storeId: string, ids: string[]) {
  await db.transaction(async (tx) => {
    await lockStoreRow(tx, storeId);
    const known = await readIds(tx, storeId);
    const named = new Set(ids);
    if (
      named.size !== ids.length ||
      known.length !== ids.length ||
      !known.every((id) => named.has(id))
    ) {
      throw storeServiceErrors.orderOutdated();
    }
    for (const [position, id] of ids.entries()) {
      await tx.update(services).set({ position }).where(ofStore(storeId, id));
    }
  });
}

/** Requests keep the name of a service that is gone. */
export async function deleteService(storeId: string, id: string) {
  const [result] = await db.delete(services).where(ofStore(storeId, id));
  if (result.affectedRows === 0) throw storeServiceErrors.notFound();
}

/** Only this key of the settings is written: the others stay as stored. */
export async function setServiceArea(storeId: string, serviceArea: string | null) {
  await db
    .update(stores)
    .set({
      settings: sql`JSON_SET(COALESCE(${stores.settings}, JSON_OBJECT()), '$.serviceArea', CAST(${JSON.stringify(serviceArea)} AS JSON))`,
      updatedAt: new Date(),
    })
    .where(eq(stores.id, storeId));
}
