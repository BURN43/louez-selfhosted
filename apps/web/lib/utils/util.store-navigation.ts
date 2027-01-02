import {
  buildCategoryBrowseHref,
  getCategoryToken,
} from "@/lib/utils/util.category-browse-entries";

import { getServiceHref } from "@/lib/storefront/util.services";

export interface StoreNavigationItem {
  id: string;
  label: string;
  /** Store-relative catalog link. */
  href: string;
}

export interface StoreNavigation {
  /** What fits in the desktop header's row. */
  header: StoreNavigationItem[];
  /** Every populated category, for the phone menu. */
  all: StoreNavigationItem[];
  /** The header left some out: it then also links the whole catalog. */
  isTruncated: boolean;
  /** Its services, when it offers any: the header then names both halves of the shop. */
  services?: StoreNavigationItem[];
}

interface NavigationCategory {
  id: string;
  name: string;
  slug?: string | null;
  productCount: number;
}

const MAX_HEADER_ITEMS = 4;
/** Past this many letters in all, the row would push into the icons at 1024px. */
const MAX_HEADER_CHARACTERS = 40;

/**
 * The categories of the store's navigation. Empty ones stay out, as they do
 * everywhere else; the header keeps the first ones that fit its single row
 * and leaves the rest to "all products".
 */
export const buildStoreNavigation = (
  categories: readonly NavigationCategory[],
  services: readonly { id: string; name: string; slug: string }[] = [],
): StoreNavigation => {
  const all = categories
    .filter((category) => category.productCount > 0)
    .map((category) => ({
      id: category.id,
      label: category.name,
      href: buildCategoryBrowseHref(getCategoryToken(category)),
    }));

  const header: StoreNavigationItem[] = [];
  let characters = 0;
  for (const item of all) {
    characters += item.label.length;
    if (header.length === MAX_HEADER_ITEMS || characters > MAX_HEADER_CHARACTERS) break;
    header.push(item);
  }

  return {
    header,
    all,
    isTruncated: header.length < all.length,
    ...(services.length > 0 && {
      services: services.map(({ id, name, slug }) => ({
        id,
        label: name,
        href: getServiceHref(slug),
      })),
    }),
  };
};
