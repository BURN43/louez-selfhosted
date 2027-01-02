import { db, stores, type Transaction } from "@louez/db";
import {
  autoSentDocumentsOf,
  withCustomerNotificationDefaults,
  type AutoSentDocumentType,
} from "@louez/types";
import { eq } from "drizzle-orm";

import { enqueueEffects } from "../platform/effects";

/** Turns the sending of one type of document by itself on or off. */
export async function setDocumentAutoSend(
  storeId: string,
  { type, enabled }: { type: AutoSentDocumentType; enabled: boolean },
) {
  await db.transaction(async (tx) => {
    const [store] = await tx
      .select({ settings: stores.customerNotificationSettings })
      .from(stores)
      .where(eq(stores.id, storeId))
      .for("update");
    const settings = withCustomerNotificationDefaults(store?.settings);
    const others = autoSentDocumentsOf(settings).filter((sent) => sent !== type);
    await tx
      .update(stores)
      .set({
        customerNotificationSettings: {
          ...settings,
          autoSentDocuments: enabled ? [...others, type] : others,
        },
        updatedAt: new Date(),
      })
      .where(eq(stores.id, storeId));
  });
}

interface DocumentEmail {
  storeId: string;
  reservationId: string;
  customerId: string;
  /** What to send of it, once finished: those of one sitting go together. */
  types: readonly AutoSentDocumentType[];
  /** The one document, or null for every finished one of these types. */
  documentId: string | null;
  /** The member asked for it: it goes whatever the store's setting says. */
  asked?: boolean;
}

/**
 * For a write that finishes a document (the last signature, an invoice
 * issued): adds its e-mail to that write's transaction, when the store sends
 * its type by itself or the member asked. The outbox sends it afterwards, so
 * a mail that fails never holds the write back, and what the customer already
 * got is not sent again (apps/web lib/reservations/document-email-effects.ts).
 * Returns the ids for `ports.dispatchEffects`; left alone, the cron sends them.
 */
export async function enqueueDocumentEmail(
  tx: Transaction,
  { customerId, asked = false, ...email }: DocumentEmail,
): Promise<string[]> {
  const [store] = await tx
    .select({ settings: stores.customerNotificationSettings })
    .from(stores)
    .where(eq(stores.id, email.storeId));
  const autoSent = autoSentDocumentsOf(store?.settings);
  if (!asked && !email.types.some((type) => autoSent.includes(type))) return [];
  return enqueueEffects(tx, email.storeId, [
    {
      type: "reservation.documentEmail",
      // One after the other: the second finds what the first one sent.
      orderingKey: `reservation:${email.reservationId}:documents`,
      reservationId: email.reservationId,
      customerId,
      payload: { ...email, types: [...email.types], asked },
    },
  ]);
}
