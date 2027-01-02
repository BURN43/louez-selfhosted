/** A unit the pickup refused, as the store reads it. */
export interface ExpiredHuUnit {
  label: string;
  productName: string;
  /** The last valid day, `YYYY-MM-DD`. */
  until: string;
}

const isExpiredHuUnit = (value: unknown): value is ExpiredHuUnit =>
  typeof value === "object" &&
  value !== null &&
  "label" in value &&
  typeof value.label === "string" &&
  "productName" in value &&
  typeof value.productName === "string" &&
  "until" in value &&
  typeof value.until === "string";

/**
 * The pickup's refusal when a unit's roadworthiness test has run out
 * (`UNIT_HU_EXPIRED`): which units. Null for any other error. No server import.
 */
export const readUnitHuExpiredRefusal = (error: unknown): ExpiredHuUnit[] | null => {
  if (!(error instanceof Error)) return null;
  const data: unknown = "data" in error ? error.data : undefined;
  if (!data || typeof data !== "object" || !("code" in data) || !("details" in data)) return null;
  if (data.code !== "UNIT_HU_EXPIRED") return null;
  const { details } = data;
  if (!details || typeof details !== "object" || !("units" in details)) return null;
  return Array.isArray(details.units) ? details.units.filter(isExpiredHuUnit) : null;
};
