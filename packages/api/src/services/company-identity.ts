import { db, storeLegalProfiles, stores, type Transaction } from "@louez/db";
import { eq } from "drizzle-orm";

import type { CompanyField } from "../contracts/company-fields";

/**
 * Who runs the store, for every page and document that names it: the legal
 * profile, with the store's own contact details. The company settings page
 * writes them, nothing else asks for them again.
 */

export interface CompanyIdentity {
  /** The legal name, or the store's while none is saved. */
  name: string;
  legalForm: string | null;
  ownerName: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  /** Where customers collect, when it is not the company's own address. */
  pickupAddress: string | null;
  /** § 19 UStG: no VAT is charged, and the contract says so. */
  smallBusiness: boolean;
  taxNumber: string | null;
  vatNumber: string | null;
  registerCourt: string | null;
  registerNumber: string | null;
  missing: CompanyField[];
}

const given = (value: string | null | undefined) => value?.trim() || null;

/** "Street 1, 12345 City", without what is missing. */
export const companyAddressLine = ({
  street,
  postalCode,
  city,
}: Pick<CompanyIdentity, "street" | "postalCode" | "city">): string | null =>
  [street, [postalCode, city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null;

/** The name with its legal form, unless the name already says it ("Muster GmbH"). */
export const companyNameLine = ({
  name,
  legalForm,
}: Pick<CompanyIdentity, "name" | "legalForm">) =>
  legalForm && !name.toLowerCase().includes(legalForm.toLowerCase())
    ? `${name}, ${legalForm}`
    : name;

export async function getCompanyIdentity(
  storeId: string,
  executor: typeof db | Transaction = db,
): Promise<CompanyIdentity | null> {
  const [row] = await executor
    .select({
      storeName: stores.name,
      phone: stores.phone,
      email: stores.email,
      storeAddress: stores.address,
      settings: stores.settings,
      profile: storeLegalProfiles,
    })
    .from(stores)
    .leftJoin(storeLegalProfiles, eq(storeLegalProfiles.storeId, stores.id))
    .where(eq(stores.id, storeId));
  if (!row) return null;
  const { profile, settings } = row;
  const billing = settings?.billingAddress;
  const hasOwnBilling = billing?.useSameAsStore === false;

  const details = {
    street: given(profile?.registeredAddress) ?? (hasOwnBilling ? given(billing.address) : null),
    postalCode:
      given(profile?.registeredPostalCode) ?? (hasOwnBilling ? given(billing.postalCode) : null),
    city: given(profile?.registeredCity) ?? (hasOwnBilling ? given(billing.city) : null),
  };
  const identity = {
    name: given(profile?.legalName) ?? row.storeName,
    legalForm: given(profile?.legalForm),
    ownerName: given(profile?.ownerName),
    ...details,
    phone: given(row.phone),
    email: given(row.email),
    pickupAddress:
      given(row.storeAddress) === companyAddressLine(details) ? null : given(row.storeAddress),
    // A profile from before the company page said it with its VAT regime.
    smallBusiness: profile?.smallBusiness ?? profile?.vatRegime === "vat_exemption",
    taxNumber: given(profile?.taxNumber),
    vatNumber: given(profile?.vatNumber) ?? given(settings?.tax?.taxNumber),
    registerCourt: given(profile?.rcsCity),
    registerNumber: given(profile?.companyNumber),
  };

  const isMissing: Record<CompanyField, boolean> = {
    legalName: !given(profile?.legalName),
    legalForm: !identity.legalForm,
    ownerName: !identity.ownerName,
    address: !identity.street || !identity.postalCode || !identity.city,
    phone: !identity.phone,
    email: !identity.email,
    // An invoice needs one of the two.
    taxNumber: !identity.taxNumber && !identity.vatNumber,
  };
  return {
    ...identity,
    missing: (Object.keys(isMissing) as CompanyField[]).filter((field) => isMissing[field]),
  };
}

/** Who rents out, in one line of the rental terms; null while the company is not named. */
export const companyContractLine = (identity: CompanyIdentity): string | null =>
  identity.missing.includes("legalName")
    ? null
    : [
        companyNameLine(identity),
        identity.ownerName && identity.ownerName !== identity.name ? identity.ownerName : null,
        companyAddressLine(identity),
      ]
        .filter(Boolean)
        .join(", ");
