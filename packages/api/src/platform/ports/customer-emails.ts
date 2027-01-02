import type { SaveCustomerEmailInput } from "../../contracts/customer-emails";

/** The customer e-mails, which the app renders and sends (apps/web lib/email). */
export interface CustomerEmailsPort {
  /** Sends the e-mail being edited, filled with a sample booking; false when it did not go. */
  sendSample: (input: SaveCustomerEmailInput, to: string, storeId: string) => Promise<boolean>;
}
