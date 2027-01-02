/** What an extra is, when it needs more than a name and a price. */
export type ProductExtraKind = "standard" | "mileage" | "driver";

/** Once for the whole booking, or once per rented item it applies to. */
export type ProductExtraChargePer = "booking" | "item";

/** Distance terms of a mileage package, in the store's wording: kilometres. */
export interface ExtraMileage {
  /** Kilometres included for the whole rental; null means unlimited. */
  includedKm: number | null;
  /** Price of one kilometre past the included ones; null when the store states none. */
  extraKmPrice: string | null;
}

/** What a vehicle's rent includes: kilometres for each rental day, and the price of one past them. */
export interface MileageAllowance {
  kmPerDay: number;
  /** Null when the store states none. */
  extraKmPrice: string | null;
}

/**
 * What makes a product an extra (`products.extra`): it is offered next to the
 * products it applies to and never listed on its own.
 */
export interface ProductExtra {
  kind: ProductExtraKind;
  chargePer: ProductExtraChargePer;
  /** Extras sharing a group exclude each other: a booking holds one of them. */
  choiceGroup: string | null;
  /** Products and categories it is offered for; both empty means all of them. */
  productIds: string[];
  categoryIds: string[];
  mileage: ExtraMileage | null;
}
