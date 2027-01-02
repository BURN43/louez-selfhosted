import type { AssetType, MileageAllowance, ProductSpecs } from "@louez/types";

/**
 * One technical detail a product can show its customers. `number` is shown
 * with its unit, `money` in the store's currency, `boolean` only when it applies.
 */
export type SpecField = {
  key: string;
  kind: "number" | "money" | "text" | "boolean";
  unit?: "kg" | "cm" | "km";
};

const grossWeight: SpecField = { key: "grossWeight", kind: "number", unit: "kg" };
const payload: SpecField = { key: "payload", kind: "number", unit: "kg" };
const weight: SpecField = { key: "weight", kind: "number", unit: "kg" };
const dimensions: SpecField = { key: "dimensions", kind: "text" };
const loadArea: SpecField = { key: "loadArea", kind: "text" };
const licence: SpecField = { key: "licence", kind: "text" };
const power: SpecField = { key: "power", kind: "text" };

/** The details each type of product can have, in the order they are shown. */
export const SPEC_FIELDS: Record<AssetType, readonly SpecField[]> = {
  trailer: [
    grossWeight,
    { key: "emptyWeight", kind: "number", unit: "kg" },
    payload,
    loadArea,
    { key: "plug", kind: "text" },
    { key: "braked", kind: "boolean" },
    { key: "speed100", kind: "boolean" },
    licence,
  ],
  vehicle: [
    { key: "seats", kind: "number" },
    { key: "transmission", kind: "text" },
    { key: "fuel", kind: "text" },
    { key: "freeKmPerDay", kind: "number", unit: "km" },
    { key: "extraKmPrice", kind: "money" },
    grossWeight,
    payload,
    loadArea,
    { key: "minimumAge", kind: "number" },
    licence,
  ],
  machine: [
    weight,
    power,
    { key: "workingDepth", kind: "number", unit: "cm" },
    dimensions,
    { key: "transport", kind: "text" },
  ],
  tool: [weight, power, dimensions, { key: "included", kind: "text" }],
  other: [weight, dimensions],
};

export const SPEC_TEXT_MAX_LENGTH = 200;
const SPEC_NUMBER = /^\d{1,6}([.,]\d{1,2})?$/;

const specFieldsOf = (type: AssetType | null | undefined) => (type ? SPEC_FIELDS[type] : []);

/** The keys of the details that are not what their field takes. */
export function invalidSpecKeys(
  type: AssetType | null | undefined,
  specs: ProductSpecs | null | undefined,
): string[] {
  return specFieldsOf(type).flatMap(({ key, kind }) => {
    const value = specs?.[key]?.trim();
    if (!value) return [];
    const valid =
      kind === "number" || kind === "money"
        ? SPEC_NUMBER.test(value)
        : kind === "boolean"
          ? value === "true"
          : value.length <= SPEC_TEXT_MAX_LENGTH;
    return valid ? [] : [key];
  });
}

/**
 * The kilometres a vehicle's rent includes, from its details; null when it
 * states none. A price alone includes nothing in particular: it is no rule.
 */
export function mileageAllowanceOf(
  product:
    | { assetType?: AssetType | null; specs?: ProductSpecs | null; extra?: unknown }
    | null
    | undefined,
): MileageAllowance | null {
  if (product?.assetType !== "vehicle" || product.extra) return null;
  const figure = (key: string) => {
    const value = product.specs?.[key]?.trim();
    return value && SPEC_NUMBER.test(value) ? Number(value.replace(",", ".")) : null;
  };
  const kmPerDay = figure("freeKmPerDay");
  if (kmPerDay === null) return null;
  return { kmPerDay, extraKmPrice: figure("extraKmPrice")?.toFixed(2) ?? null };
}

/** The details to store: the type's own, filled in; null when there are none. */
export function cleanSpecs(
  type: AssetType | null | undefined,
  specs: ProductSpecs | null | undefined,
): ProductSpecs | null {
  const entries = filledSpecs(type, specs).map(({ field, value }) => [field.key, value]);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

/** The product's filled details with their fields, in order: what its page lists. */
export function filledSpecs(
  type: AssetType | null | undefined,
  specs: ProductSpecs | null | undefined,
): Array<{ field: SpecField; value: string }> {
  return specFieldsOf(type).flatMap((field) => {
    const value = specs?.[field.key]?.trim();
    return value ? [{ field, value }] : [];
  });
}

/** What a unit's own record can hold; which of it applies follows from the product's type. */
export const UNIT_RECORD_FIELDS = [
  "licensePlate",
  "vin",
  "serialNumber",
  "huUntil",
  "inspectionUntil",
  "meterReading",
] as const;
export type UnitRecordField = (typeof UNIT_RECORD_FIELDS)[number];

const PLAIN_RECORD: readonly UnitRecordField[] = ["serialNumber", "inspectionUntil"];
const UNIT_FIELDS: Record<AssetType, readonly UnitRecordField[]> = {
  trailer: ["licensePlate", "vin", "huUntil", "inspectionUntil"],
  vehicle: ["licensePlate", "vin", "huUntil", "inspectionUntil", "meterReading"],
  machine: ["serialNumber", "inspectionUntil", "meterReading"],
  tool: PLAIN_RECORD,
  other: PLAIN_RECORD,
};

/** The record fields of a product's units. A product without a type keeps the plain ones. */
export const unitFieldsOf = (type: AssetType | null | undefined): readonly UnitRecordField[] =>
  type ? UNIT_FIELDS[type] : PLAIN_RECORD;

/** What a meter reading counts: a vehicle's kilometres, a machine's operating hours. */
export const meterUnitOf = (type: AssetType | null | undefined): "km" | "h" =>
  type === "vehicle" ? "km" : "h";

/** The point of a handover that asks for the meter when no checklist does; 21 characters, as an id. */
export const METER_POINT_ID = "inspection-meter-read";

/** The point that asks for a vehicle's fuel level when no checklist does; 21 characters as well. */
export const FUEL_POINT_ID = "inspection-fuel-level";

const FUEL_NAMES =
  /tank|fuel|kraftstoff|benzin|diesel|sprit|carburant|essence|combustible|combust[ií]vel|carburante|brandstof|paliw|топлив|燃料|燃油|油量|ガソリン|연료|주유|bahan bakar|bbm/i;

/** Whether a checklist's point asks for the fuel, by its name. */
export const isFuelPointName = (name: string): boolean => FUEL_NAMES.test(name);

const METER_UNIT_NAMES: Record<"km" | "h", readonly string[]> = {
  km: ["km", "kilometer", "км", "公里"],
  h: [
    "h",
    "std",
    "stunden",
    "hrs",
    "hours",
    "ore",
    "uur",
    "godz",
    "jam",
    "ч",
    "時間",
    "시간",
    "小时",
  ],
};

/** What a checklist's own unit counts, when that is a meter: "Std." is hours. */
export const meterUnitNamed = (unit: string | null | undefined): "km" | "h" | null => {
  const name = unit?.trim().toLowerCase().replace(/\.$/, "") ?? "";
  if (METER_UNIT_NAMES.km.includes(name)) return "km";
  return METER_UNIT_NAMES.h.includes(name) ? "h" : null;
};

/** What a handover reads off a product: a machine's hours, or the kilometres of what is driven. */
export const handoverMeterUnit = (type: AssetType | null | undefined): "km" | "h" =>
  type === "machine" ? "h" : "km";

const ASSET_NUMBER_PREFIXES: Record<AssetType, string> = {
  trailer: "ANH",
  vehicle: "FZG",
  machine: "BAU",
  tool: "KLG",
  other: "GER",
};

/** The letters an asset number starts with. */
export const assetNumberPrefix = (type: AssetType | null | undefined): string =>
  ASSET_NUMBER_PREFIXES[type ?? "other"];

/** `ANH-0007`: the store's running number behind the letters of the product's type. */
export const formatAssetNumber = (type: AssetType | null | undefined, sequence: number): string =>
  `${assetNumberPrefix(type)}-${String(sequence).padStart(4, "0")}`;

/** The roadworthiness test (HU) or the periodic safety inspection (UVV). */
export type UnitCheckKind = "hu" | "inspection";
export type UnitCheckStage = "due_30" | "due_7" | "expired";

export const UNIT_CHECK_NOTICE_DAYS = 30;
const UNIT_CHECK_URGENT_DAYS = 7;
const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` moved by whole days. */
export const shiftIsoDate = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Both dates `YYYY-MM-DD` on the store's calendar; `until` is the last valid day. */
export function unitCheckStage(until: string | null, today: string): UnitCheckStage | null {
  if (!until) return null;
  if (until < today) return "expired";
  if (until <= shiftIsoDate(today, UNIT_CHECK_URGENT_DAYS)) return "due_7";
  return until <= shiftIsoDate(today, UNIT_CHECK_NOTICE_DAYS) ? "due_30" : null;
}

/** The day a check entered its stage. */
export const unitCheckStageStart = (until: string, stage: UnitCheckStage): string =>
  shiftIsoDate(
    until,
    stage === "expired"
      ? 1
      : -(stage === "due_7" ? UNIT_CHECK_URGENT_DAYS : UNIT_CHECK_NOTICE_DAYS),
  );

/** The unit's checks that apply to its product's type and have a date. */
export function unitChecksOf(unit: {
  assetType: AssetType | null;
  huUntil: string | null;
  inspectionUntil: string | null;
}): Array<{ kind: UnitCheckKind; until: string }> {
  const fields = unitFieldsOf(unit.assetType);
  return [
    ...(unit.huUntil && fields.includes("huUntil")
      ? [{ kind: "hu" as const, until: unit.huUntil }]
      : []),
    ...(unit.inspectionUntil ? [{ kind: "inspection" as const, until: unit.inspectionUntil }] : []),
  ];
}
