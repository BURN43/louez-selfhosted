import type { CategoryIcon } from "@louez/validations";

import {
  buildCategoryBrowseHref,
  getCategoryToken,
  type BrowseCategoryRow,
  type BrowseProductLinkRow,
} from "@/lib/utils/util.category-browse-entries";
import { resolveCategoryIcon } from "@/lib/utils/util.category-icon";

export interface CategoryTile {
  id: string;
  name: string;
  /** The category's own image; a drawing stands in for it when null. */
  imageUrl: string | null;
  icon: CategoryIcon;
  /** Store-relative catalog link. */
  href: string;
}

/** Past this the home would be a directory; the rest is one tap away in the catalog. */
const MAX_TILES = 7;

/**
 * The home's category tiles: populated categories only, in the store's
 * order.
 */
export const buildCategoryTiles = (
  categories: readonly BrowseCategoryRow[],
  productLinks: readonly BrowseProductLinkRow[],
): CategoryTile[] => {
  const populated = new Set(productLinks.map(({ categoryId }) => categoryId));

  return categories
    .filter((category) => populated.has(category.id))
    .slice(0, MAX_TILES)
    .map((category) => ({
      id: category.id,
      name: category.name,
      imageUrl: category.imageUrl || null,
      icon: resolveCategoryIcon(category),
      href: buildCategoryBrowseHref(getCategoryToken(category)),
    }));
};
