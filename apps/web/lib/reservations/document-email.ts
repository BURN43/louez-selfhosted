import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";

import {
  MAX_DOCUMENTS_BYTES,
  type DocumentEmailProblem,
} from "@louez/api/contracts/reservation-documents";
import { apiEffects, db, emailLogs, reservations, users } from "@louez/db";
import { isEmailConfigured } from "@louez/email";
import type { SentReservationDocument } from "@louez/types";

import { isPlaceholderCustomerEmail } from "@/components/dashboard/util.advisor-conversation";
import type { EmailAttachment } from "@/lib/email/client";
import { resolveReservationEmailLocale } from "@/lib/email/i18n";
import { composeDocumentsEmail } from "@/lib/email/documents-email";
import { sendEmail } from "@/lib/email/client";
import { log } from "@/lib/evlog";
import { getStorefrontUrl } from "@/lib/storefront-url";
import { sendForReservation } from "@/lib/test-reservations/message-policy";

import { listReservationDocuments, readReservationDocument } from "./reservation-documents";

/** A send that has not ended after this long was cut off: it may be tried again. */
const SENDING_MS = 5 * 60_000;
const TEMPLATE_TYPE = "documents";

const loadReservation = (storeId: string, reservationId: string) =>
  db.query.reservations.findFirst({
    where: and(eq(reservations.id, reservationId), eq(reservations.storeId, storeId)),
    with: { store: true, customer: true },
  });

/** The documents there are to send, and every e-mail that took some with it. */
export async function readReservationDocumentEmails(scope: {
  storeId: string;
  reservationId: string;
}) {
  const reservation = await loadReservation(scope.storeId, scope.reservationId);
  if (!reservation) return null;
  const [documents, waiting, sent] = await Promise.all([
    listReservationDocuments(scope),
    db
      .select({ id: apiEffects.id })
      .from(apiEffects)
      .where(
        and(
          eq(apiEffects.reservationId, scope.reservationId),
          eq(apiEffects.type, "reservation.documentEmail"),
          inArray(apiEffects.status, ["pending", "running"]),
        ),
      )
      .limit(1),
    db
      .select({
        id: emailLogs.id,
        sentAt: emailLogs.sentAt,
        to: emailLogs.to,
        status: emailLogs.status,
        documents: emailLogs.documents,
        name: users.name,
        email: users.email,
      })
      .from(emailLogs)
      .leftJoin(users, eq(users.id, emailLogs.sentByUserId))
      .where(
        and(
          eq(emailLogs.storeId, scope.storeId),
          eq(emailLogs.reservationId, scope.reservationId),
          isNotNull(emailLogs.documents),
        ),
      )
      .orderBy(desc(emailLogs.sentAt))
      .limit(50),
  ]);
  return {
    canSend: isEmailConfigured(),
    // A phone customer has no address of their own: nothing to prefill.
    to: isPlaceholderCustomerEmail(reservation.customer.email) ? "" : reservation.customer.email,
    customerId: reservation.customerId,
    documents,
    isWaiting: isEmailConfigured() && waiting.length > 0,
    sent: sent.map(({ name, email, documents: attached, status, ...row }) => ({
      ...row,
      by: name || email,
      documents: attached ?? [],
      status:
        status === "sent"
          ? ("sent" as const)
          : status === "sending" && !isCutOff(row.sentAt)
            ? ("sending" as const)
            : ("failed" as const),
    })),
  };
}

const isCutOff = (sentAt: Date) => Date.now() - sentAt.getTime() > SENDING_MS;

interface DocumentEmail {
  /** The id of the e-mail's log row: one id goes out once. */
  logId: string;
  storeId: string;
  reservationId: string;
  /** Keys as `listReservationDocuments` names them. */
  documents: string[];
  to: string;
  message: string;
  /** Null for one sent by itself. */
  userId: string | null;
}

type Claim = { problem: DocumentEmailProblem | null } | "claimed";

/**
 * Takes the row before anything is sent. Pressed twice, or sent again after a
 * lost answer, the second run finds it: sent is done, still running waits,
 * failed or cut off is taken over.
 */
async function claim(
  { logId, storeId, reservationId, to, userId }: DocumentEmail,
  customerId: string,
  documents: SentReservationDocument[],
  subject: string,
): Promise<Claim> {
  return db.transaction(async (tx) => {
    const values = {
      storeId,
      reservationId,
      customerId,
      to,
      subject: subject.slice(0, 500),
      templateType: TEMPLATE_TYPE,
      status: "sending",
      error: null,
      sentByUserId: userId,
      documents,
      sentAt: new Date(),
    };
    const [inserted] = await tx
      .insert(emailLogs)
      .ignore()
      .values({ id: logId, ...values });
    if (inserted.affectedRows === 1) return "claimed";
    const [row] = await tx.select().from(emailLogs).where(eq(emailLogs.id, logId)).for("update");
    if (!row || row.storeId !== storeId || row.reservationId !== reservationId) {
      return { problem: "failed" };
    }
    if (row.status === "sent") return { problem: null };
    if (row.status === "sending" && !isCutOff(row.sentAt)) return { problem: "already_sending" };
    await tx.update(emailLogs).set(values).where(eq(emailLogs.id, logId));
    return "claimed";
  });
}

/**
 * E-mails documents of a reservation to the customer. The PDFs are read here,
 * from the reservation itself; the caller only names them. Null once sent.
 * `beforeSend` runs last, when stopping still sends nothing.
 */
export async function sendDocumentEmail(
  email: DocumentEmail,
  beforeSend: () => Promise<void> = async () => undefined,
): Promise<DocumentEmailProblem | null> {
  const scope = { storeId: email.storeId, reservationId: email.reservationId };
  const reservation = await loadReservation(scope.storeId, scope.reservationId);
  if (!reservation) return "reservation_gone";
  if (!isEmailConfigured()) return "not_configured";

  const { store, customer } = reservation;
  const listed = await listReservationDocuments(scope);
  const chosen = listed
    .filter(({ key }) => email.documents.includes(key))
    .map(({ key, name, number }) => ({ key, name, number }));
  if (chosen.length !== new Set(email.documents).size) return "document_gone";

  const locale = resolveReservationEmailLocale(reservation.locale, store.settings?.country);
  const content = await composeDocumentsEmail({
    store,
    customer,
    reservation,
    reservationUrl: getStorefrontUrl(store.slug, `/account/reservations/${reservation.id}`),
    documents: chosen,
    message: email.message,
    locale,
  });

  const claimed = await claim(email, customer.id, chosen, content.subject);
  if (claimed !== "claimed") return claimed.problem;

  const fail = async (problem: DocumentEmailProblem, error: string) => {
    await db
      .update(emailLogs)
      .set({ status: "failed", error })
      .where(eq(emailLogs.id, email.logId));
    return problem;
  };

  try {
    const attachments: EmailAttachment[] = [];
    let bytes = 0;
    for (const document of chosen) {
      const file = await readReservationDocument(scope, document, locale);
      if (!file) return await fail("document_gone", `${document.key} has no PDF`);
      bytes += file.pdf.length;
      if (bytes > MAX_DOCUMENTS_BYTES) return await fail("too_large", "over 8 MB");
      attachments.push({ filename: file.fileName, content: file.pdf });
    }
    await beforeSend();
    const result = await sendForReservation(reservation.id, () =>
      sendEmail({
        to: email.to,
        subject: content.subject,
        html: content.html,
        attachments: [...content.attachments, ...attachments],
        fromName: store.name,
      }),
    );
    await db
      .update(emailLogs)
      .set({ status: "sent", messageId: result.messageId, sentAt: new Date() })
      .where(eq(emailLogs.id, email.logId));
    return null;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    log.error("reservation", `document e-mail failed: ${reason}`);
    return fail("failed", reason);
  }
}
