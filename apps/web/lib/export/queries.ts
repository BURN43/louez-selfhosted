import {
  db,
  reservations,
  payments,
  products,
  categories,
  customers,
  invoicePayments,
  invoices,
  effectiveProductQuantitySql,
  excludeTestReservations,
} from "@louez/db";
import { paymentRowStatus, resolveReservationBilling } from "@louez/utils";
import { eq, and, between, asc, desc, sql } from "drizzle-orm";
import { queryCustomersExport } from "./customers";
import { queryInvoiceJournal } from "./invoices";
import { queryServiceRequestsExport } from "./service-requests";
import type { ExportParams } from "./types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatIsoDate(date: Date | null | undefined): string {
  if (!date) return "";
  return date.toISOString();
}

function str(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

const PAYMENT_HEADERS = [
  "Payment ID",
  "Reservation #",
  "Customer",
  "Amount",
  "Type",
  "Method",
  "Status",
  "Currency",
  "Stripe Payment Intent ID",
  "Paid At",
  "Created At",
  "Notes",
  "Cancelled At",
  "Cancellation Reason",
  "Invoice #",
];

async function queryPaymentsData(storeId: string, params: ExportParams) {
  const rows = await db
    .select({
      paymentId: payments.id,
      reservationNumber: reservations.number,
      customerFirstName: customers.firstName,
      customerLastName: customers.lastName,
      amount: payments.amount,
      type: payments.type,
      method: payments.method,
      status: payments.status,
      releaseOwedAt: payments.releaseOwedAt,
      currency: payments.currency,
      stripePaymentIntentId: payments.stripePaymentIntentId,
      paidAt: payments.paidAt,
      createdAt: payments.createdAt,
      notes: payments.notes,
      cancelledAt: payments.cancelledAt,
      cancellationReason: payments.cancellationReason,
      invoiceNumbers: sql<string | null>`(
        select group_concat(${invoices.number} order by ${invoices.createdAt} separator ' ')
        from ${invoicePayments}
        join ${invoices} on ${invoices.id} = ${invoicePayments.invoiceId}
        where ${invoicePayments.paymentId} = ${payments.id}
      )`,
    })
    .from(payments)
    .innerJoin(reservations, eq(payments.reservationId, reservations.id))
    .leftJoin(customers, eq(reservations.customerId, customers.id))
    .where(
      and(
        eq(reservations.storeId, storeId),
        // Test reservations are never exported.
        excludeTestReservations(),
        params.startDate && params.endDate
          ? between(payments.createdAt, params.startDate, params.endDate)
          : undefined,
      ),
    )
    .orderBy(desc(payments.createdAt));

  // A deposit hold reads for what it is, in the CSV and in the JSON alike:
  // `unconfirmed`, `failed` and `release_pending` are no hold of the reservation.
  return rows.map(({ releaseOwedAt, ...row }) => ({
    ...row,
    status: paymentRowStatus({ type: row.type, status: row.status, releaseOwedAt }),
  }));
}

function paymentsToRows(data: Awaited<ReturnType<typeof queryPaymentsData>>): string[][] {
  return data.map((row) => [
    str(row.paymentId),
    str(row.reservationNumber),
    [row.customerFirstName, row.customerLastName].filter(Boolean).join(" "),
    str(row.amount),
    str(row.type),
    str(row.method),
    str(row.status),
    str(row.currency),
    str(row.stripePaymentIntentId),
    formatIsoDate(row.paidAt),
    formatIsoDate(row.createdAt),
    str(row.notes),
    formatIsoDate(row.cancelledAt),
    str(row.cancellationReason),
    str(row.invoiceNumbers),
  ]);
}

// ---------------------------------------------------------------------------
// Reservations
// ---------------------------------------------------------------------------

const RESERVATION_HEADERS = [
  "Reservation #",
  "Status",
  "Customer Name",
  "Customer Email",
  "Customer Phone",
  "Company",
  "Start Date",
  "End Date",
  "Items",
  "Subtotal Excl. Tax",
  "Tax",
  "Deposit",
  "Delivery Fee",
  "Discount",
  "Total",
  "Outbound Method",
  "Return Method",
  "Delivery Address",
  "Customer Notes",
  "Internal Notes",
  "Created At",
];

async function queryReservationsData(storeId: string, params: ExportParams) {
  const rows = await db.query.reservations.findMany({
    where: and(
      eq(reservations.storeId, storeId),
      // Test reservations are never exported.
      excludeTestReservations(),
      params.startDate && params.endDate
        ? between(reservations.createdAt, params.startDate, params.endDate)
        : undefined,
    ),
    orderBy: [desc(reservations.createdAt)],
    with: {
      customer: true,
      items: {
        columns: {
          quantity: true,
          productSnapshot: true,
        },
      },
    },
  });

  return rows;
}

function formatItemsSummary(
  items: Array<{ quantity: number; productSnapshot: { name: string } | null }>,
): string {
  return items
    .map((item) => {
      const name = item.productSnapshot?.name ?? "?";
      return item.quantity > 1 ? `${name} x${item.quantity}` : name;
    })
    .join("; ");
}

function formatAddress(reservation: {
  deliveryAddress: string | null;
  deliveryCity: string | null;
  deliveryPostalCode: string | null;
  deliveryCountry: string | null;
}): string {
  return [
    reservation.deliveryAddress,
    reservation.deliveryPostalCode,
    reservation.deliveryCity,
    reservation.deliveryCountry,
  ]
    .filter(Boolean)
    .join(", ");
}

function reservationsToRows(data: Awaited<ReturnType<typeof queryReservationsData>>): string[][] {
  return data.map((row) => [
    str(row.number),
    str(row.status),
    [row.customer?.firstName, row.customer?.lastName].filter(Boolean).join(" "),
    str(row.customer?.email),
    str(row.customer?.phone),
    str(row.customer ? resolveReservationBilling(row, row.customer).companyName : null),
    formatIsoDate(row.startDate),
    formatIsoDate(row.endDate),
    formatItemsSummary(row.items),
    str(row.subtotalExclTax ?? row.subtotalAmount),
    str(row.taxAmount),
    str(row.depositAmount),
    str(row.deliveryFee),
    str(row.discountAmount),
    str(row.totalAmount),
    str(row.outboundMethod),
    str(row.returnMethod),
    formatAddress(row),
    str(row.customerNotes),
    str(row.internalNotes),
    formatIsoDate(row.createdAt),
  ]);
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

const PRODUCT_HEADERS = [
  "Name",
  "Category",
  "Price",
  "Deposit",
  "Pricing Mode",
  "Quantity",
  "Status",
  "Created At",
];

async function queryProductsData(storeId: string) {
  const rows = await db
    .select({
      name: products.name,
      categoryName: categories.name,
      price: products.price,
      deposit: products.deposit,
      pricingMode: products.pricingMode,
      quantity: effectiveProductQuantitySql(),
      status: products.status,
      createdAt: products.createdAt,
    })
    .from(products)
    .leftJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.storeId, storeId))
    .orderBy(asc(products.name));

  return rows;
}

function productsToRows(data: Awaited<ReturnType<typeof queryProductsData>>): string[][] {
  return data.map((row) => [
    str(row.name),
    str(row.categoryName),
    str(row.price),
    str(row.deposit),
    str(row.pricingMode),
    str(row.quantity),
    str(row.status),
    formatIsoDate(row.createdAt),
  ]);
}

// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

const INVOICE_HEADERS = {
  en: [
    "Invoice #",
    "Type",
    "Issue Date",
    "Corrects Invoice #",
    "Customer",
    "Reservation #",
    "Service From",
    "Service To",
    "VAT Rate %",
    "Net",
    "VAT",
    "Gross",
    "Currency",
  ],
  de: [
    "Rechnungsnummer",
    "Art",
    "Rechnungsdatum",
    "Storno/Korrektur zu",
    "Kunde",
    "Buchung",
    "Leistung von",
    "Leistung bis",
    "USt-Satz %",
    "Netto",
    "USt",
    "Brutto",
    "Währung",
  ],
};
const INVOICE_TYPES = {
  en: {
    invoice: "Invoice",
    credit_note: "Credit note",
    supplement: "Later charge",
    correction: "Correction",
    cancellation: "Cancellation",
  },
  de: {
    invoice: "Rechnung",
    credit_note: "Gutschrift",
    supplement: "Nachberechnung",
    correction: "Rechnungskorrektur",
    cancellation: "Stornorechnung",
  },
};

function invoicesToRows(
  data: Awaited<ReturnType<typeof queryInvoiceJournal>>,
  language: "de" | "en",
): string[][] {
  return data.map((row) => [
    row.number,
    INVOICE_TYPES[language][row.document],
    row.issueDate,
    row.correctsNumber,
    row.customer,
    row.reservationNumber,
    row.serviceStart,
    row.serviceEnd,
    row.taxRate,
    row.net,
    row.tax,
    row.gross,
    row.currency,
  ]);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface ExportData {
  headers: string[];
  rows: string[][];
  json: Record<string, unknown>[];
}

export async function queryExportData(storeId: string, params: ExportParams): Promise<ExportData> {
  switch (params.type) {
    case "payments": {
      const data = await queryPaymentsData(storeId, params);
      return { headers: PAYMENT_HEADERS, rows: paymentsToRows(data), json: data };
    }
    case "reservations": {
      const data = await queryReservationsData(storeId, params);
      return { headers: RESERVATION_HEADERS, rows: reservationsToRows(data), json: data };
    }
    case "products": {
      const data = await queryProductsData(storeId);
      return { headers: PRODUCT_HEADERS, rows: productsToRows(data), json: data };
    }
    case "invoices": {
      const data = params.days ? await queryInvoiceJournal(storeId, params.days) : [];
      const language = params.german ? "de" : "en";
      return {
        headers: INVOICE_HEADERS[language],
        rows: invoicesToRows(data, language),
        json: data,
      };
    }
    case "customers":
      return queryCustomersExport(storeId, params);
    case "service_requests":
      return queryServiceRequestsExport(storeId, params);
  }
}
