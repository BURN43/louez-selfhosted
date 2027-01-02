import type {
  GermanInvoiceDetails,
  GermanInvoicePayment,
  InvoiceBuyerSnapshot,
  InvoiceLineSnapshot,
  InvoiceSellerSnapshot,
  InvoiceVatBreakdownSnapshot,
} from "@louez/types";
import type { GermanInvoiceProblem } from "@louez/api/contracts/invoices";

import {
  buildFullInvoiceLines,
  fromCents,
  sumLineCents,
  toBuyerSnapshot,
  toCents,
  toSellerSnapshot,
  type BuildInvoiceSnapshotsSource,
} from "./core";
import type { GermanSellerTaxFacts } from "./german-seller";

/**
 * The German invoice (§ 14 UStG): one per reservation, issued by hand, with every line, the
 * rental period, what was paid and what remains. Pure: the service reads the rows, claims the
 * number and stores the result.
 */

export const SMALL_BUSINESS_EXEMPTION =
  "Steuerfreier Umsatz eines Kleinunternehmers gemäß § 19 UStG";

/** Up to €250 gross an invoice needs no customer address (§ 33 UStDV). */
const SMALL_INVOICE_CENTS = 250_00;

/** A reservation the store committed to; a request or a quote is billed nothing. */
export const INVOICEABLE_STATUSES: ReadonlySet<string> = new Set([
  "confirmed",
  "ongoing",
  "completed",
]);

/** What rounding each line to the cent may leave between the lines and the reservation's total. */
const ROUNDING_TOLERANCE_CENTS = 2;

export interface GermanInvoiceSource extends Omit<BuildInvoiceSnapshotsSource, "legalProfile"> {
  legalProfile: BuildInvoiceSnapshotsSource["legalProfile"] | null;
  seller: GermanSellerTaxFacts;
  status: string;
  isTest: boolean;
  /** An invoice not cancelled stands for this reservation. */
  alreadyInvoiced: boolean;
  reservationNumber: string;
  totalAmount: string;
  servicePeriod: GermanInvoiceDetails["servicePeriod"];
  /** Received for the rental, net of what was given back. */
  payments: GermanInvoicePayment[];
}

export interface GermanInvoice {
  seller: InvoiceSellerSnapshot;
  buyer: InvoiceBuyerSnapshot;
  lines: InvoiceLineSnapshot[];
  vatBreakdown: InvoiceVatBreakdownSnapshot[];
  totals: { totalExclTax: string; totalTax: string; totalInclTax: string };
  processingRule: "b2b" | "b2c";
  details: GermanInvoiceDetails;
}

export type ProfiledSource = GermanInvoiceSource & {
  legalProfile: NonNullable<GermanInvoiceSource["legalProfile"]>;
};

export const hasProfile = (source: GermanInvoiceSource): source is ProfiledSource =>
  source.legalProfile !== null;

const isBlank = (value: string | null | undefined) => !value?.trim();

export const buildLines = (source: ProfiledSource): InvoiceLineSnapshot[] => {
  const lines = buildFullInvoiceLines(source);
  const stated = source.seller.smallBusiness
    ? // The price agreed stands; it holds no VAT to show.
      lines.map((line) => ({
        ...line,
        totalExclTax: line.totalInclTax,
        unitPriceExclTax: fromCents(
          Math.round(toCents(line.totalInclTax) / Number(line.quantity || 1)),
        ),
        taxRate: "0.00",
        taxAmount: "0.00",
      }))
    : lines;
  const difference = toCents(source.totalAmount) - sumLineCents(stated, "totalInclTax");
  if (difference === 0 || Math.abs(difference) > ROUNDING_TOLERANCE_CENTS || !stated.length) {
    return stated;
  }
  const [first, ...rest] = stated;
  return [
    {
      ...first,
      totalExclTax: fromCents(toCents(first.totalExclTax) + difference),
      totalInclTax: fromCents(toCents(first.totalInclTax) + difference),
    },
    ...rest,
  ];
};

/** What the company page must still say before the store can issue any invoice. */
export const findGermanSellerProblems = (
  profile: GermanInvoiceSource["legalProfile"],
  seller: GermanSellerTaxFacts,
): GermanInvoiceProblem[] => {
  if (!profile) return ["sellerMissing"];
  const problems: GermanInvoiceProblem[] = [];
  if (isBlank(profile.legalName)) problems.push("sellerName");
  if (
    isBlank(profile.registeredAddress) ||
    isBlank(profile.registeredPostalCode) ||
    isBlank(profile.registeredCity)
  ) {
    problems.push("sellerAddress");
  }
  if (isBlank(seller.taxNumber) && isBlank(profile.vatNumber)) problems.push("sellerTaxNumber");
  return problems;
};

/** What the two parties' details still miss for an invoice of that total. */
export const findPartyProblems = (
  source: GermanInvoiceSource,
  totalCents: number,
): GermanInvoiceProblem[] => {
  const problems = findGermanSellerProblems(source.legalProfile, source.seller);

  const { customer } = source;
  const isBusiness = customer.customerType === "business";
  if (
    isBusiness
      ? isBlank(customer.companyName)
      : isBlank(customer.lastName) && isBlank(customer.firstName)
  ) {
    problems.push("customerName");
  }
  if (
    totalCents > SMALL_INVOICE_CENTS &&
    (isBlank(customer.address) || isBlank(customer.postalCode) || isBlank(customer.city))
  ) {
    problems.push("customerAddress");
  }
  // § 14a UStG (reverse charge and the like) is not covered here.
  if (isBusiness && (customer.country || "DE") !== "DE") problems.push("foreignBusiness");
  return problems;
};

/** Everything that keeps the invoice from being issued, in the order a person fixes it. */
export const findGermanInvoiceProblems = (source: GermanInvoiceSource): GermanInvoiceProblem[] => {
  if (source.isTest) return ["testReservation"];
  if (source.alreadyInvoiced) return ["alreadyInvoiced"];
  const problems: GermanInvoiceProblem[] = [];
  if (!INVOICEABLE_STATUSES.has(source.status)) problems.push("reservationNotBooked");
  if (toCents(source.totalAmount) <= 0) problems.push("nothingToInvoice");

  problems.push(...findPartyProblems(source, toCents(source.totalAmount)));

  if (hasProfile(source) && !problems.includes("nothingToInvoice")) {
    const lines = buildLines(source);
    if (!source.seller.smallBusiness && lines.some((line) => Number(line.taxRate) <= 0)) {
      problems.push("taxRateMissing");
    }
    if (sumLineCents(lines, "totalInclTax") !== toCents(source.totalAmount)) {
      problems.push("amountsDiffer");
    }
  }
  return problems;
};

export const sumVatByRate = (
  lines: InvoiceLineSnapshot[],
  exemptionReason: string | null,
): InvoiceVatBreakdownSnapshot[] =>
  [...new Set(lines.map((line) => line.taxRate))]
    .sort((left, right) => Number(left) - Number(right))
    .map((taxRate) => {
      const taxed = lines.filter((line) => line.taxRate === taxRate);
      return {
        taxRate,
        taxableAmount: fromCents(sumLineCents(taxed, "totalExclTax")),
        taxAmount: fromCents(sumLineCents(taxed, "taxAmount")),
        exemptionReason,
      };
    });

/** Both parties as the invoice freezes them. */
export const buildParties = (
  source: ProfiledSource,
): Pick<GermanInvoice, "seller" | "buyer" | "processingRule"> => {
  const buyer = toBuyerSnapshot(source);
  return {
    seller: {
      ...toSellerSnapshot(source),
      taxNumber: source.seller.taxNumber,
      ownerName: source.seller.ownerName,
    },
    buyer,
    processingRule: buyer.customerType === "business" ? "b2b" : "b2c",
  };
};

/** The invoice's content. Call it only once `findGermanInvoiceProblems` found nothing. */
export const buildGermanInvoice = (source: GermanInvoiceSource): GermanInvoice => {
  if (!hasProfile(source)) throw new Error("A German invoice needs the store's legal profile");
  const lines = buildLines(source);
  const totalInclTaxCents = sumLineCents(lines, "totalInclTax");
  const paidCents = Math.min(
    totalInclTaxCents,
    Math.max(
      0,
      source.payments.reduce((total, payment) => total + toCents(payment.amount), 0),
    ),
  );
  return {
    ...buildParties(source),
    lines,
    vatBreakdown: sumVatByRate(
      lines,
      source.seller.smallBusiness ? SMALL_BUSINESS_EXEMPTION : null,
    ),
    totals: {
      totalExclTax: fromCents(sumLineCents(lines, "totalExclTax")),
      totalTax: fromCents(sumLineCents(lines, "taxAmount")),
      totalInclTax: fromCents(totalInclTaxCents),
    },
    details: {
      reservationNumber: source.reservationNumber,
      servicePeriod: source.servicePeriod,
      payments: source.payments,
      amountPaid: fromCents(paidCents),
      amountDue: fromCents(totalInclTaxCents - paidCents),
    },
  };
};

/** An invoice as it was issued: what a later document refers to. */
export type IssuedGermanInvoice = GermanInvoice & { number: string; issueDate: string };

/**
 * The invoice that cancels another: the same parties, lines and amounts as it was issued with,
 * never read again from the reservation. Its corrections are undone with it, line by line, so
 * the invoice, its corrections and this one add up to nothing. Amounts are kept positive, as
 * every credit note's are in `invoices`; the document, the XML and the journal show them negative.
 */
export const buildGermanCancellation = (
  original: IssuedGermanInvoice,
  corrections: readonly IssuedGermanInvoice[] = [],
): GermanInvoice => {
  const less = (amount: string, corrected: readonly string[]) =>
    fromCents(corrected.reduce((cents, value) => cents - toCents(value), toCents(amount)));
  const totals = {
    totalExclTax: less(
      original.totals.totalExclTax,
      corrections.map((correction) => correction.totals.totalExclTax),
    ),
    totalTax: less(
      original.totals.totalTax,
      corrections.map((correction) => correction.totals.totalTax),
    ),
    totalInclTax: less(
      original.totals.totalInclTax,
      corrections.map((correction) => correction.totals.totalInclTax),
    ),
  };
  const ofRate = (taxRate: string) =>
    corrections.flatMap((correction) =>
      correction.vatBreakdown.filter((entry) => entry.taxRate === taxRate),
    );
  return {
    seller: original.seller,
    buyer: original.buyer,
    lines: [
      ...original.lines,
      ...corrections.flatMap((correction) =>
        correction.lines.map((line) => ({
          ...line,
          id: `${correction.number}:${line.id}`,
          description: `Aufhebung der Korrektur ${correction.number}: ${line.description}`,
          unitPriceExclTax: less("0.00", [line.unitPriceExclTax]),
          totalExclTax: less("0.00", [line.totalExclTax]),
          taxAmount: less("0.00", [line.taxAmount]),
          totalInclTax: less("0.00", [line.totalInclTax]),
        })),
      ),
    ],
    vatBreakdown: original.vatBreakdown.map((entry) => ({
      ...entry,
      taxableAmount: less(
        entry.taxableAmount,
        ofRate(entry.taxRate).map((corrected) => corrected.taxableAmount),
      ),
      taxAmount: less(
        entry.taxAmount,
        ofRate(entry.taxRate).map((corrected) => corrected.taxAmount),
      ),
    })),
    totals,
    processingRule: original.processingRule,
    details: {
      reservationNumber: original.details.reservationNumber,
      servicePeriod: original.details.servicePeriod,
      payments: [],
      amountPaid: "0.00",
      amountDue: totals.totalInclTax,
      cancels: {
        number: original.number,
        issueDate: original.issueDate,
        ...(corrections.length > 0
          ? { corrections: corrections.map((correction) => correction.number) }
          : {}),
      },
      ...(original.details.compensation ? { compensation: true as const } : {}),
    },
  };
};
