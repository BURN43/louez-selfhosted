import "server-only";

import { cache } from "react";

import { asc, eq } from "drizzle-orm";

import { db, stores } from "@louez/db";

import { isStandaloneMode } from "@/lib/deployment";
import { log } from "@/lib/evlog";

/**
 * The store of a one-store instance, the one its root serves (see
 * app/api/standalone/store): what the instance looks and speaks like before anyone
 * signs in. Null on a multi-store deployment, before the first store is set up, and
 * when it cannot be read: the callers then keep the app's own defaults.
 */
export const getInstanceStore = cache(async () => {
  if (!isStandaloneMode()) return null;
  try {
    const store = await db.query.stores.findFirst({
      columns: {
        id: true,
        name: true,
        logoUrl: true,
        faviconUrl: true,
        settings: true,
        theme: true,
      },
      where: eq(stores.onboardingCompleted, true),
      orderBy: [asc(stores.createdAt)],
    });
    return store ?? null;
  } catch (error) {
    log.warn(
      "instance",
      `the instance's store could not be read: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
});
