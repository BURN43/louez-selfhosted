import type { AssetType, ExtraMileage, MileageAllowance, ProductSpecs } from "@louez/types";

import { mileageAllowanceOf } from "./assets";
import { billedPeriodCount } from "./pricing/billed-window";

/** A booked line, as far as its kilometres go. */
export interface MileageLine {
  id: string;
  quantity: number;
  /** A mileage package, as it was booked. */
  mileage: ExtraMileage | null;
  /** What the rent of a vehicle included when it was booked. */
  mileageAllowance: MileageAllowance | null;
}

/** One item's meter at the handover and at the return. */
export interface MileageReading {
  /** The item in the report. */
  key: string;
  /** Its line of the booking. */
  lineId: string;
  /** More than one: a single reading says nothing of each. */
  quantity: number;
  start: number | null;
  end: number | null;
}

export interface ExtraKilometres {
  key: string;
  start: number;
  end: number;
  /** What was driven without charge: the daily kilometres, and the package's share. */
  includedKm: number;
  extraKm: number;
  price: number;
  amount: number;
}

const rounded = (value: number) => Math.round(value * 100) / 100;

/** What a line's snapshot keeps of its product's kilometres: a package's terms, or the rent's own. */
export const bookedMileageOf = (product: {
  assetType?: AssetType | null;
  specs?: ProductSpecs | null;
  extra?: { mileage: ExtraMileage | null } | null;
}): { mileage?: ExtraMileage; mileageAllowance?: MileageAllowance } => {
  const mileageAllowance = mileageAllowanceOf(product);
  return {
    ...(product.extra?.mileage ? { mileage: product.extra.mileage } : {}),
    ...(mileageAllowance ? { mileageAllowance } : {}),
  };
};

/** A booked line, from the snapshot it keeps. */
export const mileageLineOf = (line: {
  id: string;
  quantity: number;
  productSnapshot: {
    mileage?: ExtraMileage | null;
    mileageAllowance?: MileageAllowance | null;
  };
}): MileageLine => ({
  id: line.id,
  quantity: line.quantity,
  mileage: line.productSnapshot.mileage ?? null,
  mileageAllowance: line.productSnapshot.mileageAllowance ?? null,
});

/** The days a booking's daily kilometres count: those it bills, a confirmed extension included. */
export const mileageDays = (booking: {
  startDate: Date;
  endDate: Date;
  pickupDayUnbilled: boolean | null;
  timezone: string | null | undefined;
}): number =>
  billedPeriodCount({
    start: booking.startDate,
    end: booking.endDate,
    timezone: booking.timezone,
    pickupDayUnbilled: booking.pickupDayUnbilled,
    pricingKind: "duration",
    pricingMode: "day",
  });

/**
 * The kilometres a return charges, by item. Each vehicle counts for itself:
 * what it drove past its daily kilometres times the days booked; one's unused
 * kilometres never cover another's. A booked package comes on top: its
 * kilometres cover the excess of all vehicles together, the dearest first,
 * and an unlimited one covers everything. With a price on both, the lower one
 * counts. Without daily kilometres, a package alone is settled from the one
 * item read twice: two pairs of readings do not say whose it is.
 *
 * An item without both readings, or whose meter went back, is left out.
 */
export function extraKilometres({
  lines,
  days,
  readings,
}: {
  lines: readonly MileageLine[];
  days: number;
  readings: readonly MileageReading[];
}): ExtraKilometres[] {
  const packages = lines.flatMap(({ mileage, quantity }) =>
    mileage ? [{ ...mileage, quantity }] : [],
  );
  if (packages.some(({ includedKm }) => includedKm === null)) return [];
  const packagePrices = packages.flatMap(({ extraKmPrice }) =>
    extraKmPrice === null ? [] : [Number(extraKmPrice)],
  );
  let pool = packages.reduce(
    (sum, { includedKm, quantity }) => sum + (includedKm ?? 0) * quantity,
    0,
  );

  const driven = readings.flatMap(({ key, lineId, quantity, start, end }) =>
    quantity === 1 && start !== null && end !== null && end >= start
      ? [{ key, start, end, allowance: lines.find(({ id }) => id === lineId)?.mileageAllowance }]
      : [],
  );
  const hasAllowance = lines.some(({ mileageAllowance }) => mileageAllowance !== null);
  const isOnePackage = packages.length === 1 && packages[0]?.quantity === 1;
  if (!hasAllowance && !(isOnePackage && driven.length === 1)) return [];

  return driven
    .flatMap(({ allowance, ...reading }) => {
      if (hasAllowance && !allowance) return [];
      const prices = [
        ...packagePrices,
        ...(allowance?.extraKmPrice ? [Number(allowance.extraKmPrice)] : []),
      ];
      if (prices.length === 0) return [];
      const excess = rounded(
        Math.max(0, reading.end - reading.start - (allowance?.kmPerDay ?? 0) * days),
      );
      return [{ ...reading, excess, price: Math.min(...prices) }];
    })
    .sort((a, b) => b.price - a.price)
    .flatMap(({ excess, price, ...reading }) => {
      const covered = Math.min(pool, excess);
      pool -= covered;
      const extraKm = rounded(excess - covered);
      const amount = Math.round(extraKm * Math.round(price * 100)) / 100;
      return amount > 0
        ? [
            {
              ...reading,
              includedKm: rounded(reading.end - reading.start - extraKm),
              extraKm,
              price,
              amount,
            },
          ]
        : [];
    });
}
