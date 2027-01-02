import { isPaymentInCurrency, isStripeRefundRow, type SettledPaymentRow } from "@louez/utils";

import { toCents } from "./core";

/** What a booking's payments say of its deposit, for the German deposit statement. */
export interface DepositStatement {
  received: { date: string; method: string; cents: number }[];
  kept: { date: string; cents: number; reason: string | null; invoiceNumber: string | null }[];
  returned: { date: string; method: string; cents: number }[];
  /** Still held, neither kept nor given back. */
  openCents: number;
}

export type DepositStatementPayment = SettledPaymentRow & {
  id: string;
  method: string;
  notes: string | null;
  /** The store's day. */
  day: string;
};

/**
 * The deposit's money, counted as `depositBalance` (packages/api services/payment-amount.ts) counts
 * it, and the damage payments as the dashboard takes them off the deposit to give back. Nothing is
 * stored: the payments are the record.
 */
export const buildDepositStatement = (
  payments: readonly DepositStatementPayment[],
  currency: string,
  /** The standing invoice each payment is stated on, and what it was for. */
  invoiceOf: ReadonlyMap<string, { number: string; reason: string }>,
): DepositStatement => {
  const rows = payments.filter(
    (payment) => payment.status === "completed" && isPaymentInCurrency(payment, currency),
  );
  const isTaken = (type: string) => type === "deposit" || type === "deposit_capture";
  const byId = new Map(rows.map((row) => [row.id, row]));
  const stripeReturns = rows.filter(
    (row) => row.type === "deposit_return" && isStripeRefundRow(row),
  );
  const refundedBy = (id: string, among: readonly DepositStatementPayment[]) =>
    among
      .filter((row) => row.refundOfPaymentId === id)
      .reduce((cents, row) => cents + toCents(row.amount), 0);

  const received = rows
    .filter((row) => isTaken(row.type) && !row.refundOfPaymentId && !isStripeRefundRow(row))
    .map((row) => ({
      date: row.day,
      method: row.method,
      // A Stripe refund is taken off the charge it gives back: what was received is both.
      cents: toCents(row.amount) + refundedBy(row.id, stripeReturns),
    }));
  const returned = rows
    .filter(
      (row) =>
        row.type === "deposit_return" &&
        (!row.refundOfPaymentId || isTaken(byId.get(row.refundOfPaymentId)?.type ?? "")),
    )
    .map((row) => ({ date: row.day, method: row.method, cents: toCents(row.amount) }));

  const sum = (entries: readonly { cents: number }[]) =>
    entries.reduce((cents, entry) => cents + entry.cents, 0);
  let heldCents = Math.max(0, sum(received) - sum(returned));
  const kept: DepositStatement["kept"] = [];
  for (const row of rows) {
    if (row.type !== "damage" || row.refundOfPaymentId || isStripeRefundRow(row)) continue;
    const damageCents =
      toCents(row.amount) -
      refundedBy(
        row.id,
        rows.filter((other) => !isStripeRefundRow(other)),
      );
    // Damage paid beside a deposit already given back was not kept from it.
    const cents = Math.min(heldCents, damageCents);
    if (cents <= 0) continue;
    heldCents -= cents;
    const invoice = invoiceOf.get(row.id);
    kept.push({
      date: row.day,
      cents,
      reason: invoice?.reason ?? (row.notes?.trim() || null),
      invoiceNumber: invoice?.number ?? null,
    });
  }
  return { received, kept, returned, openCents: heldCents };
};
