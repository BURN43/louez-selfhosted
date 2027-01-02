import { keepPreviousData } from "@tanstack/react-query";

import { orpc } from "@/lib/orpc/react";

/** What a store offers only changes when its owner edits it. */
const EXTRAS_STALE_TIME = 60_000;

/** The extras a store offers for these products. */
export const extrasQueries = {
  forCart: (lines: { productId: string; quantity: number }[]) =>
    orpc.storefront.extras.forCart.queryOptions({
      input: { lines },
      enabled: lines.length > 0 && lines.length <= 50,
      staleTime: EXTRAS_STALE_TIME,
      placeholderData: keepPreviousData,
    }),
};
