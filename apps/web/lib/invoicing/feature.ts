import { eq } from "drizzle-orm";

import { db, storeLegalProfiles } from "@louez/db";

import { env } from "@/env";
import { isSelfHosted } from "@/lib/hosting";
import { log } from "@/lib/evlog";
import { getPostHogServer } from "@/lib/posthog";

const ELECTRONIC_INVOICING_FLAG = "electronic-invoicing";

/**
 * Store-scoped rollout brake for electronic invoicing.
 *
 * Development without PostHog and missing/unevaluable flags fail open. Only
 * an explicit false evaluation disables the feature.
 */
export async function isElectronicInvoicingEnabled(storeId: string): Promise<boolean> {
  if (!env.NEXT_PUBLIC_POSTHOG_KEY) return true;

  try {
    // The PostHog flag targets the store_id person property; server-side
    // evaluation has no person profile, so the property travels with the call.
    const enabled = await getPostHogServer().isFeatureEnabled(ELECTRONIC_INVOICING_FLAG, storeId, {
      personProperties: { store_id: storeId },
    });
    return enabled ?? true;
  } catch (error) {
    log.error(
      "invoicing",
      `feature flag evaluation failed for store ${storeId}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return true;
  }
}

/**
 * Whether the dashboard offers electronic invoicing (the settings entry, the supplier
 * invoices): a French scheme (approved platforms, its deadlines), nothing to a store
 * elsewhere. On a self-hosted instance it is left out unless the store is French or
 * already issues its invoices here. Louez Cloud keeps its rollout as it is.
 */
export async function isElectronicInvoicingShown(store: {
  id: string;
  settings: { country?: string | null } | null;
}): Promise<boolean> {
  if (!(await isElectronicInvoicingEnabled(store.id))) return false;
  if (!isSelfHosted() || (store.settings?.country || "FR") === "FR") return true;
  const [profile] = await db
    .select({ invoicingEnabled: storeLegalProfiles.invoicingEnabled })
    .from(storeLegalProfiles)
    .where(eq(storeLegalProfiles.storeId, store.id))
    .limit(1);
  return profile?.invoicingEnabled ?? false;
}
