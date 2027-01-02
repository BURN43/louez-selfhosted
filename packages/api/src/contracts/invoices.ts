import { z } from "zod";

import { apiError } from "../platform/errors";

/** The invoices the store issues for its reservations, and the ones it receives. */

export const generateReservationInvoiceInput = z.object({
  reservationId: z.string().length(21),
  /** E-mails the invoices issued now to the customer, or not; absent, the store's setting decides. */
  sendToCustomer: z.boolean().optional(),
});
/** How many of the reservation's payments got their invoice now. */
export const generateReservationInvoiceOutput = z.object({ generatedCount: z.number().int() });

/**
 * What keeps a German invoice from being issued: a statement § 14 UStG asks for that is missing,
 * or a case this invoice cannot state correctly. The dashboard says each in its own words.
 */
export const GERMAN_INVOICE_PROBLEMS = [
  "testReservation",
  "alreadyInvoiced",
  "invoiceMissing",
  "reservationNotBooked",
  "nothingToInvoice",
  "sellerMissing",
  "sellerName",
  "sellerAddress",
  "sellerTaxNumber",
  "customerName",
  "customerAddress",
  "foreignBusiness",
  "taxRateMissing",
  "amountsDiffer",
] as const;
export type GermanInvoiceProblem = (typeof GERMAN_INVOICE_PROBLEMS)[number];

const moneyText = z.string().regex(/^-?\d+\.\d{2}$/);

/** What the German invoice of a reservation would say, before it is issued for good. */
export const getInvoiceDraftInput = generateReservationInvoiceInput;
export const getInvoiceDraftOutput = z.object({
  problems: z.array(z.enum(GERMAN_INVOICE_PROBLEMS)),
  /** Null while something is missing. */
  draft: z
    .object({
      customerName: z.string(),
      servicePeriod: z.object({ start: z.iso.date(), end: z.iso.date() }),
      currency: z.string().length(3),
      totalExclTax: moneyText,
      totalTax: moneyText,
      totalInclTax: moneyText,
      amountPaid: moneyText,
      amountDue: moneyText,
      smallBusiness: z.boolean(),
      /** A later charge for damage: outside the scope of VAT. */
      compensation: z.boolean(),
    })
    .nullable(),
  /** Damage and the like, collected beside the rental: not on this invoice. */
  hasOtherCharges: z.boolean(),
});
export type InvoiceDraft = z.infer<typeof getInvoiceDraftOutput>;

const invoiceText = (max: number) => z.string().trim().min(1).max(max);
const typedMoney = z.string().regex(/^\d{1,7}(\.\d{1,2})?$/);

/** What a German booking can still be charged for after its invoice. */
export const getInvoiceSupplementDraftInput = generateReservationInvoiceInput;
export const getInvoiceSupplementDraftOutput = z.object({
  currency: z.string().length(3),
  /** Lines added to the booking since its invoice. */
  newItems: z.array(z.object({ id: z.string(), description: z.string(), total: moneyText })),
  /** What the return report keeps from the deposit and no invoice charges yet. */
  deductions: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      amount: moneyText,
      kind: z.enum(["service", "damage"]),
    }),
  ),
  /** Of the booked mileage package; null without one. */
  extraKmPrice: moneyText.nullable(),
  /** Received, neither given back nor kept yet. */
  depositHeld: moneyText,
});
export type InvoiceSupplementDraft = z.infer<typeof getInvoiceSupplementDraftOutput>;

/** A later charge: services with VAT, or (`compensation`) damage without, never both. */
export const invoiceSupplementInput = z
  .object({
    reservationId: z.string().length(21),
    compensation: z.boolean(),
    itemIds: z.array(z.string().length(21)).max(100),
    /** The amounts of the return report the charges stand for, all of the charge's own kind. */
    deductionIds: z.array(z.string().max(32)).max(20),
    charges: z
      .array(
        z.object({
          description: invoiceText(200),
          quantity: z.number().positive().max(1_000_000).multipleOf(0.01),
          /** For one, with VAT. */
          unitPrice: typedMoney,
        }),
      )
      .max(30),
    /** Settle it from the deposit still held, as far as that goes. */
    useDeposit: z.boolean(),
  })
  .refine((input) => input.charges.length + input.itemIds.length > 0)
  .refine((input) => !input.compensation || input.itemIds.length === 0);
export type InvoiceSupplementInput = z.infer<typeof invoiceSupplementInput>;
export const issuedInvoiceOutput = z.object({ number: z.string() });

/** What a correction can still take off a German invoice, with VAT. */
export const getInvoiceCorrectionDraftInput = z.object({ invoiceId: z.string().length(21) });
export const getInvoiceCorrectionDraftOutput = z.object({
  currency: z.string().length(3),
  total: moneyText,
  lines: z.array(z.object({ lineId: z.string(), description: z.string(), remaining: moneyText })),
});
export type InvoiceCorrectionDraft = z.infer<typeof getInvoiceCorrectionDraftOutput>;

/** Lowers an issued German invoice: one discount on all of it, or an amount per line. */
export const correctInvoiceInput = z.object({
  invoiceId: z.string().length(21),
  reason: invoiceText(300),
  change: z.union([
    z.strictObject({ discount: typedMoney }),
    z.strictObject({
      lines: z
        .array(z.object({ lineId: z.string().min(1).max(64), amount: typedMoney }))
        .min(1)
        .max(200),
    }),
  ]),
});
export type CorrectInvoiceInput = z.infer<typeof correctInvoiceInput>;
export const previewInvoiceCorrectionOutput = z.object({
  currency: z.string().length(3),
  totalExclTax: moneyText,
  totalTax: moneyText,
  totalInclTax: moneyText,
  /** What the invoice comes to afterwards. */
  newTotal: moneyText,
});
export type InvoiceCorrectionPreview = z.infer<typeof previewInvoiceCorrectionOutput>;

export const cancelInvoiceInput = z.object({ invoiceId: z.string().length(21) });
/** The number of the invoice that cancels it. */
export const cancelInvoiceOutput = z.object({ number: z.string() });

/** Letters and digits only: a prefix is part of a number, a file name and the invoice's XML. */
const numberPrefix = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{1,8}$/);
const nextNumber = z.number().int().min(1).max(999_999);

/** The two number series of a German store: `RE-2027-0001`, `ST-2027-0001`. */
export const invoiceNumberingOutput = z.object({
  year: z.number().int(),
  invoicePrefix: z.string(),
  cancellationPrefix: z.string(),
  nextInvoiceNumber: z.number().int(),
  nextCancellationNumber: z.number().int(),
});
export type InvoiceNumbering = z.infer<typeof invoiceNumberingOutput>;
export const updateInvoiceNumberingInput = z.object({
  invoicePrefix: numberPrefix,
  cancellationPrefix: numberPrefix,
  nextInvoiceNumber: nextNumber,
  nextCancellationNumber: nextNumber,
});
export type UpdateInvoiceNumberingInput = z.infer<typeof updateInvoiceNumberingInput>;

export const recheckInvoiceTransmissionInput = z.object({ invoiceId: z.string().length(21) });
export const recheckInvoiceTransmissionOutput = z.object({
  transmissionStatus: z.enum([
    "not_applicable",
    "pending",
    "sent",
    "validated",
    "rejected",
    "failed",
  ]),
});
export type RecheckInvoiceTransmissionOutput = z.infer<typeof recheckInvoiceTransmissionOutput>;

export const purchaseInvoiceInput = z.object({ receivedInvoiceId: z.string().length(21) });
export const refusePurchaseInvoiceInput = purchaseInvoiceInput.extend({
  // Free text forwarded to the PDP network, so it is bounded and trimmed here.
  reason: z.string().trim().max(500).optional(),
});
export const purchaseInvoiceWriteOutput = z.object({ ok: z.literal(true) });

export const invoiceErrors = {
  /** No such reservation in this store, or a store that issues no invoices. */
  invoicingDisabled: () =>
    apiError("CONFLICT", "INVOICING_DISABLED", {
      message: "This store issues no invoices, or has no such reservation.",
      i18nKey: "errors.generic",
    }),
  notFound: (id: string) =>
    apiError("NOT_FOUND", "INVOICE_NOT_FOUND", {
      message: `This store has no invoice ${id}.`,
      i18nKey: "errors.generic",
      details: { id },
    }),
  /** A German invoice something is missing for, or that this invoice cannot state. */
  notReady: (problems: readonly GermanInvoiceProblem[]) =>
    apiError("CONFLICT", "INVOICE_NOT_READY", {
      message: `The invoice cannot be issued: ${problems.join(", ")}.`,
      i18nKey: "errors.generic",
      details: { problems: [...problems] },
    }),
  alreadyCancelled: (id: string) =>
    apiError("CONFLICT", "INVOICE_ALREADY_CANCELLED", {
      message: `The invoice ${id} is already cancelled, or is itself a cancellation.`,
      i18nKey: "errors.generic",
      details: { id },
    }),
  correctionAmount: (id: string) =>
    apiError("CONFLICT", "INVOICE_CORRECTION_AMOUNT", {
      message: `A correction takes off less than what is left of the invoice ${id}: cancel it instead.`,
      i18nKey: "dashboard.invoices.correct.tooHigh",
      details: { id },
    }),
  prefixTaken: () =>
    apiError("CONFLICT", "INVOICE_PREFIX_TAKEN", {
      message: "Invoices and cancellations need two prefixes, neither used by the other before.",
      i18nKey: "dashboard.invoices.numbering.prefixTaken",
    }),
  numberTaken: (lowest: number) =>
    apiError("CONFLICT", "INVOICE_NUMBER_TAKEN", {
      message: `Numbers below ${lowest} are already given: the next one can only go up.`,
      i18nKey: "dashboard.invoices.numbering.numberTaken",
      details: { lowest },
    }),
};

export const purchaseInvoiceErrors = {
  /** Unknown invoice, no connected platform, or a refusal of the platform: the app logged which. */
  failed: () =>
    apiError("CONFLICT", "PURCHASE_INVOICE_ACTION_FAILED", {
      message: "The invoicing platform did not take this answer to the received invoice.",
      i18nKey: "errors.generic",
    }),
  syncFailed: () =>
    apiError("CONFLICT", "PURCHASE_INVOICE_SYNC_FAILED", {
      message: "The received invoices could not be read from the invoicing platform.",
      i18nKey: "errors.generic",
      retryable: true,
    }),
};
