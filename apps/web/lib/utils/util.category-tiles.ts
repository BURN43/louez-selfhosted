import {
  buildCategoryBrowseHref,
  getCategoryToken,
  type BrowseCategoryRow,
  type BrowseProductLinkRow,
} from "@/lib/utils/util.category-browse-entries";

export interface CategoryTile {
  id: string;
  name: string;
  /** The category's own image, else the first photo of one of its products. */
  imageUrl: string | null;
  /** Store-relative catalog link. */
  href: string;
}

/** Past this the home would be a directory; the rest is one tap away in the catalog. */
const MAX_TILES = 8;

/**
 * The home's category tiles: populated categories only, in the store's
 * order. Product rows must arrive in display order.
 */
export const buildCategoryTiles = (
  categories: readonly BrowseCategoryRow[],
  productLinks: readonly BrowseProductLinkRow[],
): CategoryTile[] => {
  const firstImages = new Map<string, string | null>();
  for (const { categoryId, images } of productLinks) {
    if (!categoryId) continue;
    firstImages.set(categoryId, firstImages.get(categoryId) ?? images?.[0] ?? null);
  }

  return categories
    .filter((category) => firstImages.has(category.id))
    .slice(0, MAX_TILES)
    .map((category) => ({
      id: category.id,
      name: category.name,
      imageUrl: category.imageUrl || (firstImages.get(category.id) ?? null),
      href: buildCategoryBrowseHref(getCategoryToken(category)),
    }));
};
