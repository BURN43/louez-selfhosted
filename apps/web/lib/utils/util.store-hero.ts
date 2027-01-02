/** What the home's title says, as a message key of `storefront.hero` and its values. */
export type StoreHeroHeading =
  | { kind: "custom"; text: string }
  | { kind: "headingOne"; values: { item: string } }
  | { kind: "headingTwo"; values: { first: string; second: string } }
  | { kind: "headingStore"; values: { store: string } };

/** Past this, two category names no longer fit a title of three lines. */
const MAX_CATEGORY_CHARACTERS = 32;

interface ResolveStoreHeroHeadingInput {
  /** The store's own title, from the online store editor. */
  heroHeading: string | null | undefined;
  storeName: string;
  /** Names of the populated categories, in the store's order. */
  categoryNames: readonly string[];
}

/**
 * The store's own title when it wrote one; else what it rents, from its one
 * or two categories; else its name.
 */
export const resolveStoreHeroHeading = ({
  heroHeading,
  storeName,
  categoryNames,
}: ResolveStoreHeroHeadingInput): StoreHeroHeading => {
  const text = heroHeading?.trim();
  if (text) return { kind: "custom", text };

  const [first, second] = categoryNames;
  if (categoryNames.join("").length <= MAX_CATEGORY_CHARACTERS) {
    if (first && !second) return { kind: "headingOne", values: { item: first } };
    if (first && second && categoryNames.length === 2) {
      return { kind: "headingTwo", values: { first, second } };
    }
  }

  return { kind: "headingStore", values: { store: storeName } };
};
