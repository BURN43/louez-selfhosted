import "server-only";

import { cache } from "react";

import { and, asc, desc, eq, inArray } from "drizzle-orm";

import {
  categories,
  db,
  getEffectiveProductQuantities,
  productCategories,
  products,
} from "@louez/db";
import type {
  ReviewBoosterSettings,
  StoreHomeSections,
  StoreSettings,
  StoreTheme,
} from "@louez/types";
import type { StockQuantityLimit } from "@louez/utils";

import { getCachedPlaceDetails } from "@/lib/google-places/cache";
import type { PlaceDetails } from "@/lib/google-places";
import { mergeCurrentPlaceDetails } from "@/lib/google-places/util.place-summary";
import { getStoreBySlug, type StorefrontStore } from "@/lib/storefront/get-store-by-slug";
import type { AccessoryLink, StorefrontCatalogProduct } from "@/lib/storefront/storefront.types";
import { buildCategoryTiles, type CategoryTile } from "@/lib/utils/util.category-tiles";
import { resolveStoreHomeSections } from "@/lib/utils/util.store-home-sections";
import { hasRichTextContent } from "@louez/utils";
import { getStoreReassurance, type StoreReassuranceKey } from "@/lib/utils/util.store-reassurance";
import { getStoreStatus, type StoreStatus } from "@/lib/utils/util.store-status";

/** Two rows of four on desktop, four rows of two on a phone. */
const FEATURED_PRODUCTS_LIMIT = 8;

/** Mirrors the column defaults in `packages/db` for a row saved without settings. */
const DEFAULT_STORE_SETTINGS: StoreSettings = {
  reservationMode: "payment",
  minRentalMinutes: 60,
  maxRentalMinutes: null,
  advanceNoticeMinutes: 1440,
  turnoverBufferMinutes: 0,
};

const DEFAULT_STORE_THEME: StoreTheme = { mode: "light", primaryColor: "#111111" };

/** Up to this many products, the home presents each one in full instead of a grid. */
const MAX_SHOWCASED_PRODUCTS = 2;

export interface HomeShowcaseProduct extends StorefrontCatalogProduct {
  /** Editor HTML from the dashboard, as stored. */
  description: string | null;
}

export type HomeInventory =
  | { kind: "showcase"; products: HomeShowcaseProduct[] }
  | { kind: "grid"; products: StorefrontCatalogProduct[] };

export interface HomePlaceSummary {
  /** Google place details when reviews are configured; drives the reviews section. */
  details: PlaceDetails | null;
  rating: number | null;
  reviewCount: number | null;
  showReviews: boolean;
}

export interface HomePageData {
  store: StorefrontStore;
  settings: StoreSettings;
  theme: StoreTheme;
  heroImages: string[];
  /** One-line pitch under the hero title; a line about booking takes its place when null. */
  tagline: string | null;
  status: StoreStatus | null;
  categoryTiles: CategoryTile[];
  inventory: HomeInventory;
  reassurance: StoreReassuranceKey[];
  place: HomePlaceSummary;
  /** The optional home blocks the store left on. */
  sections: StoreHomeSections;
}

const toNumber = (value: unknown): number | null => {
  const parsed =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

const readFeaturedProductRows = cache(async (storeId: string) => {
  // Ids first (a light ORDER BY), then the rows: the wide product row with
  // its JSON columns overflows the sort buffer when ordered directly.
  const ids = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.storeId, storeId), eq(products.status, "active")))
    .orderBy(asc(products.displayOrder), desc(products.createdAt))
    .limit(FEATURED_PRODUCTS_LIMIT);
  if (ids.length === 0) return [];

  const rows = await db.query.products.findMany({
    where: inArray(
      products.id,
      ids.map((row) => row.id),
    ),
    with: {
      pricingTiers: true,
      category: true,
      accessories: {
        with: { accessory: { with: { pricingTiers: true } } },
      },
    },
  });
  const rowById = new Map(rows.map((row) => [row.id, row]));

  return ids.flatMap(({ id }) => {
    const row = rowById.get(id);
    return row ? [row] : [];
  });
});

type FeaturedProductRow = Awaited<ReturnType<typeof readFeaturedProductRows>>[number];
type FeaturedAccessoryRow = FeaturedProductRow["accessories"][number] & {
  accessory: NonNullable<FeaturedProductRow["accessories"][number]["accessory"]>;
};

interface StockSource {
  id: string;
  quantity: number;
  stockKind: FeaturedProductRow["stockKind"];
  trackUnits: boolean | null;
}

const stockOf = (
  item: StockSource,
  effectiveQuantities: ReadonlyMap<string, number>,
): StockQuantityLimit =>
  item.stockKind === "untracked"
    ? null
    : item.trackUnits
      ? (effectiveQuantities.get(item.id) ?? 0)
      : item.quantity;

/**
 * The first products of the catalog as the card grid reads them. Accessory
 * links come along so the card's quick add respects required accessories
 * once the visitor has a period.
 */
export const getFeaturedProducts = async (storeId: string): Promise<StorefrontCatalogProduct[]> => {
  const rows = await readFeaturedProductRows(storeId);
  if (rows.length === 0) return [];

  const accessoryRowsByProduct = new Map(
    rows.map((row) => [
      row.id,
      row.accessories.filter(
        (link): link is FeaturedAccessoryRow =>
          Boolean(link.accessory) && link.accessory.status === "active",
      ),
    ]),
  );
  const effectiveQuantities = await getEffectiveProductQuantities(db, [
    ...rows.map((row) => row.id),
    ...[...accessoryRowsByProduct.values()].flat().map((link) => link.accessory.id),
  ]);

  return rows.map((row) => {
    const accessories: AccessoryLink[] = (accessoryRowsByProduct.get(row.id) ?? []).map((link) => ({
      id: link.accessory.id,
      name: link.accessory.name,
      price: link.accessory.price,
      promotion: link.accessory.promotion,
      deposit: link.accessory.deposit ?? "0",
      images: link.accessory.images,
      quantity: stockOf(link.accessory, effectiveQuantities),
      required: link.required,
      requiredQuantity: link.quantity,
      pricingKind: link.accessory.pricingKind,
      pricingMode: link.accessory.pricingMode,
      basePeriodMinutes: link.accessory.basePeriodMinutes,
      pricingTiers: link.accessory.pricingTiers,
    }));

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      images: row.images,
      price: row.price,
      promotion: row.promotion,
      deposit: row.deposit,
      quantity: stockOf(row, effectiveQuantities),
      stockKind: row.stockKind,
      deliveryMode: row.deliveryMode,
      pricingKind: row.pricingKind,
      pricingMode: row.pricingMode,
      basePeriodMinutes: row.basePeriodMinutes,
      enforceStrictTiers: row.enforceStrictTiers,
      pricingTiers: row.pricingTiers,
      category: row.category ? { id: row.category.id, name: row.category.name } : null,
      trackUnits: row.trackUnits,
      bookingAttributeAxes: row.bookingAttributeAxes,
      accessories,
    };
  });
};

/** The store's populated categories, each with a photo when it or its products have one. */
export const loadCategoryTiles = async (storeId: string): Promise<CategoryTile[]> => {
  const [storeCategories, productLinks] = await Promise.all([
    db.query.categories.findMany({
      columns: { id: true, name: true, slug: true, imageUrl: true },
      where: eq(categories.storeId, storeId),
      orderBy: [categories.order],
    }),
    db
      .select({
        productId: products.id,
        images: products.images,
        categoryId: productCategories.categoryId,
      })
      .from(products)
      .leftJoin(productCategories, eq(productCategories.productId, products.id))
      .where(and(eq(products.storeId, storeId), eq(products.status, "active")))
      .orderBy(asc(products.displayOrder), desc(products.createdAt)),
  ]);

  return buildCategoryTiles(storeCategories, productLinks);
};

/**
 * Google rating and reviews of the store, read once per request: the hero
 * pill, the reviews section and the JSON-LD share it. Details only load
 * when a place is configured; the section itself needs the display flag.
 */
export const getStorePlaceSummary = cache(
  async (configured: ReviewBoosterSettings | null): Promise<HomePlaceSummary> => {
    const placeId = configured?.googlePlaceId;
    const details = placeId ? await getCachedPlaceDetails(placeId) : null;
    const merged = mergeCurrentPlaceDetails(configured, details);

    return {
      details,
      rating: toNumber(merged?.googleRating),
      reviewCount: toNumber(merged?.googleReviewCount),
      showReviews: Boolean(configured?.displayReviewsOnStorefront && placeId && details),
    };
  },
);

const loadInventory = async (storeId: string): Promise<HomeInventory> => {
  const featured = await getFeaturedProducts(storeId);
  if (featured.length === 0 || featured.length > MAX_SHOWCASED_PRODUCTS) {
    return { kind: "grid", products: featured };
  }

  // The same cached rows, read for the one field a grid card has no use for.
  const rows = await readFeaturedProductRows(storeId);
  const descriptions = new Map(rows.map((row) => [row.id, row.description]));
  return {
    kind: "showcase",
    products: featured.map((product) => ({
      ...product,
      description: descriptions.get(product.id) ?? null,
    })),
  };
};

/**
 * Everything the home page renders, in one pass. Returns `null` for an
 * unknown store so the page can answer 404.
 */
export const loadHomePage = async (slug: string): Promise<HomePageData | null> => {
  const store = await getStoreBySlug(slug);
  if (!store) return null;

  const settings = store.settings ?? DEFAULT_STORE_SETTINGS;
  const theme = store.theme ?? DEFAULT_STORE_THEME;

  const [categoryTiles, inventory, place] = await Promise.all([
    loadCategoryTiles(store.id),
    loadInventory(store.id),
    getStorePlaceSummary(store.reviewBoosterSettings ?? null),
  ]);

  return {
    store,
    settings,
    theme,
    heroImages: theme.heroImages ?? [],
    tagline: hasRichTextContent(store.tagline) ? store.tagline : null,
    status: getStoreStatus(settings.businessHours, settings.timezone),
    categoryTiles,
    inventory,
    reassurance: getStoreReassurance({
      settings,
      stripeAccountId: store.stripeAccountId,
      stripeChargesEnabled: store.stripeChargesEnabled,
      demoVertical: store.demoVertical,
    }),
    place,
    sections: resolveStoreHomeSections(theme),
  };
};
