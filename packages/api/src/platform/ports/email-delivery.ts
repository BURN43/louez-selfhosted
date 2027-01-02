import type { SaveEmailDeliveryInput, SmtpProblemKind } from "../../contracts/email-delivery";

/** The instance's own e-mail transport (apps/web lib/email/stored-smtp.ts). */
export interface EmailDeliveryPort {
  /** Whether this user may set it: no SMTP_* variable decides, and they run the instance. */
  isEditable: (actor: { isPlatformAdmin: boolean }) => boolean;
  /** Whether the saved password belongs to this host and user. */
  keepsPassword: (input: Pick<SaveEmailDeliveryInput, "host" | "username">) => Promise<boolean>;
  /** Signs in with the settings and saves them, or says why the server refused. */
  save: (input: SaveEmailDeliveryInput, userId: string) => Promise<SmtpProblemKind | null>;
  remove: () => Promise<void>;
  /** Sends the test message with the transport in force. */
  sendTest: (to: string, storeId: string) => Promise<SmtpProblemKind | null>;
}
