import { InvoiceService, type Invoice } from "@e-invoice-eu/core";

import { fromCents, toCents } from "./core";
import type { GermanInvoice } from "./german-invoice";

/**
 * The electronic side of a German invoice: the same content as the PDF, as EN 16931 data in
 * ZUGFeRD / Factur-X's "EN 16931" profile, put inside the PDF by `@e-invoice-eu/core`.
 */

export interface NumberedGermanInvoice extends GermanInvoice {
  number: string;
  issueDate: string;
  currency: string;
}

const FORMAT = "Factur-X-EN16931";
/** UNTDID 1001: an invoice; one that corrects another, in part or (a cancellation) in full. */
const INVOICE_TYPE = "380";
const CORRECTED_INVOICE_TYPE = "384";
const VAT = { "cbc:ID": "VAT" };

const TITLES = {
  invoice: "Rechnung",
  correction: "Rechnungskorrektur",
  cancellation: "Stornorechnung",
};

/** What the document is called, on its PDF, in its file name and in its metadata. */
export const germanInvoiceTitle = ({ cancels, corrects }: GermanInvoice["details"]): string =>
  TITLES[cancels ? "cancellation" : corrects ? "correction" : "invoice"];

const germanDay = (day: string) => day.split("-").reverse().join(".");

const describe = ({
  cancels,
  corrects,
  supplements,
  reservationNumber,
}: GermanInvoice["details"]) => {
  if (cancels) {
    return `Stornorechnung zur Rechnung ${cancels.number} vom ${germanDay(cancels.issueDate)}`;
  }
  if (corrects) {
    return `Rechnungskorrektur zur Rechnung ${corrects.number} vom ${germanDay(corrects.issueDate)}. Grund: ${corrects.reason}`;
  }
  if (supplements) {
    return `Nachberechnung zur Buchung ${reservationNumber}, zusätzlich zur Rechnung ${supplements.number} vom ${germanDay(supplements.issueDate)}`;
  }
  return `Miete laut Buchung ${reservationNumber}`;
};

const quiet = { log: () => {}, warn: () => {}, error: () => {} };

/** Up to six decimals: the line's net over its quantity, which the cent cannot always hold. */
const unitPrice = (netCents: number, quantity: number) =>
  Number((Math.abs(netCents) / 100 / quantity).toFixed(6)).toString();

/** The invoice in the library's own input, whose keys are the UBL names of EN 16931's terms. */
const toLibraryInvoice = (invoice: NumberedGermanInvoice): Invoice => {
  const { seller, buyer, details } = invoice;
  const isCorrected = Boolean(details.cancels ?? details.corrects);
  const sign = isCorrected ? -1 : 1;
  const preceding = details.cancels ?? details.corrects ?? details.supplements;
  const signed = (amount: string) => fromCents(sign * toCents(amount));
  const exemptionReason = invoice.vatBreakdown.find(
    (entry) => entry.exemptionReason,
  )?.exemptionReason;
  // Outside the scope of VAT: no rate (BR-O-05), and neither party's VAT number (BR-O-02).
  const outOfScope = Boolean(details.compensation);
  const vatCategory = (taxRate: string) =>
    outOfScope
      ? { "cbc:ID": "O" as const, "cac:TaxScheme": VAT }
      : {
          "cbc:ID": exemptionReason ? ("E" as const) : ("S" as const),
          "cbc:Percent": taxRate,
          "cac:TaxScheme": VAT,
        };
  const currency = invoice.currency as "EUR";
  const taxSchemes = [
    ...(seller.vatNumber && !outOfScope
      ? [{ "cbc:CompanyID": seller.vatNumber, "cac:TaxScheme": VAT }]
      : []),
    ...(seller.taxNumber
      ? [{ "cbc:CompanyID": seller.taxNumber, "cac:TaxScheme": { "cbc:ID": "FC" } }]
      : []),
  ];
  // BR-CO-26: without a VAT number, another number is what identifies the seller.
  const sellerIdentifier =
    seller.vatNumber && !outOfScope ? null : seller.taxNumber || seller.vatNumber;
  const buyerName =
    buyer.customerType === "business" && buyer.companyName
      ? buyer.companyName
      : `${buyer.firstName} ${buyer.lastName}`.trim();
  const lines = invoice.lines.map((line, index) => {
    const netCents = sign * toCents(line.totalExclTax);
    const quantity = Number(line.quantity);
    return {
      "cbc:ID": String(index + 1),
      // EN 16931 knows no negative price: what is given back has a negative quantity.
      "cbc:InvoicedQuantity": String(netCents < 0 ? -quantity : quantity),
      "cbc:InvoicedQuantity@unitCode": "C62",
      "cbc:LineExtensionAmount": fromCents(netCents),
      "cbc:LineExtensionAmount@currencyID": currency,
      "cac:Item": {
        "cbc:Name": line.description,
        "cac:ClassifiedTaxCategory": vatCategory(line.taxRate),
      },
      "cac:Price": {
        "cbc:PriceAmount": unitPrice(netCents, quantity),
        "cbc:PriceAmount@currencyID": currency,
      },
    };
  });
  const [firstLine, ...otherLines] = lines;
  if (!firstLine) throw new Error("An invoice needs a line");

  const input = {
    "ubl:Invoice": {
      "cbc:CustomizationID": "urn:cen.eu:en16931:2017",
      "cbc:ID": invoice.number,
      "cbc:IssueDate": invoice.issueDate,
      "cbc:DueDate": invoice.issueDate,
      "cbc:InvoiceTypeCode": isCorrected ? CORRECTED_INVOICE_TYPE : INVOICE_TYPE,
      "cbc:Note": describe(details),
      "cbc:DocumentCurrencyCode": currency,
      "cac:InvoicePeriod": {
        "cbc:StartDate": details.servicePeriod.start,
        "cbc:EndDate": details.servicePeriod.end,
      },
      ...(preceding
        ? {
            "cac:BillingReference": [
              {
                "cac:InvoiceDocumentReference": {
                  "cbc:ID": preceding.number,
                  "cbc:IssueDate": preceding.issueDate,
                },
              },
            ],
          }
        : {}),
      "cac:AccountingSupplierParty": {
        "cac:Party": {
          ...(seller.email
            ? { "cbc:EndpointID": seller.email, "cbc:EndpointID@schemeID": "EM" }
            : {}),
          ...(sellerIdentifier
            ? { "cac:PartyIdentification": [{ "cbc:ID": sellerIdentifier }] }
            : {}),
          "cac:PostalAddress": {
            "cbc:StreetName": seller.address.address,
            ...(seller.address.addressComplement
              ? { "cbc:AdditionalStreetName": seller.address.addressComplement }
              : {}),
            "cbc:CityName": seller.address.city,
            "cbc:PostalZone": seller.address.postalCode,
            "cac:Country": { "cbc:IdentificationCode": seller.address.country },
          },
          ...(taxSchemes.length > 0 ? { "cac:PartyTaxScheme": taxSchemes } : {}),
          "cac:PartyLegalEntity": { "cbc:RegistrationName": seller.legalName },
        },
      },
      "cac:AccountingCustomerParty": {
        "cac:Party": {
          ...(buyer.email
            ? { "cbc:EndpointID": buyer.email, "cbc:EndpointID@schemeID": "EM" }
            : {}),
          "cac:PostalAddress": {
            ...(buyer.address
              ? {
                  "cbc:StreetName": buyer.address.address,
                  "cbc:CityName": buyer.address.city,
                  "cbc:PostalZone": buyer.address.postalCode,
                }
              : {}),
            "cac:Country": {
              "cbc:IdentificationCode": buyer.address?.country || seller.address.country,
            },
          },
          ...(buyer.vatNumber && !outOfScope
            ? {
                "cac:PartyTaxScheme": {
                  "cbc:CompanyID": buyer.vatNumber,
                  "cac:TaxScheme": VAT,
                },
              }
            : {}),
          "cac:PartyLegalEntity": { "cbc:RegistrationName": buyerName },
        },
      },
      "cac:TaxTotal": [
        {
          "cbc:TaxAmount": signed(invoice.totals.totalTax),
          "cbc:TaxAmount@currencyID": currency,
          "cac:TaxSubtotal": invoice.vatBreakdown.map((entry) => ({
            "cbc:TaxableAmount": signed(entry.taxableAmount),
            "cbc:TaxableAmount@currencyID": currency,
            "cbc:TaxAmount": signed(entry.taxAmount),
            "cbc:TaxAmount@currencyID": currency,
            "cac:TaxCategory": {
              ...vatCategory(entry.taxRate),
              ...(entry.exemptionReason ? { "cbc:TaxExemptionReason": entry.exemptionReason } : {}),
            },
          })),
        },
      ],
      "cac:LegalMonetaryTotal": {
        "cbc:LineExtensionAmount": signed(invoice.totals.totalExclTax),
        "cbc:LineExtensionAmount@currencyID": currency,
        "cbc:TaxExclusiveAmount": signed(invoice.totals.totalExclTax),
        "cbc:TaxExclusiveAmount@currencyID": currency,
        "cbc:TaxInclusiveAmount": signed(invoice.totals.totalInclTax),
        "cbc:TaxInclusiveAmount@currencyID": currency,
        "cbc:PrepaidAmount": signed(details.amountPaid),
        "cbc:PrepaidAmount@currencyID": currency,
        "cbc:PayableAmount": signed(details.amountDue),
        "cbc:PayableAmount@currencyID": currency,
      },
      "cac:InvoiceLine": [firstLine, ...otherLines],
    },
  };
  return input as unknown as Invoice;
};

/** The XML alone, as it is inside the PDF. */
export const buildGermanInvoiceXml = async (invoice: NumberedGermanInvoice): Promise<string> => {
  const xml = await new InvoiceService(quiet).generate(toLibraryInvoice(invoice), {
    format: "CII",
    lang: "de",
  });
  if (typeof xml !== "string") throw new Error("The electronic invoice is no XML");
  return xml;
};

/** The PDF turned into PDF/A-3 with the XML inside: one file, for people and for software. */
export const embedGermanInvoiceXml = async (
  invoice: NumberedGermanInvoice,
  pdf: Uint8Array,
): Promise<Uint8Array> => {
  const title = `${germanInvoiceTitle(invoice.details)} ${invoice.number}`;
  const result = await new InvoiceService(quiet).generate(toLibraryInvoice(invoice), {
    format: FORMAT,
    lang: "de",
    pdf: { buffer: pdf, filename: `${invoice.number}.pdf`, mimetype: "application/pdf" },
    customMetadata: { title, subject: title, author: invoice.seller.legalName },
  });
  if (typeof result === "string") throw new Error("The electronic invoice is no PDF");
  return result;
};
