import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { asc, eq } from "drizzle-orm";

import { COMPANY_FIELDS_BY_DOCUMENT } from "@louez/api/contracts/company-fields";
import { getCompanyIdentity } from "@louez/api/services/company-identity";
import { getRentalContractDraft } from "@louez/api/services/rental-contract";
import { categories, db } from "@louez/db";

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { getCurrentStore } from "@/lib/store-context";
import { isGermanStore } from "@/lib/utils/util.german-store";

import { RentalContractForm } from "./rental-contract-form";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function RentalContractPage() {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");
  // The terms follow German law: a store elsewhere writes its own (online store, legal).
  if (!isGermanStore(store.settings)) redirect("/online-store/legal");

  const [t, identity, draft, categoryRows] = await Promise.all([
    getTranslations("dashboard.settings.rentalContract"),
    getCompanyIdentity(store.id),
    getRentalContractDraft(store),
    db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(eq(categories.storeId, store.id))
      .orderBy(asc(categories.order), asc(categories.name)),
  ]);
  const contractFields: readonly string[] = COMPANY_FIELDS_BY_DOCUMENT.contract;

  return (
    <SettingsPageShell title={t("title")} description={t("description")}>
      <RentalContractForm
        template={draft.template}
        isActive={draft.isActive}
        categories={categoryRows}
        currency={store.settings?.currency ?? "EUR"}
        missingCompanyFields={(identity?.missing ?? []).filter((field) =>
          contractFields.includes(field),
        )}
      />
    </SettingsPageShell>
  );
}
