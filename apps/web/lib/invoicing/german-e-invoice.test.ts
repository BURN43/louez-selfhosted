import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";

import { Schema } from "node-schematron";

import { buildGermanInvoiceXml, type NumberedGermanInvoice } from "./german-e-invoice";
import { buildGermanCorrection } from "./german-correction";
import { buildGermanCancellation, SMALL_BUSINESS_EXEMPTION } from "./german-invoice";
import { COMPENSATION_REASON } from "./german-supplement";

// The XML against the official EN 16931 rules for its syntax (fixtures/README.md), the ones
// Mustang and the KoSIT validator run. Each document takes seconds: four cover every branch.

let rules: Schema;
before(() => {
  rules = Schema.fromString(
    readFileSync(new URL("./fixtures/en16931-cii-1.3.17.sch", import.meta.url), "utf8"),
  );
});
const brokenRules = (xml: string) =>
  rules.validateString(xml).map((result) => result.message?.trim());

const line = (id: string, description: string, quantity: string, net: string, tax: string) => ({
  id,
  description,
  quantity,
  unitPriceExclTax: net,
  totalExclTax: net,
  taxRate: "19.00",
  taxAmount: tax,
  totalInclTax: (Number(net) + Number(tax)).toFixed(2),
});

/** A company's invoice from a store with a tax number only, part paid, with a discount. */
const invoice: NumberedGermanInvoice = {
  number: "RE-2027-0001",
  issueDate: "2027-01-12",
  currency: "EUR",
  seller: {
    legalName: "Beispiel Vermietung",
    legalForm: "",
    companyNumber: "",
    companyNumberScheme: null,
    siret: null,
    vatNumber: null,
    taxNumber: "12/345/67890",
    ownerName: "Max Mustermann",
    rcsCity: null,
    shareCapital: null,
    address: {
      address: "Musterstraße 1",
      addressComplement: null,
      postalCode: "12345",
      city: "Musterstadt",
      country: "DE",
    },
    email: "kontakt@example.test",
    phone: null,
  },
  buyer: {
    customerType: "business",
    firstName: "Erika",
    lastName: "Beispiel",
    companyName: "Bau & Beispiel GmbH",
    companyNumber: null,
    companyNumberScheme: null,
    vatNumber: "DE123456789",
    address: {
      address: "Beispielweg 2",
      addressComplement: null,
      postalCode: "54321",
      city: "Beispielort",
      country: "DE",
    },
    email: "erika@example.test",
    phone: null,
  },
  lines: [
    line("a", "Anhänger 750 kg", "3", "100.00", "19.00"),
    line("discount", "Rabatt", "1", "-10.00", "-1.90"),
  ],
  vatBreakdown: [
    { taxRate: "19.00", taxableAmount: "90.00", taxAmount: "17.10", exemptionReason: null },
  ],
  totals: { totalExclTax: "90.00", totalTax: "17.10", totalInclTax: "107.10" },
  processingRule: "b2b",
  details: {
    reservationNumber: "2027-0042",
    servicePeriod: { start: "2027-01-12", end: "2027-01-14" },
    payments: [{ date: "2027-01-12", method: "transfer", amount: "40.00" }],
    amountPaid: "40.00",
    amountDue: "67.10",
  },
};

test("an invoice keeps every EN 16931 rule, and states its own facts", async () => {
  const xml = await buildGermanInvoiceXml(invoice);
  assert.deepEqual(brokenRules(xml), []);
  for (const stated of [
    "<ram:TypeCode>380</ram:TypeCode>",
    "Bau &amp; Beispiel GmbH",
    ">12/345/67890<",
    ">20270112<",
    ">20270114<",
    ">67.10<",
  ]) {
    assert.ok(xml.includes(stated), stated);
  }
});

test("a small business's cancellation keeps them too, with negative amounts and no customer address", async () => {
  const untaxed = {
    ...invoice,
    buyer: {
      ...invoice.buyer,
      customerType: "individual" as const,
      vatNumber: null,
      address: null,
    },
    lines: invoice.lines.map((entry) => ({
      ...entry,
      totalExclTax: entry.totalInclTax,
      taxRate: "0.00",
      taxAmount: "0.00",
    })),
    vatBreakdown: [
      {
        taxRate: "0.00",
        taxableAmount: "107.10",
        taxAmount: "0.00",
        exemptionReason: SMALL_BUSINESS_EXEMPTION,
      },
    ],
    totals: { totalExclTax: "107.10", totalTax: "0.00", totalInclTax: "107.10" },
  };
  const xml = await buildGermanInvoiceXml({
    ...buildGermanCancellation(untaxed),
    number: "ST-2027-0001",
    issueDate: "2027-01-15",
    currency: "EUR",
  });
  assert.deepEqual(brokenRules(xml), []);
  for (const stated of [
    "<ram:TypeCode>384</ram:TypeCode>",
    ">RE-2027-0001<",
    ">-107.10<",
    SMALL_BUSINESS_EXEMPTION,
  ]) {
    assert.ok(xml.includes(stated), stated);
  }
});

test("damage without VAT keeps them, although the seller and the customer have VAT numbers", async () => {
  const xml = await buildGermanInvoiceXml({
    ...invoice,
    seller: { ...invoice.seller, vatNumber: "DE123456789" },
    lines: [
      {
        ...line("charge:1", "Kratzer am Kotflügel", "1", "80.00", "0.00"),
        taxRate: "0.00",
      },
    ],
    vatBreakdown: [
      {
        taxRate: "0.00",
        taxableAmount: "80.00",
        taxAmount: "0.00",
        exemptionReason: COMPENSATION_REASON,
      },
    ],
    totals: { totalExclTax: "80.00", totalTax: "0.00", totalInclTax: "80.00" },
    details: {
      ...invoice.details,
      payments: [{ date: "2027-01-15", method: "deposit", amount: "80.00" }],
      amountPaid: "80.00",
      amountDue: "0.00",
      compensation: true,
      supplements: {
        number: "RE-2027-0001",
        issueDate: "2027-01-12",
        itemIds: [],
        itemsTotal: "0.00",
      },
    },
  });
  assert.deepEqual(brokenRules(xml), []);
  for (const stated of ["<ram:TypeCode>380</ram:TypeCode>", ">RE-2027-0001<", ">O<"]) {
    assert.ok(xml.includes(stated), stated);
  }
});

test("a correction keeps them, with what it takes off as negative amounts", async () => {
  const correction = buildGermanCorrection(invoice, [], { reason: "Defekt", discount: "25.00" });
  assert.ok(correction);
  const xml = await buildGermanInvoiceXml({
    ...correction,
    number: "ST-2027-0002",
    issueDate: "2027-01-15",
    currency: "EUR",
  });
  assert.deepEqual(brokenRules(xml), []);
  for (const stated of ["<ram:TypeCode>384</ram:TypeCode>", ">RE-2027-0001<", ">-25.00<"]) {
    assert.ok(xml.includes(stated), stated);
  }
});
