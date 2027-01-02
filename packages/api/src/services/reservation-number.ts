import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";

import { toStoreDate } from "@louez/utils";

import {
  insertReservation,
  isDuplicateKeyError,
  reservations,
  type ReservationInsertValues,
  type Transaction,
} from "@louez/db";

const MAX_ATTEMPTS = 5;

/** The unique index on a store's numbers (`reservations`, packages/db schema). */
const NUMBER_KEY = "reservations_store_number_unique";

/**
 * Random reservation number `R{yy}{mm}-NNNN`, of the month on the store's clock,
 * that the store has not given as far as `tx` sees, with a nanoid fallback.
 * Another booking may be taking it at this moment: `insertNumberedReservation`
 * then draws again.
 */
async function drawReservationNumber(
  tx: Transaction,
  storeId: string,
  timezone: string | null | undefined,
): Promise<string> {
  const [year, month] = toStoreDate(new Date(), timezone).split("-");
  const prefix = `R${year.slice(-2)}${month}-`;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    // Use crypto for better randomness
    const randomBytes = new Uint32Array(1);
    crypto.getRandomValues(randomBytes);
    const random = (randomBytes[0] % 10000).toString().padStart(4, "0");
    const number = `${prefix}${random}`;

    // Check if this number already exists for this store
    const existing = await tx.query.reservations.findFirst({
      where: and(eq(reservations.storeId, storeId), eq(reservations.number, number)),
    });

    if (!existing) {
      return number;
    }
  }

  // If all retries failed, use timestamp + nanoid for guaranteed uniqueness
  const fallbackRandom = nanoid(6).toUpperCase();
  return `${prefix}${fallbackRandom}`;
}

/**
 * Inserts a reservation under a random number of its store. Two bookings that
 * draw the same one at the same time never share it: the unique index refuses
 * the second insert, which undoes that statement alone, and another number is
 * drawn in the same transaction. Any other refusal is the caller's.
 */
export async function insertNumberedReservation(
  tx: Transaction,
  values: Omit<ReservationInsertValues, "number">,
  timezone: string | null | undefined,
) {
  for (let attempt = 1; ; attempt++) {
    const number = await drawReservationNumber(tx, values.storeId, timezone);
    try {
      return { ...(await insertReservation(tx, { ...values, number })), number };
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS || !isDuplicateKeyError(error, NUMBER_KEY)) throw error;
    }
  }
}
