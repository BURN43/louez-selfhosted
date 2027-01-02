import { and, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";

import type { ApiEffectSenders, EffectSendOutcome } from "@louez/api/platform/effects";
import { db, emailLogs, inspections, reservations } from "@louez/db";
import { isEmailConfigured } from "@louez/email";
import {
  AUTO_SENT_DOCUMENT_TYPES,
  autoSentDocumentsOf,
  type AutoSentDocumentType,
} from "@louez/types";

import { isPlaceholderCustomerEmail } from "@/components/dashboard/util.advisor-conversation";
import { withEffectSignal } from "@/lib/api/effect-signal";

import { sendDocumentEmail } from "./document-email";
import { listReservationDocuments } from "./reservation-documents";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,21}$/);
const payloadSchema = z.object({
  storeId: id,
  reservationId: id,
  types: z.array(z.enum(AUTO_SENT_DOCUMENT_TYPES)).min(1),
  documentId: id.nullable(),
  asked: z.boolean(),
});

/**
 * A hand-over report is under way, and its signature sends the contract along.
 * A request signed online waits for it too: its contract is not out before the
 * store has accepted. Until the pickup only: the customer then leaves with the contract they signed.
 */
async function isReportAwaited(
  { storeId, reservationId }: { storeId: string; reservationId: string },
  status: string | null,
  wanted: readonly AutoSentDocumentType[],
) {
  if (status !== "pending" && status !== "confirmed") return false;
  if (!wanted.includes("contract") || !wanted.includes("departure_inspection")) return false;
  const reports = await db
    .select({ status: inspections.status })
    .from(inspections)
    .where(
      and(
        eq(inspections.storeId, storeId),
        eq(inspections.reservationId, reservationId),
        eq(inspections.type, "departure"),
      ),
    );
  if (reports.length === 0) return status === "pending";
  return reports.some((report) => report.status !== "signed");
}

/**
 * The sender of `reservation.documentEmail`: a document the store has sent by
 * itself. What to send is read now: the store's setting, the finished
 * documents, and what the customer already got with another e-mail.
 */
export function createDocumentEmailEffectSenders(): Pick<
  ApiEffectSenders,
  "reservation.documentEmail"
> {
  return {
    "reservation.documentEmail": (payload, context) =>
      withEffectSignal(context, async (): Promise<EffectSendOutcome> => {
        const read = payloadSchema.safeParse(payload);
        if (
          !read.success ||
          read.data.storeId !== context.row.storeId ||
          read.data.reservationId !== context.row.reservationId
        ) {
          return { abandoned: "invalid_payload: not a document e-mail of its row", report: true };
        }
        const { types, documentId, asked, ...scope } = read.data;
        // A store without a mailbox yet: nothing was promised, so nothing failed.
        if (!isEmailConfigured()) return { skipped: "not_configured: no mailbox to send from" };

        const reservation = await db.query.reservations.findFirst({
          where: and(
            eq(reservations.id, scope.reservationId),
            eq(reservations.storeId, scope.storeId),
          ),
          columns: { id: true, customerId: true, status: true },
          with: {
            store: { columns: { customerNotificationSettings: true } },
            customer: { columns: { email: true } },
          },
        });
        if (!reservation) return { skipped: "reservation_gone: the reservation is gone" };
        const autoSent = autoSentDocumentsOf(reservation.store.customerNotificationSettings);
        const wanted = types.filter((type) => asked || autoSent.includes(type));
        if (wanted.length === 0) {
          return { skipped: `turned_off: the store no longer sends ${types.join()} by itself` };
        }
        if (reservation.customerId !== context.row.customerId) {
          return { abandoned: "recipient_changed: the reservation has another customer now" };
        }
        // Signed at the counter in one go: the contract travels with the report.
        if (await isReportAwaited(scope, reservation.status, wanted)) {
          return { skipped: "waits_for_report: goes out with the hand-over report once signed" };
        }

        const sent = await db
          .select({
            to: emailLogs.to,
            sentAt: emailLogs.sentAt,
            documents: emailLogs.documents,
          })
          .from(emailLogs)
          .where(
            and(
              eq(emailLogs.storeId, scope.storeId),
              eq(emailLogs.reservationId, scope.reservationId),
              eq(emailLogs.customerId, reservation.customerId),
              eq(emailLogs.status, "sent"),
              isNotNull(emailLogs.documents),
            ),
          )
          .orderBy(desc(emailLogs.sentAt));
        // An address typed for one e-mail (an accountant's) never becomes the
        // customer's: it only stands in where the customer has none.
        const to = isPlaceholderCustomerEmail(reservation.customer.email)
          ? sent[0]?.to
          : reservation.customer.email;
        if (!to) return { skipped: "no_address: the customer has no e-mail address" };

        // Signed again since it was sent, it is another version: it goes out too.
        const documents = (await listReservationDocuments(scope, wanted))
          .filter(
            ({ key, finishedAt }) =>
              finishedAt !== null &&
              (!documentId || key.endsWith(`:${documentId}`)) &&
              !sent.some(
                (email) =>
                  email.sentAt >= finishedAt &&
                  email.documents?.some((document) => document.key === key),
              ),
          )
          .map(({ key }) => key);
        if (documents.length === 0) {
          return { skipped: "nothing_to_send: no finished document, or the customer has it" };
        }

        const problem = await sendDocumentEmail(
          {
            logId: context.effectId,
            ...scope,
            documents,
            to,
            message: "",
            userId: null,
          },
          () => context.assertClaim(),
        );
        if (problem === "too_large" || problem === "document_gone") {
          return { abandoned: `${problem}: the document cannot be attached` };
        }
        if (problem) throw new Error(`document e-mail: ${problem}`);
        return undefined;
      }),
  };
}
