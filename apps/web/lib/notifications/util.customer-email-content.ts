import {
  CUSTOMER_EMAIL_OLDER_CONTENT,
  type CustomerNotificationEventType,
  type CustomerNotificationTemplate,
  type EmailCustomContent,
} from "@louez/types";

/** The store's own words for a customer email, as the email settings saved them before templates. */
export interface LegacyCustomerEmailSettings {
  confirmationContent?: EmailCustomContent;
  rejectionContent?: EmailCustomContent;
  requestAcceptedContent?: EmailCustomContent;
  requestReceivedContent?: EmailCustomContent;
  pickupReminderContent?: EmailCustomContent;
  returnReminderContent?: EmailCustomContent;
}

/** The e-mail as the store edited it, for a customer who reads its language. */
export const storeEmailContent = (
  template: CustomerNotificationTemplate | undefined,
  locale: string,
): EmailCustomContent | undefined =>
  template?.email?.locale === locale
    ? { subject: template.email.subject, document: template.email.document }
    : undefined;

/**
 * What the store set for an event's e-mail: the e-mail it edited, else the
 * store's template for the event when it has one, else what the older
 * email settings saved. Shared by the dispatcher and the template preview.
 */
export function mergeTemplateWithLegacy(
  eventType: CustomerNotificationEventType,
  customTemplate: CustomerNotificationTemplate | undefined,
  emailSettings: LegacyCustomerEmailSettings | null | undefined,
  locale: string,
): EmailCustomContent | undefined {
  const edited = storeEmailContent(customTemplate, locale);
  if (edited) return edited;

  // If we have new custom template, use it
  if (customTemplate) {
    return {
      subject: customTemplate.subject,
      message: customTemplate.emailMessage,
    };
  }

  // Fall back to legacy emailSettings
  // A quote accepted sends the request-accepted email, and so its saved words.
  const legacyKey =
    CUSTOMER_EMAIL_OLDER_CONTENT[
      eventType === "customer_quote_accepted" ? "customer_request_accepted" : eventType
    ];
  return legacyKey ? emailSettings?.[legacyKey] : undefined;
}
