import { db, inspections, invoices, payments, type Transaction } from "@louez/db";
import { and, eq, inArray, ne, sql } from "drizzle-orm";

/**
 * What a return report keeps from the deposit, and what became of it. The report states it, the
 * customer signs it, and it never changes again; an invoice charges it. Everything that names the
 * deposit to give back counts it here.
 */

/** One amount a return report keeps, until an invoice charges it. */
export interface DepositDeduction {
  /** Its report and its place on it. */
  id: string;
  label: string;
  /** Two decimals. */
  amount: string;
  /** Damage is compensation, without VAT; the rest is a service. */
  kind: "service" | "damage";
}

export interface DepositKeeping {
  /** On no standing invoice yet. */
  open: DepositDeduction[];
  /** Taken from the deposit by later charges, and still to be charged. */
  kept: number;
}

interface Supplements {
  deductionIds?: string[];
  depositPaymentId?: string;
}

const supplementsColumn = sql<
  Supplements | string | null
>`JSON_EXTRACT(${invoices.en16931Snapshot}, '$.german.supplements')`;

/** By reservation; one whose return keeps nothing is not in it. */
export async function readDepositKeeping(
  reservationIds: readonly string[],
  executor: Pick<typeof db | Transaction, "select"> = db,
): Promise<Map<string, DepositKeeping>> {
  if (reservationIds.length === 0) return new Map();
  const reports = (
    await executor
      .select({
        id: inspections.id,
        reservationId: inspections.reservationId,
        settlement: inspections.depositDeductions,
      })
      .from(inspections)
      .where(
        and(
          inArray(inspections.reservationId, [...reservationIds]),
          eq(inspections.type, "return"),
          ne(inspections.status, "draft"),
        ),
      )
  ).filter(({ settlement }) => settlement?.deductions.length);
  if (reports.length === 0) return new Map();

  const issued = await executor
    .select({
      id: invoices.id,
      reservationId: invoices.reservationId,
      type: invoices.type,
      kind: invoices.kind,
      precedingInvoiceId: invoices.precedingInvoiceId,
      supplements: supplementsColumn,
    })
    .from(invoices)
    .where(
      inArray(
        invoices.reservationId,
        reports.map(({ reservationId }) => reservationId),
      ),
    );
  // A full cancellation is a plain credit note; a correction leaves its invoice standing.
  const cancelled = new Set(
    issued.flatMap((row) => (row.kind === "credit_note" ? (row.precedingInvoiceId ?? []) : [])),
  );
  const charges = issued.flatMap(({ id, reservationId, type, supplements }) => {
    if (type !== "invoice" || !supplements || cancelled.has(id)) return [];
    const stated: Supplements =
      typeof supplements === "string" ? JSON.parse(supplements) : supplements;
    return stated.deductionIds?.length ? [{ reservationId, ...stated }] : [];
  });
  const charged = new Set(charges.flatMap(({ deductionIds }) => deductionIds ?? []));
  const paymentIds = charges.flatMap(({ depositPaymentId }) => depositPaymentId ?? []);
  const taken = paymentIds.length
    ? await executor
        .select({ reservationId: payments.reservationId, amount: payments.amount })
        .from(payments)
        .where(and(inArray(payments.id, paymentIds), eq(payments.status, "completed")))
    : [];

  return new Map(
    reports.map(({ id, reservationId, settlement }) => {
      const open = (settlement?.deductions ?? [])
        .map(({ label, amount, kind = "service" }, index): DepositDeduction => ({
          id: `${id}:${index}`,
          label,
          amount,
          kind,
        }))
        .filter((deduction) => !charged.has(deduction.id));
      const amounts = [...open, ...taken.filter((row) => row.reservationId === reservationId)];
      const cents = amounts.reduce((sum, { amount }) => sum + Math.round(Number(amount) * 100), 0);
      return [reservationId, { open, kept: cents / 100 }];
    }),
  );
}
