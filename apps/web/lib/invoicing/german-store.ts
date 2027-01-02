import { eq } from "drizzle-orm";

import { db, storeLegalProfiles } from "@louez/db";
import type { StoreSettings } from "@louez/types";

/** Whether the store invoices the German way: its legal country, else the store's own. */
export const isGermanStore = async (
  storeId: string,
  settings: Pick<StoreSettings, "country"> | null,
): Promise<boolean> => {
  const [profile] = await db
    .select({ country: storeLegalProfiles.country })
    .from(storeLegalProfiles)
    .where(eq(storeLegalProfiles.storeId, storeId))
    .limit(1);
  return (profile?.country ?? settings?.country) === "DE";
};
