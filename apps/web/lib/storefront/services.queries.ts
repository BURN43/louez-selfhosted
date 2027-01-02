import "server-only";

import { cache } from "react";

import { listActiveServices } from "@louez/api/services/store-services";

/** What the store offers besides its rentals; the layout and the page share one read. */
export const loadServices = cache((storeId: string) => listActiveServices(storeId));
export type StorefrontService = Awaited<ReturnType<typeof loadServices>>[number];
