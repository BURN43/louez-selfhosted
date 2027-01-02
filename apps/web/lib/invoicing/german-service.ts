import { renderToBuffer } from "@react-pdf/renderer";
import { and, asc, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";

import {
  invoiceErrors,
  type GermanInvoiceProblem,
  type InvoiceCorrectionDraft,
  type InvoiceCorrectionPreview,
  type InvoiceDraft,
  type InvoiceSupplementDraft,
} from "@louez/api/contracts/invoices";
import { readDepositKeeping } from "@louez/api/services/deposit-deductions";
import { enqueueDocumentEmail } from "@louez/api/services/document-auto-send";
import { depositBalance } from "@louez/api/services/payment-amount";
import {
  db,
  documents,
  invoicePayments,
  invoices,
  markReservation,
  payments,
  reservations,
} from "@louez/db";
import type { GermanInvoiceSnapshot, StoreSettings } from "@louez/types";
import {
  getSettledPaymentAmount,
  isPaymentInCurrency,
  isStripeRefundRow,
  resolveReservationBilling,
} from "@louez/utils";

import { GermanDepositStatementDocument } from "@/lib/pdf/german-deposit-statement";
import { GermanInvoiceDocument } from "@/lib/pdf/german-invoice";
import { readStoreLogoForPdf } from "@/lib/pdf/image-utils";
import { insertRecordedPayment } from "@/lib/reservations/dashboard-payment-writes";
import { reservationCurrency } from "@/lib/reservations/payment-billing-facts";
import { formatStoreDate } from "@/lib/utils/store-date";

import { fromCents, toCents } from "./core";
import { buildDepositStatement } from "./deposit-statement";
import {
  buildGermanCorrection,
  type GermanCorrectionInput,
  remainingOfInvoice,
} from "./german-correction";
import {
  buildGermanInvoiceXml,
  embedGermanInvoiceXml,
  germanInvoiceTitle,
  type NumberedGermanInvoice,
} from "./german-e-invoice";
import {
  buildGermanCancellation,
  buildGermanInvoice,
  buildParties,
  findGermanInvoiceProblems,
  type GermanInvoice,
  type GermanInvoiceSource,
  hasProfile,
  type IssuedGermanInvoice,
} from "./german-invoice";
import { claimGermanInvoiceNumber } from "./german-numbering";
import { readGermanSeller } from "./german-seller";
import {
  buildGermanSupplement,
  findGermanSupplementProblems,
  type GermanSupplementInput,
  listNewItems,
} from "./german-supplement";
import type { InvoiceTransaction } from "./sequence";

/**
 * Issues the German invoices: one per reservation, and later charges beside it, only when a person
 * asks, never changed or deleted afterwards. A mistake is corrected by a document of its own: a
 * correction lowers an invoice, a cancellation undoes it and its corrections, and a new invoice
 * follows. The reservation's row is locked first, so two clicks never make two documents.
 */

type Executor = typeof db | InvoiceTransaction;

interface IssuedDocument {
  invoiceId: string;
  number: string;
}

const storeDay = (date: Date, timezone: string | null | undefined) =>
  formatStoreDate(date, timezone, "yyyy-MM-dd", "en");

const isGermanSnapshot = (snapshot: Record<string, unknown>): snapshot is GermanInvoiceSnapshot =>
  snapshot.format === "factur-x-en16931";

interface StandingInvoice {
  id: string;
  /** Null on an invoice from before the store invoiced the German way. */
  content: (IssuedGermanInvoice & { customerId: string; currency: string }) | null;
  corrections: IssuedGermanInvoice[];
}

/** The reservation's invoices that no cancellation undoes, the first issued first. */
const findStandingInvoices = async (
  executor: Executor,
  reservationId: string,
): Promise<StandingInvoice[]> => {
  const rows = await executor
    .select()
    .from(invoices)
    .where(eq(invoices.reservationId, reservationId))
    .orderBy(asc(invoices.createdAt), asc(invoices.number));
  const contentOf = (row: (typeof rows)[number]) =>
    isGermanSnapshot(row.en16931Snapshot)
      ? {
          number: row.number,
          issueDate: row.issueDate,
          seller: row.sellerSnapshot,
          buyer: row.buyerSnapshot,
          lines: row.lines,
          vatBreakdown: row.vatBreakdown,
          totals: {
            totalExclTax: row.totalExclTax,
            totalTax: row.totalTax,
            totalInclTax: row.totalInclTax,
          },
          processingRule: row.processingRule,
          details: row.en16931Snapshot.german,
          customerId: row.customerId,
          currency: row.currency,
        }
      : null;
  const corrections = rows.flatMap((row) => {
    const content = row.type === "credit_note" ? contentOf(row) : null;
    return content?.details.corrects ? [{ of: row.precedingInvoiceId, content }] : [];
  });
  const cancelled = new Set(
    rows.flatMap((row) =>
      row.type === "credit_note" && !contentOf(row)?.details.corrects
        ? (row.precedingInvoiceId ?? [])
        : [],
    ),
  );
  return rows
    .filter((row) => row.type === "invoice" && !cancelled.has(row.id))
    .map((row) => ({
      id: row.id,
      content: contentOf(row),
      corrections: corrections.filter(({ of }) => of === row.id).map(({ content }) => content),
    }));
};

const readSource = async (executor: Executor, storeId: string, reservationId: string) => {
  const reservation = await executor.query.reservations.findFirst({
    where: and(eq(reservations.id, reservationId), eq(reservations.storeId, storeId)),
    with: { store: true, customer: true, items: true, payments: true },
  });
  if (!reservation?.store || !reservation.customer) return null;
  const { legalProfile, seller } = await readGermanSeller(storeId, executor);
  const { store, customer } = reservation;
  const timezone = store.settings?.timezone;
  const currency = reservationCurrency(reservation.currency, store.settings);

  const completed = reservation.payments.filter(
    (payment) => payment.status === "completed" && !isStripeRefundRow(payment),
  );
  const receiptsOf = (type: "rental" | "damage" | "adjustment") =>
    completed.flatMap((payment) => {
      if (
        payment.type !== type ||
        payment.refundOfPaymentId ||
        !isPaymentInCurrency(payment, currency)
      ) {
        return [];
      }
      const refundedCents = completed
        .filter((refund) => refund.refundOfPaymentId === payment.id)
        .reduce((total, refund) => total + toCents(refund.amount), 0);
      const netCents = toCents(payment.amount) - refundedCents;
      if (netCents <= 0) return [];
      return [
        {
          id: payment.id,
          date: storeDay(payment.paidAt ?? payment.createdAt, timezone),
          method: payment.method,
          amount: fromCents(netCents),
        },
      ];
    });
  const receipts = receiptsOf("rental");

  const standing = await findStandingInvoices(executor, reservationId);
  const supplements = standing.flatMap((entry) => entry.content?.details.supplements ?? []);
  const main = standing.find((entry) => !entry.content?.details.supplements);
  // A booking line billed by a later charge stays off the booking's own invoice, and back.
  const supplementedIds = new Set(supplements.flatMap((entry) => entry.itemIds));
  const supplementedCents = supplements.reduce(
    (cents, entry) => cents + toCents(entry.itemsTotal),
    0,
  );
  const invoicedIds = new Set(main?.content?.lines.map((line) => line.id));
  const source: GermanInvoiceSource = {
    status: reservation.status,
    isTest: reservation.isTest,
    alreadyInvoiced: main !== undefined,
    reservationNumber: reservation.number,
    totalAmount: fromCents(toCents(reservation.totalAmount) - supplementedCents),
    servicePeriod: {
      start: storeDay(reservation.startDate, timezone),
      end: storeDay(reservation.endDate, timezone),
    },
    payments: receipts.map(({ date, method, amount }) => ({ date, method, amount })),
    seller,
    reservation,
    items: reservation.items.filter((item) => !supplementedIds.has(item.id)),
    store,
    legalProfile,
    customer: { ...customer, ...resolveReservationBilling(reservation, customer) },
  };
  return {
    source,
    main: main?.content ?? null,
    newItemIds: new Set(
      main?.content
        ? source.items.filter((item) => !invoicedIds.has(item.id)).map((item) => item.id)
        : [],
    ),
    bookedItems: reservation.items,
    payments: reservation.payments,
    depositHeldCents: Math.max(
      0,
      depositBalance(reservation.payments, currency).returnable -
        toCents(String(getSettledPaymentAmount(reservation.payments, "damage", currency))),
    ),
    returnDay: reservation.returnedAt ? storeDay(reservation.returnedAt, timezone) : null,
    store,
    customerId: customer.id,
    currency,
    paymentIds: receipts.map((receipt) => receipt.id),
    receiptsOf,
    hasOtherCharges: completed.some(
      (payment) =>
        ["damage", "adjustment", "deposit_capture"].includes(payment.type) &&
        !payment.refundOfPaymentId &&
        toCents(payment.amount) > 0,
    ),
  };
};

const toDraft = (
  { buyer, totals, details, vatBreakdown }: GermanInvoice,
  currency: string,
): NonNullable<InvoiceDraft["draft"]> => ({
  customerName:
    buyer.customerType === "business" && buyer.companyName
      ? buyer.companyName
      : `${buyer.firstName} ${buyer.lastName}`.trim(),
  servicePeriod: details.servicePeriod,
  currency,
  ...totals,
  amountPaid: details.amountPaid,
  amountDue: details.amountDue,
  smallBusiness: !details.compensation && vatBreakdown.some((entry) => entry.exemptionReason),
  compensation: Boolean(details.compensation),
});

export const getGermanInvoiceDraft = async (
  storeId: string,
  reservationId: string,
): Promise<InvoiceDraft> => {
  const read = await readSource(db, storeId, reservationId);
  if (!read) throw invoiceErrors.invoicingDisabled();
  const problems: GermanInvoiceProblem[] = findGermanInvoiceProblems(read.source);
  if (problems.length > 0) {
    return { problems, draft: null, hasOtherCharges: read.hasOtherCharges };
  }
  return {
    problems,
    draft: toDraft(buildGermanInvoice(read.source), read.currency),
    hasOtherCharges: read.hasOtherCharges,
  };
};

type InvoicingStore = Parameters<typeof readStoreLogoForPdf>[0] & {
  settings: StoreSettings | null;
  theme: { primaryColor?: string } | null;
};

/** Numbers the invoice, renders it with its XML inside, and stores it, all in `tx`. */
const storeGermanInvoice = async (
  tx: InvoiceTransaction,
  input: {
    content: GermanInvoice;
    store: InvoicingStore;
    reservationId: string;
    customerId: string;
    currency: string;
    precedingInvoiceId: string | null;
  },
): Promise<IssuedDocument> => {
  const { content, store } = input;
  const { cancels, corrects, supplements } = content.details;
  const type = cancels || corrects ? "credit_note" : "invoice";
  // The day it is really issued, never the day of a payment.
  const issueDate = storeDay(new Date(), store.settings?.timezone);
  const number = await claimGermanInvoiceNumber(tx, store, type, Number(issueDate.slice(0, 4)));
  const invoice: NumberedGermanInvoice = {
    ...content,
    number,
    issueDate,
    currency: input.currency,
  };
  const page = await renderToBuffer(
    GermanInvoiceDocument({
      invoice,
      logoUrl: await readStoreLogoForPdf(store),
      primaryColor: store.theme?.primaryColor,
    }),
  );
  const [pdf, xml] = await Promise.all([
    embedGermanInvoiceXml(invoice, page),
    buildGermanInvoiceXml(invoice),
  ]);

  const documentId = nanoid();
  const invoiceId = nanoid();
  await tx.insert(documents).values({
    id: documentId,
    reservationId: input.reservationId,
    type: "invoice",
    number,
    fileName: `${germanInvoiceTitle(content.details)}-${number}.pdf`,
    fileUrl: `data:application/pdf;base64,${Buffer.from(pdf).toString("base64")}`,
  });
  await tx.insert(invoices).values({
    id: invoiceId,
    storeId: store.id,
    reservationId: input.reservationId,
    customerId: input.customerId,
    type,
    // See `germanDocumentType`.
    kind: cancels ? "credit_note" : corrects || supplements ? "complementary" : "initial",
    number,
    issueDate,
    currency: input.currency,
    sellerSnapshot: content.seller,
    buyerSnapshot: content.buyer,
    lines: content.lines,
    vatBreakdown: content.vatBreakdown,
    ...content.totals,
    en16931Snapshot: {
      format: "factur-x-en16931",
      xml,
      german: content.details,
    } satisfies GermanInvoiceSnapshot,
    documentId,
    precedingInvoiceId: input.precedingInvoiceId,
    processingRule: content.processingRule,
    transmissionStatus: "not_applicable",
  });
  return { invoiceId, number };
};

const lockReservation = (tx: InvoiceTransaction, storeId: string, reservationId: string) =>
  tx
    .select({ id: reservations.id })
    .from(reservations)
    .where(and(eq(reservations.id, reservationId), eq(reservations.storeId, storeId)))
    .for("update");

// A payment stated on an invoice is linked to it, which keeps it from being cancelled while the invoice stands.
const linkPayments = async (
  tx: InvoiceTransaction,
  invoiceId: string,
  paymentIds: readonly string[],
) => {
  if (paymentIds.length === 0) return;
  await tx
    .insert(invoicePayments)
    .values(paymentIds.map((paymentId) => ({ id: nanoid(), invoiceId, paymentId })));
};

export const issueGermanInvoice = (
  storeId: string,
  reservationId: string,
  /** Overrides the store's setting on sending it to the customer. */
  sendToCustomer?: boolean,
): Promise<IssuedDocument> =>
  db.transaction(async (tx) => {
    await lockReservation(tx, storeId, reservationId);
    const read = await readSource(tx, storeId, reservationId);
    if (!read) throw invoiceErrors.invoicingDisabled();
    const problems = findGermanInvoiceProblems(read.source);
    if (problems.length > 0) throw invoiceErrors.notReady(problems);

    const issued = await storeGermanInvoice(tx, {
      content: buildGermanInvoice(read.source),
      store: read.store,
      reservationId,
      customerId: read.customerId,
      currency: read.currency,
      precedingInvoiceId: null,
    });
    await linkPayments(tx, issued.invoiceId, read.paymentIds);
    if (sendToCustomer !== false) {
      await enqueueDocumentEmail(tx, {
        storeId,
        reservationId,
        customerId: read.customerId,
        types: ["invoice"],
        documentId: issued.invoiceId,
        asked: sendToCustomer,
      });
    }
    return issued;
  });

// ── A later charge ──────────────────────────────────────────────────────────────

type SupplementInput = GermanSupplementInput & { useDeposit: boolean };

/** The later charge as it stands now: its content, or what keeps it from being issued. */
const readSupplement = async (
  executor: Executor,
  storeId: string,
  reservationId: string,
  input: SupplementInput,
) => {
  const read = await readSource(executor, storeId, reservationId);
  if (!read) throw invoiceErrors.invoicingDisabled();
  // Money already taken for it: a damage paid, or an adjustment, no other invoice states.
  const receipts = read.receiptsOf(input.compensation ? "damage" : "adjustment");
  const stated = receipts.length
    ? await executor
        .select({ paymentId: invoicePayments.paymentId })
        .from(invoicePayments)
        .where(
          inArray(
            invoicePayments.paymentId,
            receipts.map((receipt) => receipt.id),
          ),
        )
    : [];
  const received = receipts.filter(
    (receipt) => !stated.some(({ paymentId }) => paymentId === receipt.id),
  );
  const { start, end } = read.source.servicePeriod;
  const source: GermanInvoiceSource = {
    ...read.source,
    // Brought back late, the service lasted until then.
    servicePeriod: { start, end: read.returnDay && read.returnDay > end ? read.returnDay : end },
    payments: received.map(({ date, method, amount }) => ({ date, method, amount })),
  };
  const keeping = (await readDepositKeeping([reservationId], executor)).get(reservationId);
  const supplement = {
    source,
    invoice: read.main,
    newItemIds: read.newItemIds,
    deductions: keeping?.open ?? [],
  };
  const problems = findGermanSupplementProblems(supplement, input);
  const today = storeDay(new Date(), read.store.settings?.timezone);
  return {
    read,
    problems,
    paymentIds: received.map((receipt) => receipt.id),
    content:
      problems.length > 0
        ? null
        : buildGermanSupplement(
            supplement,
            input,
            input.useDeposit ? { available: fromCents(read.depositHeldCents), day: today } : null,
          ),
  };
};

export const getGermanSupplementDraft = async (
  storeId: string,
  reservationId: string,
): Promise<InvoiceSupplementDraft> => {
  const read = await readSource(db, storeId, reservationId);
  if (!read) throw invoiceErrors.invoicingDisabled();
  const newItems = listNewItems(read.source, read.newItemIds);
  const keeping = (await readDepositKeeping([reservationId])).get(reservationId);
  // Offered only while they explain what the booking now costs more: a booking rebuilt otherwise
  // (a line swapped, a price changed) is for the store to settle.
  const addedCents = read.main
    ? toCents(read.source.totalAmount) - toCents(read.main.totals.totalInclTax)
    : 0;
  const listedCents = newItems.reduce((cents, item) => cents + toCents(item.total), 0);
  const mileage = read.bookedItems.flatMap((item) => {
    const { mileage: booked, mileageAllowance } = item.productSnapshot;
    return [booked?.extraKmPrice, mileageAllowance?.extraKmPrice].flatMap((price) =>
      price ? [Number(price).toFixed(2)] : [],
    );
  });
  return {
    currency: read.currency,
    newItems: Math.abs(addedCents - listedCents) <= 2 ? newItems : [],
    deductions: keeping?.open ?? [],
    // Two prices: the store says which.
    extraKmPrice: new Set(mileage).size === 1 ? (mileage[0] ?? null) : null,
    depositHeld: fromCents(read.depositHeldCents),
  };
};

export const previewGermanSupplement = async (
  storeId: string,
  reservationId: string,
  input: SupplementInput,
): Promise<InvoiceDraft> => {
  const { read, problems, content } = await readSupplement(db, storeId, reservationId, input);
  return {
    problems,
    draft: content ? toDraft(content, read.currency) : null,
    hasOtherCharges: false,
  };
};

export const issueGermanSupplement = (
  storeId: string,
  reservationId: string,
  input: SupplementInput,
): Promise<IssuedDocument> =>
  db.transaction(async (tx) => {
    await lockReservation(tx, storeId, reservationId);
    const { read, problems, content, paymentIds } = await readSupplement(
      tx,
      storeId,
      reservationId,
      input,
    );
    if (!content) throw invoiceErrors.notReady(problems);
    const fromDeposit = content.details.payments.find((payment) => payment.method === "deposit");
    const depositPaymentId = fromDeposit ? nanoid() : undefined;
    const { supplements } = content.details;
    const issued = await storeGermanInvoice(tx, {
      content: {
        ...content,
        details: {
          ...content.details,
          ...(supplements && depositPaymentId
            ? { supplements: { ...supplements, depositPaymentId } }
            : {}),
        },
      },
      store: read.store,
      reservationId,
      customerId: read.customerId,
      currency: read.currency,
      precedingInvoiceId: null,
    });
    // Kept from the deposit, as the dashboard records it: what is left to give back follows.
    if (fromDeposit && depositPaymentId) {
      await insertRecordedPayment(tx, {
        id: depositPaymentId,
        reservationId,
        storeId,
        storeSettings: read.store.settings,
        type: "damage",
        method: "other",
        amount: fromDeposit.amount,
        origin: "manual",
        paidAt: new Date(),
        notes: `Mit der Kaution verrechnet (${issued.number})`,
      });
    }
    await linkPayments(tx, issued.invoiceId, [
      ...paymentIds,
      ...(depositPaymentId ? [depositPaymentId] : []),
    ]);
    return issued;
  });

// ── Corrections and cancellations ───────────────────────────────────────────────

/**
 * Which reservation to lock for an invoice. Read before the transaction: a read inside it, ahead
 * of the lock, would fix what the transaction sees to the moment before the other one's document.
 */
const findInvoiceReservation = async (storeId: string, invoiceId: string): Promise<string> => {
  const [target] = await db
    .select({ reservationId: invoices.reservationId })
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.storeId, storeId)))
    .limit(1);
  if (!target) throw invoiceErrors.notFound(invoiceId);
  return target.reservationId;
};

/** An invoice of the reservation that still stands, with its corrections. */
const readStandingInvoice = async (
  executor: Executor,
  reservationId: string,
  invoiceId: string,
) => {
  const standing = (await findStandingInvoices(executor, reservationId)).find(
    (invoice) => invoice.id === invoiceId,
  );
  if (!standing) throw invoiceErrors.alreadyCancelled(invoiceId);
  if (!standing.content) throw invoiceErrors.notFound(invoiceId);
  return { content: standing.content, corrections: standing.corrections };
};

const readInvoicingStore = async (
  tx: InvoiceTransaction,
  storeId: string,
): Promise<InvoicingStore> => {
  const store = await tx.query.stores.findFirst({
    where: (stores, { eq: equals }) => equals(stores.id, storeId),
  });
  if (!store) throw invoiceErrors.invoicingDisabled();
  return store;
};

export const getGermanCorrectionDraft = async (
  storeId: string,
  invoiceId: string,
): Promise<InvoiceCorrectionDraft> => {
  const reservationId = await findInvoiceReservation(storeId, invoiceId);
  const { content, corrections } = await readStandingInvoice(db, reservationId, invoiceId);
  const { lines, totalCents } = remainingOfInvoice(content, corrections);
  return { currency: content.currency, total: fromCents(totalCents), lines };
};

const buildCorrection = (
  invoiceId: string,
  { content, corrections }: Awaited<ReturnType<typeof readStandingInvoice>>,
  input: GermanCorrectionInput,
): GermanInvoice => {
  const correction = buildGermanCorrection(content, corrections, input);
  if (!correction) throw invoiceErrors.correctionAmount(invoiceId);
  return correction;
};

export const previewGermanCorrection = async (
  storeId: string,
  invoiceId: string,
  input: GermanCorrectionInput,
): Promise<InvoiceCorrectionPreview> => {
  const reservationId = await findInvoiceReservation(storeId, invoiceId);
  const standing = await readStandingInvoice(db, reservationId, invoiceId);
  const { totals, details } = buildCorrection(invoiceId, standing, input);
  return {
    currency: standing.content.currency,
    ...totals,
    newTotal: details.corrects?.newTotal ?? "0.00",
  };
};

export const correctGermanInvoice = async (
  storeId: string,
  invoiceId: string,
  input: GermanCorrectionInput,
): Promise<IssuedDocument> => {
  const reservationId = await findInvoiceReservation(storeId, invoiceId);
  return db.transaction(async (tx) => {
    await lockReservation(tx, storeId, reservationId);
    const standing = await readStandingInvoice(tx, reservationId, invoiceId);
    return storeGermanInvoice(tx, {
      content: buildCorrection(invoiceId, standing, input),
      store: await readInvoicingStore(tx, storeId),
      reservationId,
      customerId: standing.content.customerId,
      currency: standing.content.currency,
      precedingInvoiceId: invoiceId,
    });
  });
};

export const cancelGermanInvoice = async (
  storeId: string,
  invoiceId: string,
): Promise<IssuedDocument> => {
  const reservationId = await findInvoiceReservation(storeId, invoiceId);
  return db.transaction(async (tx) => {
    await lockReservation(tx, storeId, reservationId);
    const { content, corrections } = await readStandingInvoice(tx, reservationId, invoiceId);
    const issued = await storeGermanInvoice(tx, {
      content: buildGermanCancellation(content, corrections),
      store: await readInvoicingStore(tx, storeId),
      reservationId,
      customerId: content.customerId,
      currency: content.currency,
      precedingInvoiceId: invoiceId,
    });
    // What it took out of the deposit is the customer's again.
    const depositPaymentId = content.details.supplements?.depositPaymentId;
    if (depositPaymentId) {
      const now = new Date();
      await tx
        .update(payments)
        .set({
          status: "cancelled",
          cancelledAt: now,
          cancellationReason: `Storno der Rechnung ${content.number}`,
          updatedAt: now,
        })
        .where(and(eq(payments.id, depositPaymentId), eq(payments.status, "completed")));
      await markReservation(tx, { id: reservationId, storeId });
    }
    return issued;
  });
};

// ── The deposit ─────────────────────────────────────────────────────────────────

/** What the deposit statement says; null without a deposit received, or a company page. */
const readDepositStatement = async (storeId: string, reservationId: string) => {
  const read = await readSource(db, storeId, reservationId);
  if (!read || !hasProfile(read.source)) return null;
  const { source } = read;
  const standing = await findStandingInvoices(db, reservationId);
  const links = standing.length
    ? await db
        .select({ invoiceId: invoicePayments.invoiceId, paymentId: invoicePayments.paymentId })
        .from(invoicePayments)
        .where(
          inArray(
            invoicePayments.invoiceId,
            standing.map((invoice) => invoice.id),
          ),
        )
    : [];
  const invoiceOf = new Map(
    links.flatMap(({ invoiceId, paymentId }) => {
      const content = standing.find((invoice) => invoice.id === invoiceId)?.content;
      if (!content) return [];
      const reason = content.lines.map((line) => line.description).join(", ");
      return [[paymentId, { number: content.number, reason }] as const];
    }),
  );
  const timezone = read.store.settings?.timezone;
  const today = storeDay(new Date(), timezone);
  const keeping = (await readDepositKeeping([reservationId])).get(reservationId);
  const statement = buildDepositStatement(
    read.payments
      .map((payment) => ({ ...payment, at: payment.paidAt ?? payment.createdAt }))
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map((payment) => ({ ...payment, day: storeDay(payment.at, timezone) })),
    read.currency,
    invoiceOf,
    { day: read.returnDay ?? today, deductions: keeping?.open ?? [] },
  );
  return statement.received.length > 0 ? { read, source, statement, today } : null;
};

export const hasGermanDepositStatement = async (storeId: string, reservationId: string) =>
  (await readDepositStatement(storeId, reservationId)) !== null;

/** The booking's deposit statement as a PDF; null when there is none to give. */
export const renderGermanDepositStatement = async (
  storeId: string,
  reservationId: string,
): Promise<{ pdf: Buffer; fileName: string } | null> => {
  const found = await readDepositStatement(storeId, reservationId);
  if (!found) return null;
  const { read, source, statement, today } = found;
  const { seller, buyer } = buildParties(source);
  const { reservationNumber } = source;
  const pdf = await renderToBuffer(
    GermanDepositStatementDocument({
      statement,
      seller,
      buyer,
      reservationNumber,
      currency: read.currency,
      today,
      logoUrl: await readStoreLogoForPdf(read.store),
      primaryColor: (read.store as InvoicingStore).theme?.primaryColor,
    }),
  );
  return { pdf, fileName: `Kautionsabrechnung-${reservationNumber}.pdf` };
};
