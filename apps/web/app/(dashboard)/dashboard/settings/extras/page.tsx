import { redirect } from "next/navigation";

import { listExtras } from "@louez/api/services/extras";

import { getCurrentStore } from "@/lib/store-context";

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
      currency={store.settings?.currency || "EUR"}
    />
  );
}
