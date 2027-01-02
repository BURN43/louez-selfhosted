import type { ProductSnapshot } from "@louez/types";

/** A booked package with an end: kilometres included, and the price past them. */
export interface BookedMileage {
  includedKm: number;
  extraKmPrice: number;
}

/**
 * The booking's package, as it was booked (the line's snapshot). Booked once
 * per item, its kilometres belong to each vehicle: no single pair of readings
 * settles them, so nothing is proposed.
 */
export const findBookedMileage = (
  items: readonly { quantity: number; productSnapshot: ProductSnapshot }[],
): BookedMileage | null => {
  const packages = items.filter((item) => item.productSnapshot.mileage);
  const [only] = packages;
  const mileage = only?.productSnapshot.mileage;
  if (packages.length !== 1 || only.quantity !== 1 || !mileage) return null;
  return mileage.includedKm !== null && mileage.extraKmPrice !== null
    ? { includedKm: mileage.includedKm, extraKmPrice: Number(mileage.extraKmPrice) }
    : null;
};

/** Null until both readings make sense. */
export const calculateExtraKm = (
  { includedKm, extraKmPrice }: BookedMileage,
  start: string,
  end: string,
): { drivenKm: number; extraKm: number; amount: number } | null => {
  if (!start || !end || Number(end) < Number(start)) return null;
  const drivenKm = Number(end) - Number(start);
  const extraKm = Math.max(0, drivenKm - includedKm);
  return { drivenKm, extraKm, amount: Math.round(extraKm * extraKmPrice * 100) / 100 };
};
