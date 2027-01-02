/** Whether the rented item may be taken abroad. */
export type RentalContractAbroad = "forbidden" | "on_request" | "allowed";

/** The figures the rental terms print; null while the store has not decided one. */
export interface RentalContractValues {
  /** Two decimals, in the store's currency. */
  cleaningFee: string | null;
  minimumAge: number | null;
  /** Daily prices charged for each started day of a late return. */
  lateReturnDays: number;
  freeCancellationHours: number | null;
  /** Daily prices charged for a later cancellation. */
  lateCancellationDays: number;
  abroad: RentalContractAbroad;
  /** What the customer may spend on an urgent repair when the store cannot be reached. */
  ownExpenses: string | null;
  /** What the store's insurance covers, in its words; its section is on when there is one. */
  insuranceScope: string | null;
  /** The excess of that insurance, per damage. */
  excess: string | null;
}

/**
 * One section of the rental terms. Its text is plain: a blank line starts a
 * paragraph, "- " an item of a list, and a name in square brackets stands for
 * a value (`RENTAL_CONTRACT_PLACEHOLDERS`).
 */
export interface RentalContractSection {
  key: string;
  title: string;
  text: string;
  enabled: boolean;
}

/** A section printed only when the booking rents something of its categories. */
export interface RentalContractAddition extends RentalContractSection {
  categoryIds: string[];
}

/** The rental terms as one save stored them (`contract_templates.content`). */
export interface RentalContractTemplate {
  values: RentalContractValues;
  sections: RentalContractSection[];
  additions: RentalContractAddition[];
}

/** A stored version: the oldest hold one category for each addition, or none. */
export interface StoredRentalContractTemplate extends Omit<RentalContractTemplate, "additions"> {
  additions: Array<RentalContractSection & { categoryId?: string | null; categoryIds?: string[] }>;
}
