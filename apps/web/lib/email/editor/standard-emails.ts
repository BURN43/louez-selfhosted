import type {
  EmailBlockId,
  EmailCustomContent,
  EmailDocument,
  EmailNode,
  EmailTemplateKey,
} from "@louez/types";

import { getEmailTranslations, type EmailLocale } from "../i18n";
import { parseEmailText } from "./text";

/** A payment the store asks for by hand reads differently: no link to pay online. */
export type StandardEmailKey = EmailTemplateKey | "manual_payment_request";

type Messages = ReturnType<typeof getEmailTranslations>;
/** The words an older setting replaces, each already the store's or the standard. */
interface Words {
  greeting: EmailNode;
  /** The message the store added before it could edit the whole e-mail. */
  message: EmailNode[];
  /** The closing lines: the store's own, else these above its name. */
  closing: (words: string) => EmailNode;
}

const title = (text: string): EmailNode => ({ type: "heading", content: parseEmailText(text) });
const p = (text: string): EmailNode => ({ type: "paragraph", content: parseEmailText(text) });
const block = (id: EmailBlockId): EmailNode => ({ type: "block", attrs: { id, hidden: false } });
const hidden = (id: EmailBlockId): EmailNode => ({ type: "block", attrs: { id, hidden: true } });

/** The standard e-mails: what goes out when the store changed nothing. */
const STANDARD: Record<StandardEmailKey, (t: Messages, words: Words) => EmailNode[]> = {
  customer_request_received: ({ requestReceived: m }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(`${m.body} ${m.review}`),
    ...message,
    block("booking"),
    p(m.confirmation),
    closing(m.seeYouSoon),
    hidden("contact"),
  ],
  customer_request_accepted: ({ requestAccepted: m, common }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("booking"),
    block("button"),
    block("legal"),
    closing(common.regards),
    hidden("contact"),
  ],
  customer_request_rejected: ({ requestRejected: m, common }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    p(m.contactForAlternative),
    block("contact"),
    closing(common.regards),
  ],
  customer_reservation_confirmed: (
    { confirmReservation: m, common },
    { greeting, message, closing },
  ) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("booking"),
    block("button"),
    block("contract"),
    closing(common.regards),
    hidden("contact"),
  ],
  customer_reminder_pickup: ({ reminderPickup: m }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("booking"),
    p(`${m.dontForget} ${m.bringId}, ${m.bringConfirmation}`),
    block("button"),
    block("contract"),
    closing(m.seeTomorrow),
    hidden("contact"),
  ],
  customer_reminder_return: ({ reminderReturn: m }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("booking"),
    p(m.returnInfo),
    closing(m.thanks),
    hidden("contact"),
  ],
  customer_partial_return: ({ partialReturn: m, common }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("returned"),
    p(m.priceUnchanged),
    p(m.contactForQuestions),
    block("contact"),
    closing(common.regards),
  ],
  customer_reservation_completed: ({ reservationCompleted: m }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    p(m.thankYouMessage),
    block("shop"),
    closing(m.seeYouSoon),
    hidden("booking"),
    hidden("contact"),
  ],
  customer_reservation_cancelled: (
    { reservationCancelled: m, common },
    { greeting, message, closing },
  ) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("booking"),
    p(m.contactForQuestions),
    block("contact"),
    block("shop"),
    p(m.thankYou),
    closing(common.regards),
  ],
  customer_quote_sent: ({ quoteSent: m, common }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("booking"),
    p(m.expiry),
    block("button"),
    closing(common.regards),
    hidden("contact"),
  ],
  customer_payment_requested: ({ paymentRequest: m, common }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("amount"),
    block("button"),
    closing(common.regards),
    hidden("contact"),
  ],
  manual_payment_request: ({ paymentRequest: m, common }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.manualBody),
    ...message,
    block("amount"),
    p(m.payPromptly),
    block("button"),
    closing(common.regards),
  ],
  customer_deposit_authorization_requested: (
    { depositAuthorizationRequest: m, common },
    { greeting, message, closing },
  ) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("amount"),
    p(
      [m.step1, m.step2, m.step3, m.step4].map((step, index) => `${index + 1}. ${step}`).join("\n"),
    ),
    block("button"),
    closing(common.regards),
    hidden("contact"),
  ],
  documents: ({ documents: m, common }, { greeting, message, closing }) => [
    block("logo"),
    block("status"),
    title(m.title),
    greeting,
    p(m.body),
    ...message,
    block("documents"),
    block("button"),
    closing(common.regards),
    hidden("contact"),
  ],
};

/** The standard e-mail, with what the store set before the editor existed in its place. */
export const standardEmailDocument = (
  key: StandardEmailKey,
  locale: EmailLocale,
  older?: EmailCustomContent,
): EmailDocument => {
  const t = getEmailTranslations(locale);
  return {
    type: "doc",
    content: STANDARD[key](t, {
      greeting: p(older?.greeting || t.common.greeting),
      message: older?.message?.trim()
        ? older.message
            .trim()
            .split(/\n{2,}/)
            .map(p)
        : [],
      closing: (words) => p(older?.signature || `${words}\n${t.common.team}`),
    }),
  };
};

const SUBJECTS: Record<StandardEmailKey, (t: Messages) => string> = {
  customer_request_received: (t) => t.requestReceived.subject,
  customer_request_accepted: (t) => t.requestAccepted.subject,
  customer_request_rejected: (t) => t.requestRejected.subject,
  customer_reservation_confirmed: (t) => t.confirmReservation.subject,
  customer_reminder_pickup: (t) => t.reminderPickup.subject,
  customer_reminder_return: (t) => t.reminderReturn.subject,
  customer_partial_return: (t) => t.partialReturn.subject,
  customer_reservation_completed: (t) => t.reservationCompleted.subject,
  customer_reservation_cancelled: (t) => t.reservationCancelled.subject,
  customer_quote_sent: (t) => t.quoteSent.subject,
  customer_payment_requested: (t) => t.paymentRequest.subject,
  manual_payment_request: (t) => t.paymentRequest.subject,
  customer_deposit_authorization_requested: (t) => t.depositAuthorizationRequest.subject,
  documents: (t) => t.documents.subject,
};

/** The standard subject, its placeholders still in it; it ends with the store's name. */
export const standardEmailSubject = (key: StandardEmailKey, locale: EmailLocale): string => {
  const subject = SUBJECTS[key](getEmailTranslations(locale))
    .replaceAll("{date}", "{end}")
    .replaceAll("{store}", "{storeName}");
  return subject.includes("{storeName}") ? subject : `${subject} - {storeName}`;
};
