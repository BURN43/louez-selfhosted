import { eq } from "drizzle-orm";

import { type CompanyIdentity, getCompanyIdentity } from "@louez/api/services/company-identity";
import { db, storeLegalProfiles, type Transaction } from "@louez/db";

/** What a German invoice states of its seller beyond the legal profile every country has. */
export type GermanSellerTaxFacts = Pick<
  CompanyIdentity,
  "smallBusiness" | "taxNumber" | "ownerName"
>;

/** The seller of a store's German invoices, all of it from its company page. */
export const readGermanSeller = async (storeId: string, executor: typeof db | Transaction = db) => {
  const identity = await getCompanyIdentity(storeId, executor);
  const [profile] = await executor
    .select()
    .from(storeLegalProfiles)
    .where(eq(storeLegalProfiles.storeId, storeId))
    .limit(1);
  const seller: GermanSellerTaxFacts = {
    smallBusiness: identity?.smallBusiness ?? false,
    taxNumber: identity?.taxNumber ?? null,
    ownerName: identity?.ownerName ?? null,
  };
  return {
    legalProfile: profile ? { ...profile, vatNumber: identity?.vatNumber ?? null } : null,
    seller,
  };
};
