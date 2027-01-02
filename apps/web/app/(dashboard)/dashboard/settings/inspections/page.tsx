import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { and, eq } from "drizzle-orm";

import { listInspectionChecklists } from "@louez/api/services/inspection-checklists";
import { categories, db, inspectionTemplates, products } from "@louez/db";

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { getCurrentStore } from "@/lib/store-context";
import { InspectionChecklistEditor } from "./inspection-checklist-editor";
import { InspectionSettingsForm } from "./inspection-settings-form";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function InspectionSettingsPage() {
  const store = await getCurrentStore();

  if (!store) {
    redirect("/onboarding");
  }

  const [t, checklists, categoryRows, productRows] = await Promise.all([
    getTranslations("dashboard.settings"),
    listInspectionChecklists(store.id),
    db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .where(eq(categories.storeId, store.id)),
    db
      .select({ id: products.id, name: products.name })
      .from(products)
      .innerJoin(inspectionTemplates, eq(inspectionTemplates.productId, products.id))
      .where(and(eq(products.storeId, store.id), eq(inspectionTemplates.storeId, store.id))),
  ]);

  return (
    <SettingsPageShell title={t("inspection.title")} description={t("inspection.description")}>
      {store.settings?.inspection?.enabled ? (
        <InspectionChecklistEditor
          checklists={checklists}
          targetNames={Object.fromEntries(
            [...categoryRows, ...productRows].map(({ id, name }) => [id, name]),
          )}
        />
      ) : null}
      <InspectionSettingsForm store={store} />
    </SettingsPageShell>
  );
}
