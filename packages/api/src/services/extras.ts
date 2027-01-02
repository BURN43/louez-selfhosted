import {
  customerFieldDefinitions,
  customerFieldTargets,
  db,
  productAccessories,
  products,
  type Transaction,
} from "@louez/db";
import type { ProductExtra } from "@louez/types";
import type { DashboardExtra, saveExtraInputSchema, StorefrontExtra } from "@louez/validations";
import { and, asc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { nanoid } from "nanoid";
import type { z } from "zod";

import { extraErrors } from "../contracts/extras";
import { getProductCategoryIds } from "./customer-fields";
import { filterOwnedTargets } from "./customer-fields-online";
import { nextCustomerFieldPosition } from "./customer-form-layout";
import { countExtraItems, NO_CART_EXTRAS, type CartExtraFacts } from "./extra-quantities";
import { lockStoreProducts } from "./products";

/** The checkout field every driver extra of a store shares: the driver's name, nothing else. */
export const EXTRA_DRIVER_FIELD_KEY = "extra_driver_name";

const MINUTES_PER_DAY = 1440;

/** The store's extras, switched off ones included. */
export async function listExtras(storeId: string): Promise<DashboardExtra[]> {
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      description: products.description,
      price: products.price,
      pricingKind: products.pricingKind,
      status: products.status,
      extra: products.extra,
    })
    .from(products)
    .where(
      and(
        eq(products.storeId, storeId),
        isNotNull(products.extra),
        ne(products.status, "archived"),
      ),
    )
    .orderBy(asc(products.createdAt), asc(products.id));
  return rows.flatMap(({ extra, pricingKind, status, description, ...row }) =>
    extra
      ? [
          {
            ...row,
            description: description ?? "",
            priceKind: pricingKind === "fixed" ? ("fixed" as const) : ("day" as const),
            isActive: status === "active",
            extra,
          },
        ]
      : [],
  );
}

/**
 * The checkout asks the driver's name of the extras of kind "driver", as a
 * required field of their units: it is then checked, stored and shown like any
 * other rental detail. One field per store, targeted at those extras only.
 */
async function syncDriverField(
  tx: Transaction,
  storeId: string,
  productId: string,
  label: string | null,
): Promise<void> {
  if (label === null) {
    const [field] = await tx
      .select({ id: customerFieldDefinitions.id })
      .from(customerFieldDefinitions)
      .where(
        and(
          eq(customerFieldDefinitions.storeId, storeId),
          eq(customerFieldDefinitions.key, EXTRA_DRIVER_FIELD_KEY),
        ),
      );
    if (!field) return;
    await tx
      .delete(customerFieldTargets)
      .where(
        and(
          eq(customerFieldTargets.storeId, storeId),
          eq(customerFieldTargets.definitionId, field.id),
          eq(customerFieldTargets.targetType, "product"),
          eq(customerFieldTargets.targetId, productId),
        ),
      );
    return;
  }

  await tx
    .insert(customerFieldDefinitions)
    .values({
      storeId,
      key: EXTRA_DRIVER_FIELD_KEY,
      label,
      type: "text",
      section: "",
      position: await nextCustomerFieldPosition(tx, storeId),
      scope: "item",
      collectMode: "required",
      targetMode: "products",
      showOnContract: true,
      customerEditable: true,
    })
    // The store may have renamed it: only what the extra rests on is set back.
    .onDuplicateKeyUpdate({
      set: { isActive: true, collectMode: "required", targetMode: "products" },
    });
  const [field] = await tx
    .select({ id: customerFieldDefinitions.id })
    .from(customerFieldDefinitions)
    .where(
      and(
        eq(customerFieldDefinitions.storeId, storeId),
        eq(customerFieldDefinitions.key, EXTRA_DRIVER_FIELD_KEY),
      ),
    );
  if (!field) return;
  const target = and(
    eq(customerFieldTargets.storeId, storeId),
    eq(customerFieldTargets.definitionId, field.id),
    eq(customerFieldTargets.targetType, "product"),
    eq(customerFieldTargets.targetId, productId),
  );
  const existing = await tx
    .select({ id: customerFieldTargets.id })
    .from(customerFieldTargets)
    .where(target);
  if (existing.length > 0) return;
  await tx.insert(customerFieldTargets).values({
    storeId,
    definitionId: field.id,
    targetType: "product",
    targetId: productId,
  });
}

/** Creates an extra, or replaces one: a product without stock that carries `extra`. */
export async function saveExtra(
  storeId: string,
  input: z.output<typeof saveExtraInputSchema>,
): Promise<{ id: string }> {
  const id = input.id ?? nanoid();
  await db.transaction(async (tx) => {
    await lockStoreProducts(tx, storeId);
    const asked = [
      ...input.productIds.map((target) => ({ type: "product" as const, id: target })),
      ...input.categoryIds.map((target) => ({ type: "category" as const, id: target })),
    ];
    const owned = await filterOwnedTargets(storeId, asked, tx);
    // Dropping every target would offer the extra for everything: refuse instead.
    if (asked.length > 0 && owned.length === 0) throw extraErrors.targetsNotFound();

    const extra: ProductExtra = {
      kind: input.kind,
      chargePer: input.chargePer,
      choiceGroup: input.choiceGroup || null,
      productIds: owned.filter((target) => target.type === "product").map((target) => target.id),
      categoryIds: owned.filter((target) => target.type === "category").map((target) => target.id),
      mileage:
        input.kind === "mileage"
          ? {
              includedKm: input.includedKm,
              // Nothing is past an unlimited package.
              extraKmPrice: input.includedKm === null ? null : input.extraKmPrice || null,
            }
          : null,
    };
    const values = {
      name: input.name,
      description: input.description || null,
      price: input.price,
      pricingKind: input.priceKind === "fixed" ? ("fixed" as const) : ("duration" as const),
      pricingMode: "day" as const,
      basePeriodMinutes: input.priceKind === "fixed" ? null : MINUTES_PER_DAY,
      status: input.isActive ? ("active" as const) : ("draft" as const),
      extra,
    };

    if (input.id) {
      const [current] = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.id, id), eq(products.storeId, storeId), isNotNull(products.extra)));
      if (!current) throw extraErrors.notFound(id);
      await tx
        .update(products)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(products.id, id), eq(products.storeId, storeId)));
    } else {
      await tx
        .insert(products)
        .values({ id, storeId, ...values, deposit: "0", stockKind: "untracked" });
    }
    await syncDriverField(
      tx,
      storeId,
      id,
      input.kind === "driver" ? (input.driverFieldLabel ?? null) : null,
    );
  });
  return { id };
}

/** What `resolveExtraQuantities` reads, for the products of one cart. */
export async function loadCartExtraFacts(
  storeId: string,
  productIds: readonly string[],
): Promise<CartExtraFacts> {
  const ids = [...new Set(productIds)];
  if (ids.length === 0) return NO_CART_EXTRAS;
  const rows = await db
    .select({ id: products.id, extra: products.extra })
    .from(products)
    .where(
      and(eq(products.storeId, storeId), inArray(products.id, ids), isNotNull(products.extra)),
    );
  if (rows.length === 0) return NO_CART_EXTRAS;
  return {
    ...(await loadItemFacts(storeId, ids)),
    extras: new Map(rows.flatMap((row) => (row.extra ? [[row.id, row.extra] as const] : []))),
  };
}

async function loadItemFacts(storeId: string, ids: readonly string[]) {
  const [categoryIds, links] = await Promise.all([
    getProductCategoryIds(storeId, ids),
    db
      .select({ accessoryId: productAccessories.accessoryId })
      .from(productAccessories)
      .where(
        and(
          inArray(productAccessories.productId, [...ids]),
          inArray(productAccessories.accessoryId, [...ids]),
        ),
      ),
  ]);
  return { categoryIds, accessoryIds: new Set(links.map((link) => link.accessoryId)) };
}

/** The active extras a customer may add to these products, with the units each would book. */
export async function listCartExtras(
  storeId: string,
  lines: readonly { productId: string; quantity: number }[],
): Promise<StorefrontExtra[]> {
  if (lines.length === 0) return [];
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      description: products.description,
      price: products.price,
      pricingKind: products.pricingKind,
      pricingMode: products.pricingMode,
      basePeriodMinutes: products.basePeriodMinutes,
      extra: products.extra,
    })
    .from(products)
    .where(
      and(eq(products.storeId, storeId), eq(products.status, "active"), isNotNull(products.extra)),
    )
    .orderBy(asc(products.createdAt), asc(products.id));
  if (rows.length === 0) return [];
  const facts: CartExtraFacts = {
    ...(await loadItemFacts(storeId, [...new Set(lines.map((line) => line.productId))])),
    extras: new Map(rows.flatMap((row) => (row.extra ? [[row.id, row.extra] as const] : []))),
  };
  return rows.flatMap(({ extra, description, ...row }) => {
    const items = extra ? countExtraItems(extra, lines, facts) : 0;
    return extra && items > 0
      ? [
          {
            ...row,
            description: description ?? "",
            quantity: extra.chargePer === "item" ? items : 1,
            chargePer: extra.chargePer,
            choiceGroup: extra.choiceGroup,
            mileage: extra.mileage,
          },
        ]
      : [];
  });
}
