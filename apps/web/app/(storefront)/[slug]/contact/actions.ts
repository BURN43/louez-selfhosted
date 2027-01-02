"use server";

import { after } from "next/server";

import { z } from "zod";

import { consumeRateLimit } from "@louez/api/platform/rate-limit";
import { keepContactMessage } from "@louez/api/services/service-requests";

import { buildRateLimitKey, checkRateLimit } from "@/lib/customer-auth/rate-limit";
import { getLocaleFromCountry } from "@/lib/email/i18n";
import { sendContactMessageEmail } from "@/lib/email/send";
import { log } from "@/lib/evlog";
import { SERVICE_REQUESTS_PER_STORE, serviceRequestsLimitKey } from "@/lib/service-requests/limits";
import { notifyServiceRequest } from "@/lib/service-requests/notify";
import { getContactRecipient } from "@/lib/storefront/contact-recipient";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import { resolveStoreContactChannels } from "@/lib/storefront/util.store-contact";

import { buildContactMessageSchema } from "./validator.contact";

export type SendContactMessageError = "invalidData" | "unavailable" | "rateLimited" | "generic";

export type SendContactMessageResult = { ok: true } | { ok: false; error: SendContactMessageError };

const inputSchema = z.object({
  storeSlug: z.string().trim().min(1).max(255),
  values: z.unknown(),
});

/**
 * Forwards a contact form message to the store by email, or keeps it in the
 * dashboard when the store has no mailbox. Public, so it
 * checks the form is enabled for that store, validates the message against
 * the store's own rules, drops honeypot hits silently and limits bursts per
 * sender address, like the OTP flow. No IP dimension: reading `headers()`
 * from a module a client component imports makes Next treat the whole
 * contact route as uncached and refuse to prerender it.
 */
export const sendContactMessage = async (rawInput: unknown): Promise<SendContactMessageResult> => {
  const input = inputSchema.safeParse(rawInput);
  if (!input.success) return { ok: false, error: "invalidData" };

  const store = await getStoreBySlug(input.data.storeSlug);
  if (!store) return { ok: false, error: "unavailable" };

  const channels = resolveStoreContactChannels(store);
  if (!channels.form) return { ok: false, error: "unavailable" };

  const parsed = buildContactMessageSchema(channels.form.phoneField).safeParse(input.data.values);
  if (!parsed.success) return { ok: false, error: "invalidData" };

  const values = parsed.data;

  // A filled honeypot is a bot: pretend it worked so it learns nothing.
  if (values.website !== "") return { ok: true };

  const decision = checkRateLimit("contact", buildRateLimitKey(store.id, values.email));
  if (!decision.allowed) {
    return { ok: false, error: "rateLimited" };
  }

  const senderName = `${values.firstName} ${values.lastName}`;
  const senderPhone = values.phone === "" ? null : values.phone;
  const recipient = getContactRecipient(channels.form);

  try {
    if (recipient) {
      await sendContactMessageEmail({
        to: recipient,
        storeId: store.id,
        storeName: store.name,
        senderName,
        senderEmail: values.email,
        senderPhone,
        message: values.message,
        locale: getLocaleFromCountry(store.settings?.country),
      });
      return { ok: true };
    }

    // Anyone can write here under any address: the store's own limit holds.
    const received = await consumeRateLimit(
      serviceRequestsLimitKey(store.id),
      SERVICE_REQUESTS_PER_STORE,
    );
    if (!received.allowed) return { ok: false, error: "rateLimited" };
    const kept = await keepContactMessage(
      { id: store.id, timezone: store.settings?.timezone },
      { name: senderName, email: values.email, phone: senderPhone, message: values.message },
    );
    after(() =>
      notifyServiceRequest(store.id, { ...kept, name: senderName, isMessage: true }).catch(
        (error) => log.error("storefront-contact", `notification failed: ${String(error)}`),
      ),
    );
    return { ok: true };
  } catch (error) {
    log.error(
      "storefront-contact",
      `message to store ${store.id} was not delivered: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { ok: false, error: "generic" };
  }
};
