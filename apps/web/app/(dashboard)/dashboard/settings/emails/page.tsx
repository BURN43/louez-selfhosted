import { redirect } from "next/navigation";

import { isEmailConfigured } from "@louez/email";
import { EMAIL_TEMPLATE_KEYS, withCustomerNotificationDefaults } from "@louez/types";

import { localeNames } from "@/i18n/config";
import { isEmailDeliveryEditable } from "@/lib/email/delivery-access";
import { loadSampleEmailItems } from "@/lib/email/editor/sample-items";
import { getLocaleFromCountry } from "@/lib/email/i18n";
import { resolveEmailLogo } from "@/lib/email/logo";
import { isCurrentUserPlatformAdmin } from "@/lib/platform-admin";
import { getCurrentStore } from "@/lib/store-context";
import { getLogoForLightBackground } from "@louez/utils";

import { CustomerEmailsSettings } from "./customer-emails-settings";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default async function CustomerEmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ mail?: string }>;
}) {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");

  const { mail } = await searchParams;
  const locale = getLocaleFromCountry(store.settings?.country);
  const preview = { preview: true } as const;
  const [logo, items, isPlatformAdmin] = await Promise.all([
    resolveEmailLogo(getLogoForLightBackground(store), preview),
    loadSampleEmailItems(store.id),
    isCurrentUserPlatformAdmin(),
  ]);

  return (
    <CustomerEmailsSettings
      opened={EMAIL_TEMPLATE_KEYS.find((key) => key === mail) ?? null}
      store={{
        name: store.name,
        email: store.email,
        phone: store.phone,
        address: store.address,
        theme: store.theme,
        settings: {
          currency: store.settings?.currency,
          country: store.settings?.country,
          timezone: store.settings?.timezone,
        },
        emailSettings: store.emailSettings,
        logoUrl: logo.url,
      }}
      settings={withCustomerNotificationDefaults(store.customerNotificationSettings)}
      items={items}
      locale={locale}
      languageName={localeNames[locale]}
      delivery={
        isEmailConfigured()
          ? "ready"
          : isEmailDeliveryEditable(isPlatformAdmin)
            ? "toSetUp"
            : "missing"
      }
    />
  );
}
