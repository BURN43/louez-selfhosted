import type { EmailDeliveryPort } from "@louez/api/platform/ports/email-delivery";
import { db, instanceSmtp, stores } from "@louez/db";
import { smtpFromEnv, smtpProblemOf, verifySmtp } from "@louez/email";
import { eq } from "drizzle-orm";

import { isEmailDeliveryEditable } from "@/lib/email/delivery-access";
import { sendDeliveryTestEmail } from "@/lib/email/delivery-test";
import {
  INSTANCE_SMTP_ID,
  loadStoredSmtp,
  primeStoredSmtp,
  readSavedSmtp,
  smtpSender,
} from "@/lib/email/stored-smtp";
import { encryptIntegrationSecret } from "@/lib/integrations/credentials";

/** The instance's own e-mail transport (packages/api routers/dashboard/email-delivery.ts). */
export const emailDeliveryPort: EmailDeliveryPort = {
  isEditable: ({ isPlatformAdmin }) =>
    smtpFromEnv() === null && isEmailDeliveryEditable(isPlatformAdmin),
  keepsPassword: async ({ host, username }) => {
    const saved = await readSavedSmtp();
    return saved !== null && saved.host === host && saved.username === username;
  },
  save: async ({ password, ...input }, userId) => {
    const secret = password || (await loadStoredSmtp())?.password || "";
    try {
      await verifySmtp({
        host: input.host,
        port: input.port,
        secure: input.port === 465,
        user: input.username,
        password: secret,
        from: smtpSender(input.fromName, input.fromAddress),
      });
    } catch (error) {
      return smtpProblemOf(error);
    }
    const values = {
      ...input,
      encryptedPassword: encryptIntegrationSecret(secret).encrypted,
      updatedByUserId: userId,
      updatedAt: new Date(),
    };
    await db
      .insert(instanceSmtp)
      .values({ id: INSTANCE_SMTP_ID, ...values })
      .onDuplicateKeyUpdate({ set: values });
    await primeStoredSmtp();
    return null;
  },
  remove: async () => {
    await db.delete(instanceSmtp).where(eq(instanceSmtp.id, INSTANCE_SMTP_ID));
    await primeStoredSmtp();
  },
  sendTest: async (to, storeId) => {
    const store = await db.query.stores.findFirst({ where: eq(stores.id, storeId) });
    if (!store) return "unknown";
    try {
      await sendDeliveryTestEmail(to, store);
      return null;
    } catch (error) {
      return smtpProblemOf(error);
    }
  },
};
