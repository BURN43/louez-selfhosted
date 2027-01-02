import type { ProductFormSectionKey } from "../types";

/**
 * Where a form field lives on the product page: the tab holding it, or
 * `delivery`, the delivery mode under the Stock tab (beside the inventory,
 * outside the stock dialog). `null`: no tab holds it (the status is the
 * header's).
 */
export type ProductFormFieldPlace = ProductFormSectionKey | "delivery";

const FIELD_PLACES: Record<string, ProductFormFieldPlace> = {
  name: "product",
  description: "product",
  aiContext: "product",
  categoryIds: "product",
  images: "product",
  imageHistory: "product",
  videoUrl: "product",
  assetType: "product",
  specs: "product",
  price: "pricing",
  basePriceDuration: "pricing",
  pricingKind: "pricing",
  pricingMode: "pricing",
  pricingTiers: "pricing",
  rateTiers: "pricing",
  enforceStrictTiers: "pricing",
  deposit: "pricing",
  taxSettings: "pricing",
  promotion: "pricing",
  quantity: "stock",
  stockKind: "stock",
  trackUnits: "stock",
  units: "stock",
  bookingAttributeAxes: "stock",
  deliveryMode: "delivery",
  accessories: "accessories",
};

/** The place of a validation issue's root field (its path's first key). */
export const productFormFieldPlace = (rootField: string): ProductFormFieldPlace | null =>
  FIELD_PLACES[rootField] ?? null;

/** The rows a phone folds the product form behind (`ProductPhoneFold`). */
export type PhoneFold = "description" | "specs" | "pricing" | "accessories";

const ALWAYS_ON_A_PHONE = new Set(["name", "images", "imageHistory", "price", "deposit"]);

/** The row to open for a field a phone keeps folded; null when it is in view or in the stock. */
export const phoneFoldOf = (rootField: string): PhoneFold | null => {
  if (ALWAYS_ON_A_PHONE.has(rootField)) return null;
  if (rootField === "assetType" || rootField === "specs") return "specs";
  const place = productFormFieldPlace(rootField);
  if (place === "product") return "description";
  return place === "pricing" || place === "accessories" ? place : null;
};
