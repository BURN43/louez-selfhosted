import type { InspectionPoint } from "@louez/api/services/inspection-checklists";
import type { AssetType } from "@louez/types";
import {
  FUEL_POINT_ID,
  handoverMeterUnit,
  isFuelPointName,
  METER_POINT_ID,
  meterUnitNamed,
  unitFieldsOf,
} from "@louez/utils";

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

/** Whether a vehicle's point is one a return is settled from: its kilometres or its fuel. */
export const isVehicleReading = ({ name, fieldType, numberUnit }: InspectionPoint) =>
  (fieldType === "number" && meterUnitNamed(numberUnit) === "km") || isFuelPointName(name);

/**
 * Asks each item for its meter, where there is one to read: a vehicle, a unit that keeps a reading,
 * and what a booked kilometre package is counted on. A vehicle is asked for its fuel too, and both
 * come first. A store whose checklist asks for them already keeps its own points.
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
    labels: Record<"km" | "h" | "fuel", string>;
  },
): InspectionPoint[] => {
  const { assetType } = item.product;
  const unit = handoverMeterUnit(assetType);
  const isVehicle = assetType === "vehicle";
  const isRead =
    isVehicle ||
    (item.productUnitId !== null && unitFieldsOf(assetType).includes("meterReading")) ||
    (hasMileage && mileageTypesOf(items).includes(assetType));
  const isAsked = points.some(
    ({ fieldType, numberUnit }) => fieldType === "number" && meterUnitNamed(numberUnit) === unit,
  );
  const builtIn = (id: string, name: string, numberUnit: string): InspectionPoint => ({
    id,
    name,
    fieldType: "number",
    numberUnit,
    appliesTo: "both",
    isRequired: false,
  });
  const asked = [
    ...(isRead && !isAsked ? [builtIn(METER_POINT_ID, labels[unit], unit)] : []),
    ...(isVehicle && !points.some(({ name }) => isFuelPointName(name))
      ? [builtIn(FUEL_POINT_ID, labels.fuel, "%")]
      : []),
    ...points,
  ];
  return isVehicle
    ? [...asked.filter(isVehicleReading), ...asked.filter((point) => !isVehicleReading(point))]
    : asked;
};
