import { db, instanceSmtp } from "@louez/db";
import { refreshStoredSmtp, setStoredSmtpSource, type SmtpConfig } from "@louez/email";
import { eq } from "drizzle-orm";

import { decryptIntegrationSecret } from "@/lib/integrations/credentials";

/** The instance has one transport: one row. */
export const INSTANCE_SMTP_ID = "default";

export const smtpSender = (name: string, address: string) =>
  `"${name.replace(/["<>\\\r\n]/g, "")}" <${address}>`;

/** The saved settings without the password, for the settings page. */
export async function readSavedSmtp() {
  const [row] = await db
    .select({
      host: instanceSmtp.host,
      port: instanceSmtp.port,
      username: instanceSmtp.username,
      fromName: instanceSmtp.fromName,
      fromAddress: instanceSmtp.fromAddress,
    })
    .from(instanceSmtp)
    .where(eq(instanceSmtp.id, INSTANCE_SMTP_ID))
    .limit(1);
  return row ?? null;
}

export async function loadStoredSmtp(): Promise<SmtpConfig | null> {
  const [row] = await db
    .select()
    .from(instanceSmtp)
    .where(eq(instanceSmtp.id, INSTANCE_SMTP_ID))
    .limit(1);
  if (!row) return null;
  return {
    host: row.host,
    port: row.port,
    secure: row.port === 465,
    user: row.username,
    password: decryptIntegrationSecret(row.encryptedPassword),
    from: smtpSender(row.fromName, row.fromAddress),
  };
}

/** Tells the transport where the saved settings are, and reads them once: at startup. */
export async function primeStoredSmtp() {
  setStoredSmtpSource(loadStoredSmtp);
  await refreshStoredSmtp();
}
