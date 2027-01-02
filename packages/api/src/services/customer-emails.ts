import { db, mergeStoreRow, type StoreJson, type StoreRowUpdate } from "@louez/db";
import {
  CUSTOMER_EMAIL_OLDER_CONTENT,
  normalizeEmailDocument,
  withCustomerNotificationDefaults,
  type CustomerNotificationTemplate,
  type EmailTemplateKey,
} from "@louez/types";
import { isOwnedImageUrl } from "@louez/validations";

import type { SaveCustomerEmailInput, SaveEmailDesignInput } from "../contracts/customer-emails";
import { onlineStoreErrors } from "../contracts/online-store";
import { ApiServiceError } from "./errors";

/** The e-mails a store's customers get, as the store edits them. */

async function merge(storeId: string, build: (current: StoreJson) => StoreRowUpdate) {
  const saved = await mergeStoreRow(db, storeId, (current) => ({ set: build(current) }));
  if (!saved) throw new ApiServiceError("NOT_FOUND", "errors.storeNotFound");
}

/** With what the column holds from the start, for a store saved before it had one. */
const emailSettingsOf = (current: StoreJson) => ({
  confirmationEnabled: true,
  reminderPickupEnabled: true,
  reminderReturnEnabled: true,
  replyToEmail: null,
  ...current.emailSettings,
});

const withTemplate = (
  current: StoreJson,
  key: EmailTemplateKey,
  template: CustomerNotificationTemplate,
) => {
  const settings = withCustomerNotificationDefaults(current.customerNotificationSettings);
  return { ...settings, templates: { ...settings.templates, [key]: template } };
};

export const saveCustomerEmail = (storeId: string, { template, email }: SaveCustomerEmailInput) =>
  merge(storeId, (current) => ({
    customerNotificationSettings: withTemplate(current, template, {
      ...current.customerNotificationSettings?.templates?.[template],
      email: { ...email, document: normalizeEmailDocument(template, email.document) },
    }),
  }));

/** Back to the standard e-mail: what the store wrote goes, in every form it was saved in. Its SMS stays. */
export const resetCustomerEmail = (storeId: string, key: EmailTemplateKey) =>
  merge(storeId, (current) => {
    const smsMessage = current.customerNotificationSettings?.templates?.[key]?.smsMessage;
    const older = CUSTOMER_EMAIL_OLDER_CONTENT[key];
    return {
      customerNotificationSettings: withTemplate(current, key, smsMessage ? { smsMessage } : {}),
      ...(older && { emailSettings: { ...emailSettingsOf(current), [older]: undefined } }),
    };
  });

export const saveEmailDesign = (storeId: string, design: SaveEmailDesignInput) =>
  merge(storeId, (current) => {
    const isNewLogo = design.logoUrl && design.logoUrl !== current.emailSettings?.design?.logoUrl;
    if (isNewLogo && !isOwnedImageUrl(design.logoUrl!, `${storeId}/logo`)) {
      throw onlineStoreErrors.imageNotOwned(design.logoUrl!);
    }
    return { emailSettings: { ...emailSettingsOf(current), design } };
  });
