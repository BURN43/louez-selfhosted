import type { InspectionPoint } from "@louez/api/services/inspection-checklists";
import type { AssetType } from "@louez/types";
import { handoverMeterUnit, METER_POINT_ID, meterUnitNamed, unitFieldsOf } from "@louez/utils";

interface MeteredItem {
  productUnitId: string | null;
  product: { assetType: AssetType | null };
}

/** What a kilometre package is counted on: what is driven or pulled, else whatever is no machine. */
const mileageTypesOf = (items: readonly MeteredItem[]) => {
  const types = new Set(items.map(({ product }) => product.assetType));
  return types.has("vehicle") || types.has("trailer")
    ? (["vehicle", "trailer"] as (AssetType | null)[])
    : [...types].filter((type) => type !== "machine");
};

/**
 * Asks each item for its meter, where there is one to read: a unit that keeps a reading, and what
 * a booked kilometre package is counted on. A store whose checklist asks for it already keeps its
 * own point.
 */
export const withMeterPoint = (
  points: readonly InspectionPoint[],
  item: MeteredItem,
  {
    items,
    hasMileage,
    labels,
  }: {
    items: readonly MeteredItem[];
    hasMileage: boolean;
    labels: Record<"km" | "h", string>;
  },
): InspectionPoint[] => {
  const { assetType } = item.product;
  const unit = handoverMeterUnit(assetType);
  const isRead =
    (item.productUnitId !== null && unitFieldsOf(assetType).includes("meterReading")) ||
    (hasMileage && mileageTypesOf(items).includes(assetType));
  const isAsked = points.some(
    ({ fieldType, numberUnit }) => fieldType === "number" && meterUnitNamed(numberUnit) === unit,
  );
  if (!isRead || isAsked) return [...points];
  return [
    {
      id: METER_POINT_ID,
      name: labels[unit],
      fieldType: "number",
      numberUnit: unit,
      appliesTo: "both",
      isRequired: false,
    },
    ...points,
  ];
};
