import { count, desc, eq, inArray } from "drizzle-orm";

import { db, invoices, reservations, storeLegalProfiles } from "@louez/db";

import { cancelledInvoiceIds, germanDocumentType } from "@/lib/invoicing/german-document";
import { findGermanSellerProblems } from "@/lib/invoicing/german-invoice";
import { germanSellerTaxFacts } from "@/lib/invoicing/german-seller";

export const INVOICES_PAGE_SIZE = 25;

export type InvoiceListItem = Awaited<ReturnType<typeof getInvoicesPage>>["invoices"][number];

/** One page of the store's invoices and cancellations, the last issued first. */
export const getInvoicesPage = async (storeId: string, page: number) => {
  const ofStore = eq(invoices.storeId, storeId);
  const [totals] = await db.select({ value: count() }).from(invoices).where(ofStore);
  const totalCount = totals?.value ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / INVOICES_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);

  const rows = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      type: invoices.type,
      kind: invoices.kind,
      issueDate: invoices.issueDate,
      totalInclTax: invoices.totalInclTax,
      currency: invoices.currency,
      buyer: invoices.buyerSnapshot,
      reservationId: invoices.reservationId,
      reservationNumber: reservations.number,
    })
    .from(invoices)
    .innerJoin(reservations, eq(reservations.id, invoices.reservationId))
    .where(ofStore)
    .orderBy(desc(invoices.issueDate), desc(invoices.createdAt), desc(invoices.number))
    .limit(INVOICES_PAGE_SIZE)
    .offset((currentPage - 1) * INVOICES_PAGE_SIZE);
  const followUps = rows.length
    ? await db
        .select({
          type: invoices.type,
          kind: invoices.kind,
          precedingInvoiceId: invoices.precedingInvoiceId,
        })
        .from(invoices)
        .where(
          inArray(
            invoices.precedingInvoiceId,
            rows.map((row) => row.id),
          ),
        )
    : [];
  const cancelled = cancelledInvoiceIds(followUps);

  return {
    page: currentPage,
    pageCount,
    totalCount,
    invoices: rows.map(({ buyer, kind, ...row }) => ({
      ...row,
      customerName:
        buyer.customerType === "business" && buyer.companyName
          ? buyer.companyName
          : `${buyer.firstName} ${buyer.lastName}`.trim(),
      document: germanDocumentType({ type: row.type, kind }),
      isCancelled: cancelled.has(row.id),
    })),
  };
};

/** What the company page must still say before an invoice can be issued. */
export const getSellerProblems = async (storeId: string) => {
  const [profile] = await db
    .select()
    .from(storeLegalProfiles)
    .where(eq(storeLegalProfiles.storeId, storeId))
    .limit(1);
  return findGermanSellerProblems(
    profile ?? null,
    germanSellerTaxFacts(profile ?? { vatRegime: null }),
  );
};
