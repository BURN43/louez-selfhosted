import { redirect } from "next/navigation";

import { listExtras } from "@louez/api/services/extras";
import { getRentalContractDraft } from "@louez/api/services/rental-contract";
import { rentalContractInsurance } from "@louez/utils";

import { getCurrentStore } from "@/lib/store-context";
import { isGermanStore } from "@/lib/utils/util.german-store";

import { ExtrasManager } from "./extras-manager";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function ExtrasSettingsPage() {
  const store = await getCurrentStore();

  if (!store) {
    redirect("/onboarding");
  }

  return (
    <ExtrasManager
      extras={await listExtras(store.id)}
      isInsuranceOpen={
        isGermanStore(store.settings) &&
        rentalContractInsurance((await getRentalContractDraft(store)).template) === "open"
      }
      currency={store.settings?.currency || "EUR"}
    />
  );
}
