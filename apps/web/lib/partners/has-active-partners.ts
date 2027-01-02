import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db, storePartners } from "@louez/db";

/** Whether the store works with partners now: their links set a cookie, their codes work. */
export const hasActivePartners = async (storeId: string): Promise<boolean> => {
  const [row] = await db
    .select({ id: storePartners.id })
    .from(storePartners)
    .where(and(eq(storePartners.storeId, storeId), isNull(storePartners.archivedAt)))
    .limit(1);
  return Boolean(row);
};
