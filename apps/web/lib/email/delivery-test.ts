import "server-only";

import { render } from "@react-email/render";
import { getLogoForLightBackground } from "@louez/utils";

import { sendEmail } from "./client";
import { getEmailTranslations, getLocaleFromCountry } from "./i18n";
import { resolveEmailLogo } from "./logo";
import { DeliveryTestEmail } from "./templates/delivery-test";

interface TestStore {
  name: string;
  logoUrl: string | null;
  darkLogoUrl?: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  theme?: { mode?: "light" | "dark"; primaryColor?: string } | null;
  settings?: { country?: string } | null;
}

/** The message "Send a test e-mail" sends: it only says that it arrived. */
export async function sendDeliveryTestEmail(to: string, store: TestStore) {
  const locale = getLocaleFromCountry(store.settings?.country);
  const logo = await resolveEmailLogo(getLogoForLightBackground(store));
  await sendEmail({
    to,
    subject: getEmailTranslations(locale).deliveryTest.subject,
    html: await render(
      DeliveryTestEmail({
        storeName: store.name,
        logoUrl: logo.url,
        storeEmail: store.email,
        storePhone: store.phone,
        storeAddress: store.address,
        locale,
      }),
    ),
    attachments: logo.attachments,
    fromName: store.name,
  });
}
