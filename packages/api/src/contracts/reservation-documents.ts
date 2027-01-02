import { z } from "zod";

import { AUTO_SENT_DOCUMENT_TYPES, RESERVATION_DOCUMENT_NAMES } from "@louez/types";

import { apiError } from "../platform/errors";

/** Sending a reservation's documents to the customer by e-mail. */

const id = z.string().regex(/^[A-Za-z0-9_-]{21}$/);
const documentKey = z.string().regex(/^[a-z_]{1,40}:[A-Za-z0-9_-]{1,21}$/);

/** All attachments of one e-mail, before encoding: what every mail provider takes. */
export const MAX_DOCUMENTS_BYTES = 8 * 1024 * 1024;

const documentName = z.enum(RESERVATION_DOCUMENT_NAMES);
const document = z.object({
  key: z.string(),
  name: documentName,
  number: z.string().nullable(),
});

export const listReservationDocumentsInput = z.object({ reservationId: id });
export const listReservationDocumentsOutput = z.object({
  /** False while this instance has no mailbox to send from. */
  canSend: z.boolean(),
  to: z.string(),
  customerId: z.string(),
  documents: z.array(
    document.extend({
      /** Signed by everyone who signs it, or issued. */
      finishedAt: z.date().nullable(),
      href: z.string(),
    }),
  ),
  /** An e-mail with documents is about to go out by itself. */
  isWaiting: z.boolean(),
  /** What was sent, newest first. */
  sent: z.array(
    z.object({
      id: z.string(),
      sentAt: z.date(),
      to: z.string(),
      /** The member who sent it; null for one sent automatically. */
      by: z.string().nullable(),
      status: z.enum(["sent", "sending", "failed"]),
      documents: z.array(document),
    }),
  ),
});
export type ReservationDocuments = z.infer<typeof listReservationDocumentsOutput>;

export const sendReservationDocumentsInput = z.object({
  /** Made when the dialog opens: the same send pressed twice goes out once. */
  sendId: id,
  reservationId: id,
  documents: z.array(documentKey).min(1).max(20),
  to: z.email().max(255),
  message: z.string().trim().max(2000),
});
export type SendReservationDocumentsInput = z.infer<typeof sendReservationDocumentsInput>;
export const sendReservationDocumentsOutput = z.object({ to: z.string() });

export const setDocumentAutoSendInput = z.object({
  type: z.enum(AUTO_SENT_DOCUMENT_TYPES),
  enabled: z.boolean(),
});
export const setDocumentAutoSendOutput = z.object({ ok: z.literal(true) });

export type DocumentEmailProblem =
  | "reservation_gone"
  | "not_configured"
  | "document_gone"
  | "too_large"
  | "already_sending"
  | "failed";

const message = "The documents were not sent.";

export const documentEmailErrors = {
  not_configured: () =>
    apiError("CONFLICT", "DOCUMENT_EMAIL_NOT_CONFIGURED", {
      message,
      i18nKey: "errors.documentEmail.notConfigured",
    }),
  document_gone: () =>
    apiError("NOT_FOUND", "DOCUMENT_EMAIL_DOCUMENT_GONE", {
      message,
      i18nKey: "errors.documentEmail.documentGone",
    }),
  too_large: () =>
    apiError("CONFLICT", "DOCUMENT_EMAIL_TOO_LARGE", {
      message,
      i18nKey: "errors.documentEmail.tooLarge",
    }),
  already_sending: () =>
    apiError("CONFLICT", "DOCUMENT_EMAIL_ALREADY_SENDING", {
      message,
      i18nKey: "errors.documentEmail.alreadySending",
    }),
  failed: () =>
    apiError("CONFLICT", "DOCUMENT_EMAIL_FAILED", {
      message,
      i18nKey: "errors.documentEmail.failed",
    }),
  tooMany: () =>
    apiError("TOO_MANY_REQUESTS", "DOCUMENT_EMAIL_TOO_MANY", {
      message,
      i18nKey: "errors.documentEmail.tooMany",
    }),
};
