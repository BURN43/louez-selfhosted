import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { getCompanyIdentity } from "@louez/api/services/company-identity";
import { countUpcomingReservations } from "@louez/api/services/store-timezone";
import { db } from "@louez/db";

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { getCurrentStore } from "@/lib/store-context";

import { isGermanStore } from "@/lib/utils/util.german-store";
import { CompanyIdentityForm } from "./company-identity-form";
import { CompanySettingsForm } from "./company-settings-form";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function CompanySettingsPage() {
  const store = await getCurrentStore();

  if (!store) {
    redirect("/onboarding");
  }

  if (isGermanStore(store.settings)) {
    const [t, identity] = await Promise.all([
      getTranslations("dashboard.settings.companyIdentity"),
      getCompanyIdentity(store.id),
    ]);
    if (!identity) redirect("/onboarding");
    return (
      <SettingsPageShell title={t("title")} description={t("description")}>
        <CompanyIdentityForm identity={identity} />
      </SettingsPageShell>
    );
  }

  const [t, upcomingReservationCount] = await Promise.all([
    getTranslations("dashboard.settings"),
    countUpcomingReservations(db, store.id),
  ]);

  return (
    <SettingsPageShell title={t("company")} description={t("companySettings.description")}>
      <CompanySettingsForm
        settings={store.settings}
        storeAddress={store.address}
        upcomingReservationCount={upcomingReservationCount}
      />
    </SettingsPageShell>
  );
}
