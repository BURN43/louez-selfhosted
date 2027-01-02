import type { InvoiceLineSnapshot } from "@louez/types";

import { fromCents, sumLineCents, toCents } from "./core";
import { type GermanInvoice, type IssuedGermanInvoice, sumVatByRate } from "./german-invoice";

/**
 * The correction that lowers an issued German invoice without cancelling it ("Rechnungskorrektur",
 * never "Gutschrift": § 14 UStG keeps that word for an invoice the customer writes). Amounts are
 * typed with VAT. Pure, as german-invoice.ts.
 */

const DISCOUNT = "Nachlass";

export type GermanCorrectionInput = { reason: string } & (
  | { discount: string }
  | { lines: readonly { lineId: string; amount: string }[] }
);

interface RemainingRate {
  taxRate: string;
  exemptionReason: string | null;
  grossCents: number;
  taxCents: number;
}

/** What is left of an invoice once its corrections are taken off. */
export const remainingOfInvoice = (
  invoice: IssuedGermanInvoice,
  corrections: readonly IssuedGermanInvoice[],
) => {
  const correctedLines = corrections.flatMap((correction) => correction.lines);
  const rates: RemainingRate[] = invoice.vatBreakdown.map((entry) => {
    const corrected = corrections.flatMap((correction) =>
      correction.vatBreakdown.filter((other) => other.taxRate === entry.taxRate),
    );
    const taxCents = corrected.reduce(
      (cents, other) => cents - toCents(other.taxAmount),
      toCents(entry.taxAmount),
    );
    const netCents = corrected.reduce(
      (cents, other) => cents - toCents(other.taxableAmount),
      toCents(entry.taxableAmount),
    );
    return {
      taxRate: entry.taxRate,
      exemptionReason: entry.exemptionReason,
      grossCents: netCents + taxCents,
      taxCents,
    };
  });
  const totalCents = rates.reduce((cents, rate) => cents + rate.grossCents, 0);
  return {
    rates,
    totalCents,
    /** The lines that can still be lowered: never more than the line, nor than its VAT rate holds. */
    lines: invoice.lines.flatMap((line) => {
      const rate = rates.find((entry) => entry.taxRate === line.taxRate);
      const own = correctedLines.filter((corrected) => corrected.id === line.id);
      const leftCents = Math.min(
        toCents(line.totalInclTax) - sumLineCents(own, "totalInclTax"),
        rate?.grossCents ?? 0,
      );
      return leftCents > 0
        ? [{ lineId: line.id, description: line.description, remaining: fromCents(leftCents) }]
        : [];
    }),
  };
};

/** The gross cents each corrected line takes off; null when it is nothing, or more than is left. */
const readAmounts = (
  invoice: IssuedGermanInvoice,
  remaining: ReturnType<typeof remainingOfInvoice>,
  input: GermanCorrectionInput,
): { id: string; description: string; taxRate: string; cents: number }[] | null => {
  if ("discount" in input) {
    const discountCents = toCents(input.discount);
    if (discountCents <= 0 || discountCents >= remaining.totalCents) return null;
    // Spread over the VAT rates by what is left of each; the last one takes the rounding.
    const rates = remaining.rates.filter((rate) => rate.grossCents > 0);
    let restCents = discountCents;
    let restGross = rates.reduce((cents, rate) => cents + rate.grossCents, 0);
    return rates.flatMap((rate) => {
      const cents = Math.round((restCents * rate.grossCents) / restGross);
      restCents -= cents;
      restGross -= rate.grossCents;
      return cents > 0
        ? [
            {
              id: `correction-discount:${rate.taxRate}`,
              description: DISCOUNT,
              taxRate: rate.taxRate,
              cents,
            },
          ]
        : [];
    });
  }

  const amounts = input.lines.filter((line) => toCents(line.amount) !== 0);
  if (new Set(amounts.map((line) => line.lineId)).size !== amounts.length) return null;
  const lines: NonNullable<ReturnType<typeof readAmounts>> = [];
  for (const { lineId, amount } of amounts) {
    const left = remaining.lines.find((line) => line.lineId === lineId);
    const line = invoice.lines.find((entry) => entry.id === lineId);
    const cents = toCents(amount);
    if (!left || !line || cents < 0 || cents > toCents(left.remaining)) return null;
    lines.push({
      id: lineId,
      description: `Minderung: ${line.description}`,
      taxRate: line.taxRate,
      cents,
    });
  }
  const totalCents = lines.reduce((cents, line) => cents + line.cents, 0);
  const fitsRates = remaining.rates.every(
    (rate) =>
      lines
        .filter((line) => line.taxRate === rate.taxRate)
        .reduce((cents, line) => cents + line.cents, 0) <= rate.grossCents,
  );
  return totalCents > 0 && totalCents < remaining.totalCents && fitsRates ? lines : null;
};

/**
 * The correction's content, or null when it takes off nothing, or all that is left: that is a
 * cancellation. The VAT comes from the whole: what the invoice owes at each rate before, less what
 * it owes after, so that many small corrections never drift from the invoice by a cent.
 */
export const buildGermanCorrection = (
  invoice: IssuedGermanInvoice,
  corrections: readonly IssuedGermanInvoice[],
  input: GermanCorrectionInput,
): GermanInvoice | null => {
  const remaining = remainingOfInvoice(invoice, corrections);
  const amounts = readAmounts(invoice, remaining, input);
  if (!amounts) return null;

  const lines = remaining.rates.flatMap((rate): InvoiceLineSnapshot[] => {
    const ofRate = amounts.filter((line) => line.taxRate === rate.taxRate);
    if (ofRate.length === 0) return [];
    const percent = Number(rate.taxRate);
    const taxIn = (grossCents: number) => Math.round((grossCents * percent) / (100 + percent));
    const grossCents = ofRate.reduce((cents, line) => cents + line.cents, 0);
    const taxCents = Math.min(
      grossCents,
      Math.max(0, rate.taxCents - taxIn(rate.grossCents - grossCents)),
    );
    const taxes = ofRate.map((line) => taxIn(line.cents));
    const largest = ofRate.reduce(
      (best, line, index) => (line.cents > ofRate[best].cents ? index : best),
      0,
    );
    taxes[largest] += taxCents - taxes.reduce((cents, tax) => cents + tax, 0);
    return ofRate.map((line, index) => ({
      id: line.id,
      description: line.description,
      quantity: "1",
      unitPriceExclTax: fromCents(line.cents - taxes[index]),
      totalExclTax: fromCents(line.cents - taxes[index]),
      taxRate: line.taxRate,
      taxAmount: fromCents(taxes[index]),
      totalInclTax: fromCents(line.cents),
    }));
  });
  const totalCents = sumLineCents(lines, "totalInclTax");
  const exemptionReason = invoice.vatBreakdown[0]?.exemptionReason ?? null;
  return {
    seller: invoice.seller,
    buyer: invoice.buyer,
    lines,
    vatBreakdown: sumVatByRate(lines, exemptionReason),
    totals: {
      totalExclTax: fromCents(sumLineCents(lines, "totalExclTax")),
      totalTax: fromCents(sumLineCents(lines, "taxAmount")),
      totalInclTax: fromCents(totalCents),
    },
    processingRule: invoice.processingRule,
    details: {
      reservationNumber: invoice.details.reservationNumber,
      servicePeriod: invoice.details.servicePeriod,
      payments: [],
      amountPaid: "0.00",
      amountDue: fromCents(totalCents),
      corrects: {
        number: invoice.number,
        issueDate: invoice.issueDate,
        reason: input.reason,
        newTotal: fromCents(remaining.totalCents - totalCents),
      },
      ...(invoice.details.compensation ? { compensation: true as const } : {}),
    },
  };
};
