/** What the company page can still miss. */
export type CompanyField =
  | "legalName"
  | "legalForm"
  | "ownerName"
  | "address"
  | "phone"
  | "email"
  | "taxNumber";

/** What each document needs of the company. */
export const COMPANY_FIELDS_BY_DOCUMENT = {
  contract: ["legalName", "legalForm", "ownerName", "address", "phone", "email"],
  inspection: ["legalName", "legalForm", "ownerName", "address", "phone", "email"],
  legalNotice: ["legalName", "legalForm", "ownerName", "address", "phone", "email"],
} as const satisfies Record<string, readonly CompanyField[]>;
export type CompanyDocument = keyof typeof COMPANY_FIELDS_BY_DOCUMENT;

/** A business run by its owner; any other legal form is represented by its directors. */
export const isRunByOwner = (legalForm: string | null) =>
  !legalForm || ["Einzelunternehmen", "e. K.", "GbR"].includes(legalForm);
