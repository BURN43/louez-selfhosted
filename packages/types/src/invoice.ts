export type InvoiceCompanyNumberScheme = "fr_siren" | "be_bce";

export interface InvoiceAddressSnapshot {
  address: string;
  addressComplement: string | null;
  postalCode: string;
  city: string;
  country: string;
}

export interface InvoiceSellerSnapshot {
  legalName: string;
  legalForm: string;
  companyNumber: string;
  companyNumberScheme: InvoiceCompanyNumberScheme | null;
  siret: string | null;
  vatNumber: string | null;
  rcsCity: string | null;
  shareCapital: string | null;
  /** Germany: the number the tax office gave, when the store states it. */
  taxNumber?: string | null;
  /** Germany: the owner of a business that is no company. */
  ownerName?: string | null;
  address: InvoiceAddressSnapshot;
  email: string | null;
  phone: string | null;
}

export interface InvoiceBuyerSnapshot {
  customerType: "individual" | "business";
  firstName: string;
  lastName: string;
  companyName: string | null;
  companyNumber: string | null;
  companyNumberScheme: InvoiceCompanyNumberScheme | null;
  vatNumber: string | null;
  address: InvoiceAddressSnapshot | null;
  email: string;
  phone: string | null;
}

export interface InvoiceLineSnapshot {
  id: string;
  description: string;
  quantity: string;
  unitPriceExclTax: string;
  totalExclTax: string;
  taxRate: string;
  taxAmount: string;
  totalInclTax: string;
}

export interface InvoiceVatBreakdownSnapshot {
  taxRate: string;
  taxableAmount: string;
  taxAmount: string;
  exemptionReason: string | null;
}

export type En16931InvoiceSnapshot = Record<string, unknown>;

/** A payment already received when a German invoice was issued. */
export interface GermanInvoicePayment {
  /** The store's day, `yyyy-MM-dd`. */
  date: string;
  method: string;
  amount: string;
}

/** What a German invoice states beside its parties, lines and totals. */
export interface GermanInvoiceDetails {
  reservationNumber: string;
  /** The rental period as the store's days, both included. */
  servicePeriod: { start: string; end: string };
  payments: GermanInvoicePayment[];
  amountPaid: string;
  amountDue: string;
  /** On a cancellation: the invoice it cancels, and the corrections undone with it. */
  cancels?: { number: string; issueDate: string; corrections?: string[] };
  /** On a correction: the invoice it lowers, why, and what is left of that invoice. */
  corrects?: { number: string; issueDate: string; reason: string; newTotal: string };
  /** On a later charge (after the return): the booking's invoice it adds to. */
  supplements?: {
    number: string;
    issueDate: string;
    /** Lines added to the booking after its invoice and billed here, and what they come to. */
    itemIds: string[];
    itemsTotal: string;
    /** The amounts of the return report it charges (`readDepositKeeping`). */
    deductionIds?: string[];
    /** The payment that took this charge out of the deposit; cancelled with the invoice. */
    depositPaymentId?: string;
  };
  /** Compensation for damage, and what corrects or cancels it: no supply, outside the scope of VAT. */
  compensation?: true;
}

/** The `en16931_snapshot` of a German invoice: its details, and the XML inside its PDF. */
export interface GermanInvoiceSnapshot extends Record<string, unknown> {
  format: "factur-x-en16931";
  xml: string;
  german: GermanInvoiceDetails;
}
