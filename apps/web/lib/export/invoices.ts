import { and, asc, between, eq } from "drizzle-orm";
import { Zip, ZipPassThrough } from "fflate";

import { db, documents, excludeTestReservations, invoices, reservations } from "@louez/db";
import type { GermanInvoiceSnapshot } from "@louez/types";

import { germanDocumentType } from "@/lib/invoicing/german-document";
import { storedPdfBuffer } from "@/lib/pdf/util.stored-pdf";

/** The store's calendar days, both inclusive, as an invoice states its own day. */
export interface InvoiceExportDays {
  startDate: string;
  endDate: string;
}

const inPeriod = (storeId: string, { startDate, endDate }: InvoiceExportDays) =>
  and(
    eq(invoices.storeId, storeId),
    between(invoices.issueDate, startDate, endDate),
    // Test reservations are never exported.
    excludeTestReservations(),
  );

/** Whether the export page lists the invoices: a German store, or one that issued some. */
export const storeIssuesInvoices = async (
  storeId: string,
  settings: { country?: string } | null,
): Promise<boolean> => {
  if (settings?.country === "DE") return true;
  const [issued] = await db
    .select({ id: invoices.id })
    .from(invoices)
    .where(eq(invoices.storeId, storeId))
    .limit(1);
  return issued !== undefined;
};

/**
 * The invoice journal: one line per invoice and VAT rate, in the order of issue. A cancellation,
 * a correction or a credit note counts negative, so the columns add up to the period's revenue and VAT.
 */
export const queryInvoiceJournal = async (storeId: string, days: InvoiceExportDays) => {
  const rows = await db
    .select({
      number: invoices.number,
      type: invoices.type,
      kind: invoices.kind,
      issueDate: invoices.issueDate,
      buyer: invoices.buyerSnapshot,
      vatBreakdown: invoices.vatBreakdown,
      currency: invoices.currency,
      snapshot: invoices.en16931Snapshot,
      precedingInvoiceId: invoices.precedingInvoiceId,
      reservationNumber: reservations.number,
    })
    .from(invoices)
    .innerJoin(reservations, eq(reservations.id, invoices.reservationId))
    .where(inPeriod(storeId, days))
    .orderBy(asc(invoices.issueDate), asc(invoices.createdAt), asc(invoices.number));
  // The corrected invoice may be older than the period.
  const numbers = new Map(
    (
      await db
        .select({ id: invoices.id, number: invoices.number })
        .from(invoices)
        .where(eq(invoices.storeId, storeId))
    ).map((row) => [row.id, row.number]),
  );

  return rows.flatMap(({ buyer, vatBreakdown, snapshot, precedingInvoiceId, kind, ...row }) => {
    const sign = row.type === "credit_note" ? -1 : 1;
    const signed = (cents: number) => (cents === 0 ? "0.00" : ((sign * cents) / 100).toFixed(2));
    const german = (snapshot as Partial<GermanInvoiceSnapshot>).german;
    return vatBreakdown.map((rate) => {
      const netCents = Math.round(Number(rate.taxableAmount) * 100);
      const taxCents = Math.round(Number(rate.taxAmount) * 100);
      return {
        ...row,
        document: german ? germanDocumentType({ type: row.type, kind }) : row.type,
        correctsNumber: precedingInvoiceId ? (numbers.get(precedingInvoiceId) ?? "") : "",
        customer:
          buyer.customerType === "business" && buyer.companyName
            ? buyer.companyName
            : `${buyer.firstName} ${buyer.lastName}`.trim(),
        serviceStart: german?.servicePeriod.start ?? "",
        serviceEnd: german?.servicePeriod.end ?? "",
        taxRate: rate.taxRate,
        net: signed(netCents),
        tax: signed(taxCents),
        gross: signed(netCents + taxCents),
      };
    });
  });
};

/** Every invoice PDF of the period in one ZIP, each as it was issued; null when there is none. */
export const createInvoiceArchive = async (
  storeId: string,
  days: InvoiceExportDays,
): Promise<ReadableStream<Uint8Array> | null> => {
  const files = await db
    .select({ id: documents.id, number: invoices.number })
    .from(invoices)
    .innerJoin(reservations, eq(reservations.id, invoices.reservationId))
    .innerJoin(documents, eq(documents.id, invoices.documentId))
    .where(inPeriod(storeId, days))
    .orderBy(asc(invoices.issueDate), asc(invoices.number));
  if (files.length === 0) return null;

  let next = 0;
  let push: (chunk: Uint8Array, final: boolean) => void = () => {};
  const archive = new Zip((error, chunk, final) => {
    if (error) throw error;
    push(chunk, final);
  });
  // One PDF is read per pull: a year of invoices never sits in memory at once.
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      push = (chunk, final) => {
        controller.enqueue(chunk);
        if (final) controller.close();
      };
      const file = files[next++];
      if (!file) {
        archive.end();
        return;
      }
      const [document] = await db
        .select({ fileUrl: documents.fileUrl })
        .from(documents)
        .where(eq(documents.id, file.id));
      const pdf = document ? storedPdfBuffer(document) : null;
      // No archive rather than one that silently lacks an invoice.
      if (!pdf) throw new Error(`The PDF of invoice ${file.number} is unavailable`);
      const entry = new ZipPassThrough(`${file.number.replace(/[^a-zA-Z0-9_-]/g, "-")}.pdf`);
      archive.add(entry);
      entry.push(new Uint8Array(pdf), true);
    },
    cancel: () => archive.terminate(),
  });
};
