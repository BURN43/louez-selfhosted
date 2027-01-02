import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { storeIssuesInvoices } from "@/lib/export/invoices";
import { getCurrentStore } from "@/lib/store-context";
import { ExportForm } from "./export-form";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function ExportSettingsPage() {
  const store = await getCurrentStore();

  if (!store) {
    redirect("/onboarding");
  }

  const [t, hasInvoices] = await Promise.all([
    getTranslations("dashboard.settings"),
    storeIssuesInvoices(store.id, store.settings),
  ]);

  return (
    <SettingsPageShell title={t("export.title")} description={t("export.description")}>
      <ExportForm timezone={store.settings?.timezone} hasInvoices={hasInvoices} />
    </SettingsPageShell>
  );
}
