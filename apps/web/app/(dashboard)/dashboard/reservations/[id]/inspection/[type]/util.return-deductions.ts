const DAY_MS = 86_400_000;

/** The days begun since the return was due; the contract charges each of them. */
export const startedDaysLate = (dueAt: Date, now: Date): number =>
  Math.max(0, Math.ceil((now.getTime() - dueAt.getTime()) / DAY_MS));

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
