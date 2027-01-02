import type { ProductUnitInput } from "@louez/validations";

/** What the form needs of a unit as the store has it now. */
export interface LiveUnit {
  id: string;
  identifier: string;
  attributes: unknown;
  lifecycleStatus: "active" | "retired";
}

const attributesOf = (unit: { attributes?: unknown }) =>
  (unit.attributes ?? {}) as Record<string, string>;

/**
 * The form's units once `target` are wanted. New ones are added without a
 * name (the server gives them their number), with the variant values of the
 * last one; only units not saved yet are taken off. `target` under the saved
 * ones leaves those: which one goes is asked.
 */
export const resizeUnits = (units: ProductUnitInput[], target: number): ProductUnitInput[] => {
  const missing = target - units.length;
  if (missing > 0) {
    const attributes = attributesOf(units.at(-1) ?? {});
    return [
      ...units,
      ...Array.from({ length: missing }, () => ({
        identifier: "",
        attributes: { ...attributes },
      })),
    ];
  }
  let surplus = -missing;
  return units
    .toReversed()
    .filter((unit) => Boolean(unit.id) || surplus-- <= 0)
    .toReversed();
};

/**
 * The form's units with those of the store as they are now: a unit retired or
 * brought back since the form loaded, or given another name, must not be
 * undone by the next save. Returns the same list when nothing differs.
 */
export const withLiveUnits = (units: ProductUnitInput[], live: LiveUnit[]): ProductUnitInput[] => {
  const inForm = new Map(units.flatMap((unit) => (unit.id ? [[unit.id, unit] as const] : [])));
  const active = live.filter((unit) => unit.lifecycleStatus === "active");
  const same =
    inForm.size === active.length &&
    active.every((unit) => inForm.get(unit.id)?.identifier === unit.identifier);
  if (same) return units;
  return [
    ...active.map((unit) => ({
      attributes: attributesOf(unit),
      ...inForm.get(unit.id),
      id: unit.id,
      identifier: unit.identifier,
    })),
    ...units.filter((unit) => !unit.id),
  ];
};
