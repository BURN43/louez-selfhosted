import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';

import {
  db,
  productUnitEvents,
  productUnits,
  products,
  unitNumberSequences,
} from '@louez/db';
import type { AssetType } from '@louez/types';
import { assetNumberPrefix, formatAssetNumber } from '@louez/utils';

type UnitMutationTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type UnitEventType = (typeof productUnitEvents.$inferInsert)['type'];
type UnitEventPayload = Record<string, unknown> | null;

type UnitEventInput = {
  storeId: string;
  actorUserId: string | null;
  type: UnitEventType;
  payload?: UnitEventPayload;
  identifierSnapshot: string;
};

type UnitValues = typeof productUnits.$inferInsert & {
  id: string;
  identifier: string;
};

type CreateUnitMutation = {
  unit: UnitValues;
  event: Omit<UnitEventInput, 'type'> & {
    type?: UnitEventType;
  };
};

export type UpdateUnitMutation = {
  unitId: string;
  values: Partial<typeof productUnits.$inferInsert>;
  event: UnitEventInput;
};

type DeleteUnitMutation = {
  unitId: string;
  event: UnitEventInput;
};

export function buildUnitEvent({
  productUnitId,
  event,
}: {
  productUnitId: string;
  event: UnitEventInput;
}): typeof productUnitEvents.$inferInsert {
  return {
    id: nanoid(),
    productUnitId,
    identifierSnapshot: event.identifierSnapshot,
    storeId: event.storeId,
    type: event.type,
    actorUserId: event.actorUserId,
    payload: event.payload ?? null,
  };
}

/**
 * Takes the store's next `count` unit numbers and returns the first. The row
 * is held until the transaction ends, so two writes never get the same one,
 * and a deleted unit's number never comes back. A store without a row yet
 * goes on after the highest number its units carry (a copied store).
 */
async function claimUnitNumbers(
  tx: UnitMutationTx,
  storeId: string,
  count: number,
): Promise<number> {
  const highest = sql`(
    select coalesce(max(cast(substring_index(numbered.asset_number, '-', -1) as unsigned)), 0)
    from ${productUnits} numbered
    where numbered.store_id = ${storeId}
  )`;
  await tx
    .insert(unitNumberSequences)
    .values({ storeId, nextNumber: sql`${highest} + ${count + 1}` })
    .onDuplicateKeyUpdate({
      set: { nextNumber: sql`${unitNumberSequences.nextNumber} + ${count}` },
    });
  const [sequence] = await tx
    .select({ nextNumber: unitNumberSequences.nextNumber })
    .from(unitNumberSequences)
    .where(eq(unitNumberSequences.storeId, storeId));
  if (!sequence) throw new Error('Unit numbers could not be read after their claim');
  return sequence.nextNumber - count;
}

/**
 * Inserts units, all of one store, each with the store's next asset number.
 * A unit without an identifier goes by that number.
 */
export async function createUnits(
  tx: UnitMutationTx,
  mutations: CreateUnitMutation[],
) {
  if (mutations.length === 0) {
    return;
  }

  const { storeId } = mutations[0].event;
  const first = await claimUnitNumbers(tx, storeId, mutations.length);
  const typeRows = await tx
    .select({ id: products.id, assetType: products.assetType })
    .from(products)
    .where(inArray(products.id, [...new Set(mutations.map(({ unit }) => unit.productId))]));
  const typeByProductId = new Map(typeRows.map((row) => [row.id, row.assetType]));

  const numbered = mutations.map(({ unit, event }, index) => {
    const assetNumber = formatAssetNumber(typeByProductId.get(unit.productId), first + index);
    if (unit.identifier) return { unit: { ...unit, storeId, assetNumber }, event };
    return {
      unit: { ...unit, storeId, assetNumber, identifier: assetNumber },
      event: {
        ...event,
        identifierSnapshot: assetNumber,
        payload: { ...event.payload, identifier: assetNumber },
      },
    };
  });

  await tx.insert(productUnits).values(numbered.map(({ unit }) => unit));
  await tx.insert(productUnitEvents).values(
    numbered.map(({ unit, event }) =>
      buildUnitEvent({
        productUnitId: unit.id,
        event: {
          ...event,
          type: event.type ?? 'created',
        },
      }),
    ),
  );
}

/**
 * Puts the letters of the product's new type in front of its units' numbers;
 * the digits stay. A unit that goes by its number follows it.
 */
export async function relabelUnitNumbers(
  tx: UnitMutationTx,
  productId: string,
  assetType: AssetType | null,
) {
  const relabelled = sql`concat(${assetNumberPrefix(assetType)}, '-', substring_index(${productUnits.assetNumber}, '-', -1))`;
  await tx
    .update(productUnits)
    .set({ identifier: relabelled })
    .where(
      and(
        eq(productUnits.productId, productId),
        eq(productUnits.identifier, productUnits.assetNumber),
      ),
    );
  await tx
    .update(productUnits)
    .set({ assetNumber: relabelled })
    .where(and(eq(productUnits.productId, productId), isNotNull(productUnits.assetNumber)));
}

export async function updateUnits(
  tx: UnitMutationTx,
  mutations: UpdateUnitMutation[],
) {
  for (const mutation of mutations) {
    await tx
      .update(productUnits)
      .set({
        ...mutation.values,
        updatedAt: new Date(),
      })
      .where(eq(productUnits.id, mutation.unitId));

    await tx.insert(productUnitEvents).values(
      buildUnitEvent({
        productUnitId: mutation.unitId,
        event: mutation.event,
      }),
    );
  }
}

export async function deleteUnits(
  tx: UnitMutationTx,
  mutations: DeleteUnitMutation[],
) {
  if (mutations.length === 0) {
    return;
  }

  await tx.insert(productUnitEvents).values(
    mutations.map((mutation) =>
      buildUnitEvent({
        productUnitId: mutation.unitId,
        event: mutation.event,
      }),
    ),
  );

  await tx.delete(productUnits).where(
    inArray(
      productUnits.id,
      mutations.map((mutation) => mutation.unitId),
    ),
  );
}
