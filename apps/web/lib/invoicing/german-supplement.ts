import type { GermanInvoiceProblem } from "@louez/api/contracts/invoices";
import type { DepositDeduction } from "@louez/api/services/deposit-deductions";
import type { GermanInvoicePayment, InvoiceLineSnapshot } from "@louez/types";

import { fromCents, sumLineCents, toCents } from "./core";
import {
  buildLines,
  buildParties,
  findPartyProblems,
  type GermanInvoice,
  type GermanInvoiceSource,
  hasProfile,
  INVOICEABLE_STATUSES,
  type ProfiledSource,
  SMALL_BUSINESS_EXEMPTION,
  sumVatByRate,
} from "./german-invoice";

/**
 * A later charge: a second invoice of the booking for what its first one does not hold. Either
 * services (a late return, cleaning, extra kilometres), taxed as the rental is, or compensation
 * for damage, outside the scope of VAT. Never both: EN 16931 refuses an invoice that mixes them
 * (BR-O-11 to BR-O-14). Pure, as german-invoice.ts.
 */

export const COMPENSATION_REASON =
  "Echter Schadensersatz, nicht steuerbar (kein Leistungsaustausch)";

export interface GermanSupplementInput {
  compensation: boolean;
  /** Lines added to the booking since its invoice, billed as the booking holds them. */
  itemIds: readonly string[];
  /** The amounts of the return report the free lines stand for. */
  deductionIds: readonly string[];
  /** Free lines; the price is for one, with VAT. */
  charges: readonly { description: string; quantity: number; unitPrice: string }[];
}

interface SupplementSource {
  /** The booking, its `payments` those this charge states. */
  source: GermanInvoiceSource;
  /** The booking's standing invoice; null without one. */
  invoice: { number: string; issueDate: string } | null;
  /** The booking's lines on no standing invoice. */
  newItemIds: ReadonlySet<string>;
  /** The return report's amounts on no standing invoice. */
  deductions: readonly DepositDeduction[];
}

const buildItemLines = (source: ProfiledSource, itemIds: readonly string[]) => {
  const items = source.items.filter((item) => itemIds.includes(item.id));
  if (items.length === 0) return [];
  // These lines alone: the delivery and the booking's discount stay on its invoice.
  const reservation = {
    ...source.reservation,
    deliveryFee: null,
    discountAmount: null,
    subtotalExclTax: null,
  };
  const alone = { ...source, items, reservation, totalAmount: "0.00" };
  return buildLines(alone);
};

const buildChargeLines = (
  source: ProfiledSource,
  { compensation, charges }: GermanSupplementInput,
): InvoiceLineSnapshot[] => {
  const tax = source.store.settings?.tax;
  const untaxed = compensation || source.seller.smallBusiness || !tax?.enabled;
  const percent = untaxed ? 0 : Number(tax?.defaultRate ?? 0);
  return charges.map(({ description, quantity, unitPrice }, index) => {
    const grossCents = Math.round(toCents(unitPrice) * quantity);
    const netCents = Math.round((grossCents * 100) / (100 + percent));
    return {
      id: `charge:${index + 1}`,
      description,
      quantity: String(quantity),
      unitPriceExclTax: fromCents(Math.round(netCents / quantity)),
      totalExclTax: fromCents(netCents),
      taxRate: percent.toFixed(2),
      taxAmount: fromCents(grossCents - netCents),
      totalInclTax: fromCents(grossCents),
    };
  });
};

const buildSupplementLines = (source: ProfiledSource, input: GermanSupplementInput) => {
  const itemLines = input.compensation ? [] : buildItemLines(source, input.itemIds);
  return { itemLines, lines: [...itemLines, ...buildChargeLines(source, input)] };
};

/** The lines a supplement may take over from the booking, with their gross amount. */
export const listNewItems = (source: GermanInvoiceSource, newItemIds: ReadonlySet<string>) =>
  hasProfile(source)
    ? source.items
        .filter((item) => newItemIds.has(item.id))
        .map((item) => ({
          id: item.id,
          description: item.productSnapshot.name,
          total: fromCents(sumLineCents(buildItemLines(source, [item.id]), "totalInclTax")),
        }))
    : [];

export const findGermanSupplementProblems = (
  { source, invoice, newItemIds, deductions }: SupplementSource,
  input: GermanSupplementInput,
): GermanInvoiceProblem[] => {
  if (source.isTest) return ["testReservation"];
  if (!INVOICEABLE_STATUSES.has(source.status)) return ["reservationNotBooked"];
  if (!invoice) return ["invoiceMissing"];
  if (input.itemIds.some((id) => !newItemIds.has(id))) return ["alreadyInvoiced"];
  const kind = input.compensation ? "damage" : "service";
  const offered = new Set(deductions.flatMap((entry) => (entry.kind === kind ? entry.id : [])));
  if (input.deductionIds.some((id) => !offered.has(id))) return ["alreadyInvoiced"];
  if (!hasProfile(source)) return ["sellerMissing"];
  const { lines } = buildSupplementLines(source, input);
  const totalCents = sumLineCents(lines, "totalInclTax");
  const problems = findPartyProblems(source, totalCents);
  if (totalCents <= 0) problems.push("nothingToInvoice");
  if (
    !input.compensation &&
    !source.seller.smallBusiness &&
    lines.some((line) => Number(line.taxRate) <= 0)
  ) {
    problems.push("taxRateMissing");
  }
  return problems;
};

/** The content. Call it only once `findGermanSupplementProblems` found nothing. */
export const buildGermanSupplement = (
  { source, invoice }: SupplementSource,
  input: GermanSupplementInput,
  /** What of the deposit still held may settle it. */
  deposit: { available: string; day: string } | null,
): GermanInvoice => {
  if (!hasProfile(source) || !invoice) throw new Error("A later charge adds to an issued invoice");
  const { itemLines, lines } = buildSupplementLines(source, input);
  const totalCents = sumLineCents(lines, "totalInclTax");
  const receivedCents = source.payments.reduce((cents, entry) => cents + toCents(entry.amount), 0);
  const openCents = Math.max(0, totalCents - receivedCents);
  const depositCents = deposit ? Math.min(openCents, toCents(deposit.available)) : 0;
  const payments: GermanInvoicePayment[] =
    deposit && depositCents > 0
      ? [
          ...source.payments,
          { date: deposit.day, method: "deposit", amount: fromCents(depositCents) },
        ]
      : source.payments;
  const exemptionReason = input.compensation
    ? COMPENSATION_REASON
    : source.seller.smallBusiness
      ? SMALL_BUSINESS_EXEMPTION
      : null;
  return {
    ...buildParties(source),
    lines,
    vatBreakdown: sumVatByRate(lines, exemptionReason),
    totals: {
      totalExclTax: fromCents(sumLineCents(lines, "totalExclTax")),
      totalTax: fromCents(sumLineCents(lines, "taxAmount")),
      totalInclTax: fromCents(totalCents),
    },
    details: {
      reservationNumber: source.reservationNumber,
      servicePeriod: source.servicePeriod,
      payments,
      amountPaid: fromCents(Math.min(totalCents, receivedCents + depositCents)),
      amountDue: fromCents(openCents - depositCents),
      supplements: {
        number: invoice.number,
        issueDate: invoice.issueDate,
        itemIds: input.compensation ? [] : [...input.itemIds],
        itemsTotal: fromCents(sumLineCents(itemLines, "totalInclTax")),
        ...(input.deductionIds.length > 0 ? { deductionIds: [...input.deductionIds] } : {}),
      },
      ...(input.compensation ? { compensation: true as const } : {}),
    },
  };
};
