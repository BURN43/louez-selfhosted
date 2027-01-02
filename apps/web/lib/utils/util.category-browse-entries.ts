import { ALL_CATEGORIES_VALUE } from "@/lib/storefront/catalog.constants";

export interface BrowseCategoryRow {
  id: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  icon?: string | null;
}

/** One row per (active product, category) pair; `categoryId` is null for a product in no category. */
export interface BrowseProductLinkRow {
  productId: string;
  images: string[] | null;
  categoryId: string | null;
}

/** What `?category=` carries for a category: its slug, or its id for rows predating slugs. */
export const getCategoryToken = (category: { id: string; slug?: string | null }): string =>
  category.slug ?? category.id;

/** The catalog link of a tile: the plain catalog for "all", a `?category=` filter otherwise. */
export const buildCategoryBrowseHref = (categoryToken: string): string =>
  categoryToken === ALL_CATEGORIES_VALUE
    ? "/catalog"
    : `/catalog?category=${encodeURIComponent(categoryToken)}`;
