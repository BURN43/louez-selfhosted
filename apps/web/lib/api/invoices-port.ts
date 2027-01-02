import { and, asc, eq, inArray, isNull, notInArray } from "drizzle-orm";

import { invoiceErrors } from "@louez/api/contracts/invoices";
import type { InvoicesPort } from "@louez/api/platform/ports/invoices";
import {
  db,
  invoicePayments,
  invoices,
  payments,
  reservations,
  storeLegalProfiles,
  stores,
} from "@louez/db";

import { log } from "@/lib/evlog";
import { getGermanNumbering, updateGermanNumbering } from "@/lib/invoicing/german-numbering";
import {
  cancelGermanInvoice,
  correctGermanInvoice,
  getGermanCorrectionDraft,
  getGermanInvoiceDraft,
  getGermanSupplementDraft,
  issueGermanInvoice,
  issueGermanSupplement,
  previewGermanCorrection,
  previewGermanSupplement,
} from "@/lib/invoicing/german-service";
import { isGermanStore } from "@/lib/invoicing/german-store";
import { tryGenerateInvoiceForPayment } from "@/lib/invoicing/service";
import { pollSuperPdpInvoiceEvents } from "@/lib/invoicing/superpdp-events";
import { tryTransmitInvoiceNow } from "@/lib/invoicing/superpdp-transmission";

/** The invoices the store issues, for the dashboard's procedures (`ApiPorts.invoices`). */
export const invoicesPort: InvoicesPort = {
  generateForReservation: async ({ storeId, reservationId, sendToCustomer }) => {
    const [store] = await db
      .select({ settings: stores.settings })
      .from(stores)
      .where(eq(stores.id, storeId))
      .limit(1);
    if (await isGermanStore(storeId, store?.settings ?? null)) {
      await issueGermanInvoice(storeId, reservationId, sendToCustomer);
      return { generatedCount: 1 };
    }

    const [reservation] = await db
      .select({ id: reservations.id })
      .from(reservations)
      .innerJoin(
        storeLegalProfiles,
        and(
          eq(storeLegalProfiles.storeId, reservations.storeId),
          eq(storeLegalProfiles.invoicingEnabled, true),
        ),
      )
      .where(and(eq(reservations.id, reservationId), eq(reservations.storeId, storeId)))
      .limit(1);
    if (!reservation) throw invoiceErrors.invoicingDisabled();

    const linkedPaymentIds = db
      .select({ paymentId: invoicePayments.paymentId })
      .from(invoicePayments);
    const uninvoicedPayments = await db
      .select({ id: payments.id })
      .from(payments)
      .where(
        and(
          eq(payments.reservationId, reservation.id),
          eq(payments.status, "completed"),
          isNull(payments.stripeRefundId),
          inArray(payments.type, ["rental", "damage", "adjustment", "deposit_capture"]),
          notInArray(payments.id, linkedPaymentIds),
        ),
      )
      .orderBy(asc(payments.paidAt), asc(payments.createdAt));

    let generatedCount = 0;
    for (const payment of uninvoicedPayments) {
      const result = await tryGenerateInvoiceForPayment(
        payment.id,
        "dashboard_generate_invoice_for_reservation",
        sendToCustomer,
      );
      if (result.status === "generated") generatedCount += 1;
    }
    return { generatedCount };
  },

  getDraft: ({ storeId, reservationId }) => getGermanInvoiceDraft(storeId, reservationId),

  cancel: async ({ storeId, invoiceId }) => {
    const { number } = await cancelGermanInvoice(storeId, invoiceId);
    return { number };
  },

  getCorrectionDraft: ({ storeId, invoiceId }) => getGermanCorrectionDraft(storeId, invoiceId),

  previewCorrection: ({ storeId, invoiceId, reason, change }) =>
    previewGermanCorrection(storeId, invoiceId, { reason, ...change }),

  correct: async ({ storeId, invoiceId, reason, change }) => {
    const { number } = await correctGermanInvoice(storeId, invoiceId, { reason, ...change });
    return { number };
  },

  getSupplementDraft: ({ storeId, reservationId }) =>
    getGermanSupplementDraft(storeId, reservationId),

  previewSupplement: ({ storeId, reservationId, ...input }) =>
    previewGermanSupplement(storeId, reservationId, input),

  issueSupplement: async ({ storeId, reservationId, ...input }) => {
    const { number } = await issueGermanSupplement(storeId, reservationId, input);
    return { number };
  },

  getNumbering: ({ storeId }) => getGermanNumbering(storeId),

  updateNumbering: updateGermanNumbering,

  recheckTransmission: async ({ storeId, invoiceId }) => {
    const own = and(eq(invoices.id, invoiceId), eq(invoices.storeId, storeId));
    const readStatus = () =>
      db
        .select({ transmissionStatus: invoices.transmissionStatus })
        .from(invoices)
        .where(own)
        .limit(1);

    const [invoice] = await readStatus();
    if (!invoice) throw invoiceErrors.notFound(invoiceId);

    if (invoice.transmissionStatus === "pending" || invoice.transmissionStatus === "failed") {
      await tryTransmitInvoiceNow(invoiceId);
    }
    // Pull the latest lifecycle statuses from Super PDP while we're at it; a
    // failure here must not mask a successful transmission attempt.
    try {
      await pollSuperPdpInvoiceEvents();
    } catch (error) {
      log.error(
        "superpdp",
        `event poll during recheck failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const [refreshed] = await readStatus();
    return { transmissionStatus: refreshed?.transmissionStatus ?? invoice.transmissionStatus };
  },
};
