import { render } from "@react-email/render";
import type { ReactElement } from "react";

import type {
  CustomerNotificationTemplate,
  CustomerTemplateNotificationEventType,
  EmailCustomContent,
  EmailDesign,
  EmailTemplateKey,
} from "@louez/types";

import {
  mergeTemplateWithLegacy,
  type LegacyCustomerEmailSettings,
} from "@/lib/notifications/util.customer-email-content";

import type { ComposeStore, ComposedEmail } from "./compose";
import { getEmailTranslations, type EmailLocale } from "./i18n";
import { emailColorOf, emailDesignOf } from "./look";
import type { EmailItem } from "./templates/components";
import { customerEmailSubject, type CustomerEmailProps } from "./templates/customer-email";
import { DepositAuthorizationRequestEmail } from "./templates/deposit-authorization-request";
import { PartialReturnEmail } from "./templates/partial-return";
import { PaymentRequestEmail } from "./templates/payment-request";
import { QuoteSentEmail } from "./templates/quote-sent";
import { ReminderPickupEmail } from "./templates/reminder-pickup";
import { ReminderReturnEmail } from "./templates/reminder-return";
import { RequestAcceptedEmail } from "./templates/request-accepted";
import { RequestReceivedEmail } from "./templates/request-received";
import { RequestRejectedEmail } from "./templates/request-rejected";
import { ReservationCancelledEmail } from "./templates/reservation-cancelled";
import { ReservationCompletedEmail } from "./templates/reservation-completed";
import { ReservationConfirmationEmail } from "./templates/reservation-confirmation";
import { ReservationDocumentsEmail } from "./templates/reservation-documents";
import { ThankYouReviewEmail } from "./templates/thank-you-review";
import { toReservationEmailPlacesSource } from "./util.reservation-email-details";

/** An event whose email the store can preview while it edits its template. */
export type CustomerNotificationPreviewEvent =
  | CustomerTemplateNotificationEventType
  | "thank_you_review";

export interface CustomerNotificationPreviewInput {
  eventType: CustomerNotificationPreviewEvent;
  /** The store as its emails show it; `emailSettings` holds what it saved before templates. */
  store: ComposeStore & {
    /** Resolved by the caller (`resolveEmailLogo(…, { preview: true })`). */
    logoUrl: string | null;
    emailSettings?: (LegacyCustomerEmailSettings & { design?: EmailDesign }) | null;
  };
  /** The template being edited, saved or not; none falls back as the send does. */
  template?: Pick<CustomerNotificationTemplate, "subject" | "emailMessage" | "email">;
  /** The lines the sample reservation lists: a few of the store's own products. */
  items: EmailItem[];
  locale: EmailLocale;
  /** When the sample reservation starts from; now by default. */
  now?: Date;
}

const SAMPLE_CUSTOMER = { firstName: "Alex", lastName: "Martin", email: "alex@example.com" };
const SAMPLE_NUMBER = "1042";
/** Links of a preview lead nowhere: nothing is minted for an email nobody receives. */
const SAMPLE_URL = "#";
const DAY_MS = 86_400_000;

/** A sample stay: three days from now, picked up at 09:00 and back two days later at 18:00 UTC. */
const samplePeriod = (now: Date) => {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + 3 * DAY_MS;
  return {
    startDate: new Date(day + 9 * 3_600_000),
    endDate: new Date(day + 2 * DAY_MS + 18 * 3_600_000),
  };
};

interface SampleEmailParams {
  store: CustomerNotificationPreviewInput["store"];
  content: EmailCustomContent | undefined;
  items: EmailItem[];
  locale: EmailLocale;
  now?: Date;
}

const sampleProps = ({ store, locale }: Pick<SampleEmailParams, "store" | "locale">) => ({
  storeName: store.name,
  logoUrl: store.logoUrl,
  primaryColor: emailColorOf(store),
  design: emailDesignOf(store),
  storeAddress: store.address,
  storeEmail: store.email,
  storePhone: store.phone,
  storeTimezone: store.settings?.timezone,
  storeCountry: store.settings?.country,
  customerFirstName: SAMPLE_CUSTOMER.firstName,
  reservationNumber: SAMPLE_NUMBER,
  locale,
});

/**
 * One of the e-mails the store edits, for a sample reservation of its own
 * products. Its props hold what the editor draws: the values of the
 * placeholders and the blocks.
 */
export const sampleCustomerEmail = (
  key: EmailTemplateKey,
  { store, content, items, locale, now = new Date() }: SampleEmailParams,
): ReactElement<CustomerEmailProps> => {
  const { startDate, endDate } = samplePeriod(now);
  const currency = store.settings?.currency || "EUR";
  const total = items.reduce((sum, item) => sum + item.totalPrice, 0);
  const shared = { ...sampleProps({ store, locale }), customContent: content };
  const period = { startDate, endDate };
  const priced = { items, subtotal: total, total, currency };
  // The sample is picked up and brought back at the store, at its address.
  const atStore = toReservationEmailPlacesSource({ placesRecorded: true });

  switch (key) {
    case "customer_request_received":
      return RequestReceivedEmail({ ...shared, ...period });
    case "customer_request_accepted":
      return RequestAcceptedEmail({
        ...shared,
        ...period,
        ...priced,
        reservationUrl: SAMPLE_URL,
        contractUrl: SAMPLE_URL,
      });
    case "customer_request_rejected":
      return RequestRejectedEmail(shared);
    case "customer_reservation_confirmed":
      return ReservationConfirmationEmail({
        ...shared,
        ...period,
        ...priced,
        items: items.map((item) => ({ ...item, unitPrice: item.totalPrice / item.quantity })),
        reservationUrl: SAMPLE_URL,
        contractSignatureUrl: SAMPLE_URL,
      });
    case "customer_reservation_cancelled":
      return ReservationCancelledEmail({
        ...shared,
        ...period,
        items,
        storefrontUrl: SAMPLE_URL,
      });
    case "customer_reservation_completed":
      return ReservationCompletedEmail({ ...shared, ...period, storefrontUrl: SAMPLE_URL });
    case "customer_reminder_pickup":
      return ReminderPickupEmail({
        ...shared,
        ...atStore,
        startDate,
        reservationUrl: SAMPLE_URL,
        contractSignatureUrl: SAMPLE_URL,
      });
    case "customer_reminder_return":
      return ReminderReturnEmail({ ...shared, ...atStore, endDate });
    case "customer_partial_return":
      return PartialReturnEmail({
        ...shared,
        endDate,
        returnedAt: now,
        returned: items.slice(0, 1),
        stillOut: items.slice(1),
        depositHeld: false,
      });
    case "customer_payment_requested":
      // What the payment is for comes with each request; the sample names none.
      return PaymentRequestEmail({
        ...shared,
        amount: total,
        description: "",
        paymentUrl: SAMPLE_URL,
        currency,
      });
    case "customer_deposit_authorization_requested":
      return DepositAuthorizationRequestEmail({
        ...shared,
        depositAmount: total,
        authorizationUrl: SAMPLE_URL,
        currency,
      });
    case "customer_quote_sent":
      return QuoteSentEmail({ ...shared, ...period, ...priced, reservationUrl: SAMPLE_URL });
    case "documents":
      return ReservationDocumentsEmail({
        ...shared,
        reservationUrl: SAMPLE_URL,
        documents: [
          { key: "contract", name: "contract", number: null },
          { key: "invoice", name: "invoice", number: null },
        ],
      });
  }
};

/**
 * The email a customer notification event sends, composed as its send
 * composes it (`dispatchCustomerNotification` → `lib/email/send.ts`), with
 * the store's branding, a sample reservation of its own products and the
 * template being edited: what "Personnaliser le modèle" shows before saving.
 *
 * The content follows the send's rule (`mergeTemplateWithLegacy`): the
 * template when there is one, else the older email settings. The review
 * request takes the Review Booster template it is given the same way.
 */
export function composeCustomerNotificationPreview({
  eventType,
  store,
  template,
  items,
  locale,
  now = new Date(),
}: CustomerNotificationPreviewInput): ComposedEmail {
  if (eventType === "thank_you_review") {
    // As lib/review-booster/automation.ts sends it: the template's subject and message.
    const review = template && { subject: template.subject, message: template.emailMessage };
    const withNumber = (subject: string) => subject.replaceAll("{number}", SAMPLE_NUMBER);
    return {
      subject: review?.subject
        ? withNumber(review.subject)
        : `${withNumber(getEmailTranslations(locale).thankYouReview.subject)} - ${store.name}`,
      element: ThankYouReviewEmail({
        ...sampleProps({ store, locale }),
        ...samplePeriod(now),
        reviewUrl: SAMPLE_URL,
        customContent: review,
      }),
    };
  }

  const element = sampleCustomerEmail(
    // A quote accepted takes the request-accepted email, with its own content.
    eventType === "customer_quote_accepted" ? "customer_request_accepted" : eventType,
    {
      store,
      content: mergeTemplateWithLegacy(eventType, template, store.emailSettings, locale),
      items,
      locale,
      now,
    },
  );
  return { subject: customerEmailSubject(element), element };
}

/** {@link composeCustomerNotificationPreview}, rendered: the subject line and the email's HTML. */
export async function renderCustomerNotificationPreview(
  input: CustomerNotificationPreviewInput,
): Promise<{ subject: string; html: string }> {
  const { subject, element } = composeCustomerNotificationPreview(input);
  return { subject, html: await render(element) };
}
