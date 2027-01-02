/** What a German invoice states of its seller beyond the legal profile every country has. */
export interface GermanSellerTaxFacts {
  /** § 19 UStG: the store charges no VAT. Off until it says so. */
  smallBusiness: boolean;
  taxNumber: string | null;
  ownerName: string | null;
}

/**
 * The one place German invoices read the small business switch, the tax number and the owner.
 * The company page's own columns (`small_business`, `tax_number`, `owner_name`) are read as soon
 * as the whole profile row carries them; until then the VAT regime is the switch.
 */
export const germanSellerTaxFacts = (profile: {
  vatRegime: string | null;
  smallBusiness?: boolean | null;
  taxNumber?: string | null;
  ownerName?: string | null;
}): GermanSellerTaxFacts => ({
  smallBusiness: profile.smallBusiness ?? profile.vatRegime === "vat_exemption",
  taxNumber: profile.taxNumber?.trim() || null,
  ownerName: profile.ownerName?.trim() || null,
});
