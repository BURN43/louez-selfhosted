import {
  db,
  itemDefects,
  productUnits,
  products,
  shareStoreRow,
  type Transaction,
} from "@louez/db";
import type { InspectionDefect } from "@louez/db/schema";
import type { CreateDefectInput, DefectFacts } from "@louez/validations";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { nanoid } from "nanoid";

import { defectErrors } from "../contracts/defects";
import type { StoragePort } from "../platform/ports";

/**
 * What is wrong with the store's items until it is fixed. A handover lists
 * what is open on each item and keeps a copy; a return adds what it finds.
 */

export type ItemDefect = typeof itemDefects.$inferSelect;

/** What a defect is on: a unit, or a product whose units are not told apart. */
export interface DefectItem {
  productId: string;
  productUnitId: string | null;
}

/** The open defects of these products, oldest first. */
export const listOpenDefects = async (
  storeId: string,
  productIds: readonly string[],
): Promise<ItemDefect[]> =>
  productIds.length === 0
    ? []
    : db
        .select()
        .from(itemDefects)
        .where(
          and(
            eq(itemDefects.storeId, storeId),
            inArray(itemDefects.productId, [...productIds]),
            isNull(itemDefects.fixedAt),
          ),
        )
        .orderBy(asc(itemDefects.createdAt), asc(itemDefects.id));

/** Those of one item: a unit has its own, and answers for no other. */
export const defectsOf = (defects: readonly ItemDefect[], item: DefectItem) =>
  defects.filter(
    ({ productId, productUnitId }) =>
      productId === item.productId && productUnitId === item.productUnitId,
  );

/** A defect as a report copies it. */
export const reportedDefect = ({
  id,
  description,
  isUnsafe,
  photo,
}: Pick<ItemDefect, "id" | "description" | "isUnsafe" | "photo">): InspectionDefect => ({
  id,
  description,
  isUnsafe,
  photo: photo ?? null,
  isNew: false,
});

/** The facts as they are stored: the photo by its key in the store's folder. */
export const defectFacts = async (
  storeId: string,
  storage: Pick<StoragePort, "url">,
  { description, isUnsafe, photoKey }: DefectFacts,
) => {
  const key = photoKey && `${storeId}/inspections/${photoKey}`;
  return { description, isUnsafe, photo: key ? { key, url: await storage.url(key) } : null };
};

export async function createDefect(
  caller: { storeId: string; userId: string | null },
  storage: Pick<StoragePort, "url">,
  { productId, productUnitId, ...facts }: CreateDefectInput,
): Promise<ItemDefect> {
  const { storeId } = caller;
  const [item] = await db
    .select({ id: products.id })
    .from(products)
    .leftJoin(productUnits, eq(productUnits.productId, products.id))
    .where(
      and(
        eq(products.id, productId),
        eq(products.storeId, storeId),
        productUnitId ? eq(productUnits.id, productUnitId) : undefined,
      ),
    )
    .limit(1);
  if (!item) throw defectErrors.itemNotFound(productUnitId ?? productId);
  const id = nanoid();
  const stored = await defectFacts(storeId, storage, facts);
  await db.transaction(async (tx) => {
    // Before the photo is recorded: a deletion of the same file waits, or came first.
    await shareStoreRow(tx, storeId);
    await tx
      .insert(itemDefects)
      .values({ id, storeId, productId, productUnitId, ...stored, createdByUserId: caller.userId });
  });
  const [defect] = await db.select().from(itemDefects).where(eq(itemDefects.id, id));
  if (!defect) throw defectErrors.itemNotFound(productUnitId ?? productId);
  return defect;
}

/** What a finished return found stays on the item. Finished again after a correction, it is there already. */
export async function keepNewDamages(
  tx: Transaction,
  scope: { storeId: string; userId: string; inspectionId: string },
  items: Array<DefectItem & { defects: InspectionDefect[] | null }>,
) {
  const rows = items.flatMap(({ productId, productUnitId, defects }) =>
    (defects ?? [])
      .filter(({ isNew }) => isNew)
      .map(({ id, description, isUnsafe, photo }) => ({
        id,
        storeId: scope.storeId,
        productId,
        productUnitId,
        description,
        isUnsafe,
        photo,
        inspectionId: scope.inspectionId,
        createdByUserId: scope.userId,
      })),
  );
  if (rows.length === 0) return;
  await tx
    .insert(itemDefects)
    .values(rows)
    .onDuplicateKeyUpdate({ set: { id: sql`${itemDefects.id}` } });
}

/** Fixed: the next handover no longer lists it. What was signed stays as it was. */
export async function fixDefect(storeId: string, defectId: string): Promise<void> {
  await db
    .update(itemDefects)
    .set({ fixedAt: new Date() })
    .where(
      and(
        eq(itemDefects.id, defectId),
        eq(itemDefects.storeId, storeId),
        isNull(itemDefects.fixedAt),
      ),
    );
}
