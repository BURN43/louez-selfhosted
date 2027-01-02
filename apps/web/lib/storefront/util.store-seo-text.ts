import { STORE_SEO_LIMITS } from "@louez/validations";
import type { StoreSettings } from "@louez/types";

import { parsePostalAddress } from "@/lib/util.postal-address";
import { toPlainText, truncateText } from "@/lib/util.seo-text";

/** What Google shows of a title before it cuts it, about. */
export const SEARCH_TITLE_LENGTH = 60;
/** What Google shows of a description before it cuts it, about. */
export const SEARCH_DESCRIPTION_LENGTH = 155;

const MAX_TITLE_CATEGORIES = 3;
const MAX_DESCRIPTION_CATEGORIES = 4;

/** Translates a key of the `storefront.meta` messages. */
export type StoreMetaTranslator = (
  key: "homeTitle" | "description",
  values: Record<string, string>,
) => string;

export interface StoreSeoTextInput {
  name: string;
  address?: string | null;
  tagline?: string | null;
  description?: string | null;
  settings?: Pick<StoreSettings, "country" | "seo"> | null;
  /** Categories with something to rent, in the store's order. */
  categoryNames?: readonly string[];
  /** The language of the page, as next-intl names it. */
  locale: string;
  t: StoreMetaTranslator;
}

export interface StoreSeoText {
  title: string;
  description: string;
}

/** An owner's text as plain text of at most `max` characters; "" for anything else. */
const readOwnText = (value: unknown, max: number): string =>
  typeof value === "string" ? truncateText(toPlainText(value), max) : "";

/** The home page's title and description the owner wrote, "" where there is none. */
export const resolveOwnHomeSeo = (
  settings: Pick<StoreSettings, "seo"> | null | undefined,
): StoreSeoText => ({
  title: readOwnText(settings?.seo?.homeTitle, STORE_SEO_LIMITS.homeTitle),
  description: readOwnText(settings?.seo?.homeDescription, STORE_SEO_LIMITS.homeDescription),
});

/** The town of the store's address, when it can be read from it. */
export const getStoreCity = (store: {
  address?: string | null;
  settings?: Pick<StoreSettings, "country"> | null;
}): string | null => parsePostalAddress(store.address, store.settings?.country)?.city ?? null;

/** The values of a message whose town is optional: `hasCity` selects the wording. */
export const cityValues = (city: string | null): { hasCity: "yes" | "no"; city: string } => ({
  hasCity: city ? "yes" : "no",
  city: city ?? "",
});

/** The names of the categories that hold something to rent. */
export const listRentableCategoryNames = (
  categories: readonly { name: string; productCount: number }[],
): string[] =>
  categories.filter((category) => category.productCount > 0).map((category) => category.name);

/** The longest wording that fits, naming fewer categories until one does. */
const fitCategories = (
  names: readonly string[],
  max: { categories: number; length: number },
  write: (names: readonly string[]) => string,
): string => {
  for (let count = Math.min(names.length, max.categories); count > 0; count -= 1) {
    const text = write(names.slice(0, count));
    if (text.length <= max.length) return text;
  }
  return write([]);
};

/**
 * The home page's title and description without an owner's own: the store's
 * name, its town when known and what it rents. The store's tagline, then its
 * description, already say that in the owner's words and come first.
 */
export const buildAutomaticHomeSeo = ({
  name,
  address,
  tagline,
  description,
  settings,
  categoryNames = [],
  locale,
  t,
}: StoreSeoTextInput): StoreSeoText => {
  const city = cityValues(getStoreCity({ address, settings }));
  const names = [...new Set(categoryNames.map((entry) => entry.trim()).filter(Boolean))];
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  const write = (key: "homeTitle" | "description") => (items: readonly string[]) =>
    t(key, {
      store: name,
      ...city,
      hasItems: items.length > 0 ? "yes" : "no",
      items: list.format(items),
    });

  const ownWords = toPlainText(tagline) || toPlainText(description);

  return {
    title: fitCategories(
      names,
      { categories: MAX_TITLE_CATEGORIES, length: SEARCH_TITLE_LENGTH },
      write("homeTitle"),
    ),
    description: ownWords
      ? truncateText(ownWords, STORE_SEO_LIMITS.homeDescription)
      : fitCategories(
          names,
          {
            categories: MAX_DESCRIPTION_CATEGORIES,
            length: SEARCH_DESCRIPTION_LENGTH,
          },
          write("description"),
        ),
  };
};

/** What the home page says to search engines: the owner's text, else the automatic one. */
export const buildHomeSeo = (input: StoreSeoTextInput): StoreSeoText => {
  const own = resolveOwnHomeSeo(input.settings);
  const automatic = buildAutomaticHomeSeo(input);
  return {
    title: own.title || automatic.title,
    description: own.description || automatic.description,
  };
};
