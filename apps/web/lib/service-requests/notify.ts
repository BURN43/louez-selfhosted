import "server-only";

import { eq } from "drizzle-orm";

import { db, isDemoStore, stores } from "@louez/db";

import { env } from "@/env";
import { getEmailTranslations, getLocaleFromCountry } from "@/lib/email/i18n";
import { sendServiceRequestEmail } from "@/lib/email/send";
import { log } from "@/lib/evlog";
import { pushToBrowsers } from "@/lib/notifications/dispatcher";
import { sendNativePush } from "@/lib/push/expo";

/**
 * Tells a store that a customer asks for an offer: an e-mail and a push to its
 * members. A kept contact message (`isMessage`) only pushes: no mail reached the store.
 * Neither says more than who asks; the rest is in the dashboard.
 */
export async function notifyServiceRequest(
  storeId: string,
  request: { id: string; number: string; name: string; isMessage?: boolean },
): Promise<void> {
  // A demo store (lib/demo) sends nothing to anyone.
  if (await isDemoStore(db, storeId)) return;
  const [store] = await db
    .select({ id: stores.id, name: stores.name, email: stores.email, settings: stores.settings })
    .from(stores)
    .where(eq(stores.id, storeId))
    .limit(1);
  if (!store) return;

  const locale = getLocaleFromCountry(store.settings?.country);
  const translations = getEmailTranslations(locale);
  const messages = translations.serviceRequest;
  const url = `/dashboard/services/requests/${request.id}`;
  const payload = request.isMessage
    ? {
        title: translations.contactMessage.subject
          .replace("{name}", request.name)
          .replace("{store}", store.name),
        body: request.number,
      }
    : {
        title: messages.subject,
        body: messages.body.replace("{name}", request.name).replace("{number}", request.number),
      };
  const once = async () => {};
  const sendings = await Promise.allSettled([
    store.email && !request.isMessage
      ? sendServiceRequestEmail({
          to: store.email,
          storeId,
          text: payload.body,
          dashboardUrl: `${env.NEXT_PUBLIC_APP_URL}${url}`,
          locale,
        })
      : undefined,
    pushToBrowsers(storeId, { ...payload, url }, once),
    sendNativePush(
      { ...payload, ttl: 86_400, data: { storeId, event: "service_request", url } },
      once,
    ),
  ]);
  for (const sending of sendings) {
    if (sending.status === "rejected") {
      log.error("service-requests", `notification failed: ${String(sending.reason)}`);
    }
  }
}
