import type { ProductSnapshot } from "@louez/types";

/** A booked package with an end: kilometres included, and the price past them. */
export interface BookedMileage {
  includedKm: number;
  extraKmPrice: number;
}

/**
 * The booking's kilometres, as they were booked (the lines' snapshots): a
 * vehicle's daily ones over the days booked and the package on top, or a
 * package alone. Booked once per item, or with two vehicles, the kilometres
 * belong to each: no single pair of readings settles them, so nothing is
 * proposed.
 */
export const findBookedMileage = (
  items: readonly { quantity: number; productSnapshot: ProductSnapshot }[],
  days: number,
): BookedMileage | null => {
  const vehicles = items.filter((item) => item.productSnapshot.mileageAllowance);
  const [vehicle] = vehicles;
  const allowance = vehicle?.productSnapshot.mileageAllowance;
  if (vehicle && allowance) {
    const booked = items.flatMap(({ quantity, productSnapshot: { mileage } }) =>
      mileage ? [{ ...mileage, quantity }] : [],
    );
    const prices = [allowance.extraKmPrice, ...booked.map(({ extraKmPrice }) => extraKmPrice)]
      .filter((price) => price !== null)
      .map(Number);
    const isUnlimited = booked.some(({ includedKm }) => includedKm === null);
    if (vehicles.length !== 1 || vehicle.quantity !== 1 || isUnlimited || prices.length === 0) {
      return null;
    }
    return {
      includedKm: booked.reduce(
        (sum, { includedKm, quantity }) => sum + (includedKm ?? 0) * quantity,
        allowance.kmPerDay * days,
      ),
      extraKmPrice: Math.min(...prices),
    };
  }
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
