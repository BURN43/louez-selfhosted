import { type BookedMileage, calculateExtraKm } from "../../edit/utils/extra-km";

const DAY_MS = 86_400_000;

/** The days begun since the return was due; the contract charges each of them. */
export const startedDaysLate = (dueAt: Date, now: Date): number =>
  Math.max(0, Math.ceil((now.getTime() - dueAt.getTime()) / DAY_MS));

/**
 * The kilometres past the booked package. Null unless exactly one item was read both times: the
 * package is one vehicle's, and two pairs of readings do not say whose.
 */
export const extraKmOf = (
  mileage: BookedMileage | null,
  readings: readonly { start: number | null; end: number | null }[],
) => {
  const pairs = readings.flatMap(({ start, end }) =>
    start === null || end === null ? [] : [{ start, end }],
  );
  const [only] = pairs;
  if (!mileage || pairs.length !== 1 || !only) return null;
  const result = calculateExtraKm(mileage, String(only.start), String(only.end));
  return result && result.extraKm > 0 ? { ...result, ...only } : null;
};

/**
 * What each new damage may cost, for the team to price. Only what this return
 * found: a defect that was there when the item left is never charged.
 */
export const damageRowsOf = (
  items: readonly {
    id: string;
    name: string;
    damages: readonly { id: string; description: string }[];
  }[],
) =>
  items.flatMap(({ id, name, damages }) =>
    damages.map((damage) => ({
      key: `${id}:${damage.id}`,
      label: `${name}: ${damage.description}`,
    })),
  );
