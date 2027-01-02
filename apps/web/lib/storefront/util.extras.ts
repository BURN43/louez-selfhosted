import type { StorefrontExtra } from "@louez/validations";

import type { StorefrontProductPricing } from "@/lib/storefront/storefront.types";
import { type CartLineInput, toCartLineInput } from "@/lib/utils/util.cart-line-input";

/** An extra as the pricing engine and the cart read a product: no stock, no deposit. */
export const toExtraProduct = (extra: StorefrontExtra) =>
  ({
    id: extra.id,
    name: extra.name,
    slug: null,
    images: null,
    price: extra.price,
    deposit: "0",
    stockKind: "untracked" as const,
    pricingKind: extra.pricingKind,
    pricingMode: extra.pricingMode,
    basePeriodMinutes: extra.basePeriodMinutes,
  }) satisfies StorefrontProductPricing & { id: string; name: string } & Record<string, unknown>;

export const toExtraLineInput = (extra: StorefrontExtra): CartLineInput => ({
  ...toCartLineInput(toExtraProduct(extra), {
    quantity: extra.quantity,
    maxQuantity: null,
    requiredAccessories: [],
  }),
  extra: { choiceGroup: extra.choiceGroup },
});

/** Two extras exclude each other: a cart holds one of a group. */
export const isSameChoice = (
  a: { choiceGroup: string | null },
  b: { choiceGroup: string | null },
): boolean => {
  const group = a.choiceGroup?.trim().toLowerCase();
  return Boolean(group) && group === b.choiceGroup?.trim().toLowerCase();
};

export interface ExtraGroup {
  /** The group's name, or null for an extra chosen on its own. */
  name: string | null;
  extras: StorefrontExtra[];
}

/** The choices of a group together, at its first one's place; any other extra alone. */
export const groupExtras = (extras: readonly StorefrontExtra[]): ExtraGroup[] => {
  const groups: ExtraGroup[] = [];
  for (const extra of extras) {
    const group = groups.find((candidate) => isSameChoice(candidate.extras[0], extra));
    if (group) group.extras.push(extra);
    else groups.push({ name: extra.choiceGroup, extras: [extra] });
  }
  return groups;
};
