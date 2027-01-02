import type { ProductExtra } from "@louez/types";

/** What the rule reads of the products of a cart. */
export interface CartExtraFacts {
  /** The cart's extras, by product id; any other product is not one. */
  extras: ReadonlyMap<string, ProductExtra>;
  /** Every category of each product. */
  categoryIds: ReadonlyMap<string, readonly string[]>;
  /** Products that ride along as the accessory of another product of the cart. */
  accessoryIds: ReadonlySet<string>;
}

export const NO_CART_EXTRAS: CartExtraFacts = {
  extras: new Map(),
  categoryIds: new Map(),
  accessoryIds: new Set(),
};

const groupKey = (extra: ProductExtra): string | null =>
  extra.choiceGroup?.trim().toLowerCase() || null;

export const extraAppliesTo = (
  extra: Pick<ProductExtra, "productIds" | "categoryIds">,
  productId: string,
  categoryIds: readonly string[],
): boolean =>
  (extra.productIds.length === 0 && extra.categoryIds.length === 0) ||
  extra.productIds.includes(productId) ||
  extra.categoryIds.some((id) => categoryIds.includes(id));

/** Rented items of the cart an extra applies to. */
export const countExtraItems = (
  extra: ProductExtra,
  lines: readonly { productId: string; quantity: number }[],
  facts: CartExtraFacts,
): number =>
  lines.reduce(
    (sum, line) =>
      !facts.extras.has(line.productId) &&
      !facts.accessoryIds.has(line.productId) &&
      extraAppliesTo(extra, line.productId, facts.categoryIds.get(line.productId) ?? [])
        ? sum + line.quantity
        : sum,
    0,
  );

/**
 * How many units each line books once the extras follow their rules; null for
 * a line that is not an extra. An extra counts once, or once per item it
 * applies to, and 0 when it cannot be booked: nothing in the cart takes it, or
 * a later line holds the same extra or another choice of its group.
 */
export const resolveExtraQuantities = (
  lines: readonly { productId: string; quantity: number }[],
  facts: CartExtraFacts,
): (number | null)[] => {
  const taken = new Set<string>();
  const quantities: (number | null)[] = lines.map(() => null);
  // Backwards: the customer's last choice of a group is the one that stands.
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const { productId } = lines[index];
    const extra = facts.extras.get(productId);
    if (!extra) continue;
    const group = groupKey(extra);
    const keys = [`product:${productId}`, ...(group ? [`group:${group}`] : [])];
    const items = countExtraItems(extra, lines, facts);
    if (items === 0 || keys.some((key) => taken.has(key))) {
      quantities[index] = 0;
      continue;
    }
    for (const key of keys) taken.add(key);
    quantities[index] = extra.chargePer === "item" ? items : 1;
  }
  return quantities;
};
