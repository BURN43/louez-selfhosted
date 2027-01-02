import type { ExtraMileage } from "@louez/types";

/** The numbers that tell a unit apart, as its own record holds them. */
export interface PrintedUnit {
  assetNumber?: string | null;
  licensePlate?: string | null;
  vin?: string | null;
  serialNumber?: string | null;
}

export type PrintedUnitLabels = Record<keyof PrintedUnit, string>;

const UNIT_FACTS = ["assetNumber", "licensePlate", "vin", "serialNumber"] as const;

/** "Article number: ANH-0007 · Licence plate: B-AB 123", of what the unit has; empty without any. */
export const unitFactsLine = (unit: PrintedUnit, labels: PrintedUnitLabels): string =>
  UNIT_FACTS.flatMap((fact) => {
    const value = unit[fact]?.trim();
    return value ? [`${labels[fact]}: ${value}`] : [];
  }).join(" · ");

export interface MileageTexts {
  mileageUnlimited: string;
  mileageIncluded: string;
  mileageExtra: string;
}

/** What a mileage package was booked with: the kilometres included and the price past them. */
export const mileageLine = (
  { includedKm, extraKmPrice }: ExtraMileage,
  t: MileageTexts,
  format: { number: (value: number) => string; money: (amount: string) => string },
): string =>
  includedKm === null
    ? t.mileageUnlimited
    : [
        t.mileageIncluded.replace("{km}", format.number(includedKm)),
        extraKmPrice && t.mileageExtra.replace("{price}", format.money(extraKmPrice)),
      ]
        .filter(Boolean)
        .join(", ");
