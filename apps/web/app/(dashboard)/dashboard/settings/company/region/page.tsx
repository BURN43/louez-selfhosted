import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { countUpcomingReservations } from "@louez/api/services/store-timezone";
import { db } from "@louez/db";

import { SettingsPageShell } from "@/components/dashboard/settings-page-shell";
import { getCurrentStore } from "@/lib/store-context";

import { CompanySettingsForm } from "../../company-settings-form";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/** Country, time zone and currency, where the company page holds the company's own details. */
export default async function CompanyRegionPage() {
  const store = await getCurrentStore();
  if (!store) {
    redirect("/onboarding");
  }

  const [t, upcomingReservationCount] = await Promise.all([
    getTranslations("dashboard.settings.companyIdentity"),
    countUpcomingReservations(db, store.id),
  ]);

  return (
    <SettingsPageShell
      title={t("region.title")}
      back={{ href: "/dashboard/settings/company", label: t("title") }}
    >
      <CompanySettingsForm
        settings={store.settings}
        storeAddress={store.address}
        upcomingReservationCount={upcomingReservationCount}
        showBillingAddress={false}
      />
    </SettingsPageShell>
  );
}
