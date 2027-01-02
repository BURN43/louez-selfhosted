import type { StoreSettings } from "@louez/types";

/**
 * A store in Germany keeps its company details on one page, and its rental
 * terms, written for German law, on another. Elsewhere the store writes its
 * terms freely.
 */
export const isGermanStore = (settings: Pick<StoreSettings, "country"> | null | undefined) =>
  settings?.country === "DE";
