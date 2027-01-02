/** What a product is, as far as its technical details and its units' papers go. */
export const ASSET_TYPES = ["trailer", "vehicle", "machine", "tool", "other"] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

/** A product's technical details by field key: only filled ones, as the store typed them. */
export type ProductSpecs = Record<string, string>;
