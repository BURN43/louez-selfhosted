import { isEmailConfigured } from "@louez/email";

import type { StoreContactChannels } from "./util.store-contact";

/**
 * Where the contact form's messages are mailed, or null when nobody would get
 * them: the store has no address, or this instance sends no e-mail. They are
 * then kept in the dashboard instead.
 */
export const getContactRecipient = (form: NonNullable<StoreContactChannels["form"]>) =>
  isEmailConfigured() ? form.recipient : null;
