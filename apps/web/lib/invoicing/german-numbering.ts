import { and, eq, like } from "drizzle-orm";
import { nanoid } from "nanoid";

import {
  invoiceErrors,
  type InvoiceNumbering,
  type UpdateInvoiceNumberingInput,
} from "@louez/api/contracts/invoices";
import { db, invoices, invoiceSequences, mergeStoreRow, stores } from "@louez/db";
import type { StoreSettings } from "@louez/types";

import { formatStoreDate } from "@/lib/utils/store-date";

import type { InvoiceSeries } from "./core";
import { claimInvoiceNumber, type InvoiceTransaction } from "./sequence";

/**
 * The numbers of the German invoices: a prefix the store chooses, the year, and a counter that
 * starts again each year (`RE-2027-0001`). The counter is `invoice_sequences`, as everywhere.
 */

const DEFAULT_PREFIXES = { invoice: "RE", cancellation: "ST" };

const prefixesOf = (settings: StoreSettings | null) =>
  settings?.invoiceNumberPrefixes ?? DEFAULT_PREFIXES;

const currentYear = (settings: StoreSettings | null) =>
  Number(formatStoreDate(new Date(), settings?.timezone, "yyyy", "en"));

export const claimGermanInvoiceNumber = (
  tx: InvoiceTransaction,
  store: { id: string; settings: StoreSettings | null },
  series: InvoiceSeries,
  year: number,
): Promise<string> => {
  const prefixes = prefixesOf(store.settings);
  const prefix = series === "invoice" ? prefixes.invoice : prefixes.cancellation;
  return claimInvoiceNumber(
    tx,
    store.id,
    series,
    year,
    (sequence) => `${prefix}-${year}-${String(sequence).padStart(4, "0")}`,
  );
};

const inYear = (storeId: string, year: number) =>
  and(eq(invoiceSequences.storeId, storeId), eq(invoiceSequences.year, year));

const sequenceColumns = {
  series: invoiceSequences.series,
  nextNumber: invoiceSequences.nextNumber,
};

const nextOf = (
  rows: { series: InvoiceSeries; nextNumber: number }[],
  series: InvoiceSeries,
): number => rows.find((row) => row.series === series)?.nextNumber ?? 1;

export const getGermanNumbering = async (storeId: string): Promise<InvoiceNumbering> => {
  const [store] = await db
    .select({ settings: stores.settings })
    .from(stores)
    .where(eq(stores.id, storeId))
    .limit(1);
  const settings = store?.settings ?? null;
  const year = currentYear(settings);
  const rows = await db.select(sequenceColumns).from(invoiceSequences).where(inYear(storeId, year));
  const prefixes = prefixesOf(settings);
  return {
    year,
    invoicePrefix: prefixes.invoice,
    cancellationPrefix: prefixes.cancellation,
    nextInvoiceNumber: nextOf(rows, "invoice"),
    nextCancellationNumber: nextOf(rows, "credit_note"),
  };
};

/** Saves the prefixes and raises the counters; a number once given is never given again. */
export const updateGermanNumbering = async ({
  storeId,
  invoicePrefix,
  cancellationPrefix,
  nextInvoiceNumber,
  nextCancellationNumber,
}: UpdateInvoiceNumberingInput & { storeId: string }): Promise<InvoiceNumbering> => {
  if (invoicePrefix === cancellationPrefix) throw invoiceErrors.prefixTaken();
  await mergeStoreRow(db, storeId, async (current, tx) => {
    const settings = current.settings;
    if (!settings) throw invoiceErrors.invoicingDisabled();
    const year = currentYear(settings);
    const rows = await tx
      .select(sequenceColumns)
      .from(invoiceSequences)
      .where(inYear(storeId, year))
      .for("update");

    const wanted = [
      { series: "invoice", prefix: invoicePrefix, next: nextInvoiceNumber },
      { series: "credit_note", prefix: cancellationPrefix, next: nextCancellationNumber },
    ] as const;
    for (const { series, prefix, next } of wanted) {
      const lowest = nextOf(rows, series);
      if (next < lowest) throw invoiceErrors.numberTaken(lowest);
      const [otherSeries] = await tx
        .select({ id: invoices.id })
        .from(invoices)
        .where(
          and(
            eq(invoices.storeId, storeId),
            eq(invoices.type, series === "invoice" ? "credit_note" : "invoice"),
            like(invoices.number, `${prefix}-%`),
          ),
        )
        .limit(1);
      if (otherSeries) throw invoiceErrors.prefixTaken();
      if (next > lowest) {
        await tx
          .insert(invoiceSequences)
          .values({ id: nanoid(), storeId, series, year, nextNumber: next })
          .onDuplicateKeyUpdate({ set: { nextNumber: next, updatedAt: new Date() } });
      }
    }
    return {
      set: {
        settings: {
          ...settings,
          invoiceNumberPrefixes: { invoice: invoicePrefix, cancellation: cancellationPrefix },
        },
      },
    };
  });
  return getGermanNumbering(storeId);
};
