import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildGermanCancellation,
  buildGermanInvoice,
  findGermanInvoiceProblems,
  type GermanInvoiceSource,
} from "./german-invoice";
import { germanSellerTaxFacts } from "./german-seller";
import { buildGermanSupplement, findGermanSupplementProblems } from "./german-supplement";

const legalProfile = {
  legalName: "Muster Vermietung",
  legalForm: "Einzelunternehmen",
  companyNumber: "",
  companyNumberScheme: null,
  siret: null,
  vatNumber: null,
  rcsCity: null,
  shareCapital: null,
  registeredAddress: "Musterstraße 1",
  registeredAddressComplement: null,
  registeredPostalCode: "12345",
  registeredCity: "Musterstadt",
  country: "DE",
};

const source: GermanInvoiceSource = {
  status: "confirmed",
  isTest: false,
  alreadyInvoiced: false,
  reservationNumber: "2027-0001",
  totalAmount: "95.00",
  servicePeriod: { start: "2027-01-12", end: "2027-01-14" },
  payments: [{ date: "2027-01-12", method: "transfer", amount: "40.00" }],
  seller: { smallBusiness: false, taxNumber: "12/345/67890", ownerName: null },
  reservation: {
    deliveryFee: null,
    discountAmount: null,
    subtotalExclTax: "79.84",
    taxAmount: "15.16",
    tulipInsuranceAmount: null,
  },
  items: [
    {
      id: "a",
      productId: "p1",
      quantity: 3,
      unitPrice: "25.00",
      totalPrice: "75.00",
      taxRate: "19.00",
      taxAmount: "11.97",
      priceExclTax: "21.01",
      totalExclTax: "63.03",
      productSnapshot: { name: "Anhänger 750 kg" },
    },
    {
      id: "b",
      productId: "p2",
      quantity: 1,
      unitPrice: "20.00",
      totalPrice: "20.00",
      taxRate: "19.00",
      taxAmount: "3.19",
      priceExclTax: "16.81",
      totalExclTax: "16.81",
      productSnapshot: { name: "Rüttelplatte" },
    },
  ],
  store: {
    email: "kontakt@example.test",
    phone: null,
    settings: { tax: { enabled: true, displayMode: "inclusive", defaultRate: 19 } },
  },
  legalProfile,
  customer: {
    customerType: "individual",
    firstName: "Erika",
    lastName: "Beispiel",
    companyName: null,
    companyNumber: null,
    companyNumberScheme: null,
    vatNumber: null,
    address: "Beispielweg 2",
    postalCode: "54321",
    city: "Beispielort",
    country: null,
    email: "erika@example.test",
    phone: null,
  },
};
const numbered = { number: "RE-2027-0001", issueDate: "2027-01-12" };

test("one invoice covers the whole reservation, with its period, payments and what remains", () => {
  assert.deepEqual(findGermanInvoiceProblems(source), []);
  const invoice = buildGermanInvoice(source);
  assert.deepEqual(invoice.totals, {
    totalExclTax: "79.84",
    totalTax: "15.16",
    totalInclTax: "95.00",
  });
  assert.deepEqual(invoice.vatBreakdown, [
    { taxRate: "19.00", taxableAmount: "79.84", taxAmount: "15.16", exemptionReason: null },
  ]);
  assert.equal(invoice.details.amountPaid, "40.00");
  assert.equal(invoice.details.amountDue, "55.00");
  assert.deepEqual(invoice.details.servicePeriod, { start: "2027-01-12", end: "2027-01-14" });
  assert.equal(invoice.seller.taxNumber, "12/345/67890");
});

test("a small business states no VAT, and bills the price the customer agreed to", () => {
  const invoice = buildGermanInvoice({
    ...source,
    seller: { ...source.seller, smallBusiness: true },
  });
  assert.deepEqual(invoice.totals, {
    totalExclTax: "95.00",
    totalTax: "0.00",
    totalInclTax: "95.00",
  });
  assert.equal(invoice.vatBreakdown.length, 1);
  assert.match(invoice.vatBreakdown[0].exemptionReason ?? "", /§ 19 UStG/);
});

test("the delivery and the discount are lines of their own, in German", () => {
  const invoice = buildGermanInvoice({
    ...source,
    totalAmount: "105.00",
    reservation: {
      ...source.reservation,
      deliveryFee: "20.00",
      discountAmount: "10.00",
      subtotalExclTax: "88.24",
      taxAmount: "16.76",
    },
    items: [
      { ...source.items[0], totalExclTax: "56.39", taxAmount: "10.72" },
      { ...source.items[1], totalExclTax: "15.04", taxAmount: "2.85" },
    ],
  });
  assert.equal(invoice.totals.totalInclTax, "105.00");
  assert.deepEqual(
    invoice.lines.slice(2).map((line) => line.description),
    ["Lieferung", "Rabatt"],
  );
});

test("every missing statement is named, not only the first", () => {
  const problems = findGermanInvoiceProblems({
    ...source,
    status: "quote",
    totalAmount: "250.01",
    seller: { smallBusiness: false, taxNumber: " ", ownerName: null },
    legalProfile: { ...legalProfile, registeredCity: "" },
    customer: { ...source.customer, address: null },
  });
  assert.deepEqual(problems, [
    "reservationNotBooked",
    "sellerAddress",
    "sellerTaxNumber",
    "customerAddress",
    "amountsDiffer",
  ]);
});

test("up to 250 euros, an invoice needs the customer's name but no address", () => {
  const withoutAddress = { ...source, customer: { ...source.customer, address: null } };
  assert.deepEqual(findGermanInvoiceProblems(withoutAddress), []);
  assert.equal(buildGermanInvoice(withoutAddress).buyer.address, null);
});

test("without a company profile, only that is asked for", () => {
  assert.deepEqual(findGermanInvoiceProblems({ ...source, legalProfile: null }), ["sellerMissing"]);
});

test("a VAT number stands in for the tax number", () => {
  assert.deepEqual(
    findGermanInvoiceProblems({
      ...source,
      seller: { ...source.seller, taxNumber: null },
      legalProfile: { ...legalProfile, vatNumber: "DE123456789" },
    }),
    [],
  );
});

test("no invoice without VAT unless the store is a small business", () => {
  const untaxed: GermanInvoiceSource = {
    ...source,
    store: { ...source.store, settings: null },
    items: source.items.map((item) => ({ ...item, taxRate: null, taxAmount: null })),
  };
  assert.deepEqual(findGermanInvoiceProblems(untaxed), ["taxRateMissing"]);
  assert.deepEqual(
    findGermanInvoiceProblems({
      ...untaxed,
      seller: { ...source.seller, smallBusiness: true },
    }),
    [],
  );
});

test("what this invoice cannot state correctly is refused", () => {
  const foreign = {
    ...source.customer,
    customerType: "business" as const,
    companyName: "Exemple SARL",
    country: "FR",
  };
  assert.deepEqual(findGermanInvoiceProblems({ ...source, customer: foreign }), [
    "foreignBusiness",
  ]);
  assert.deepEqual(findGermanInvoiceProblems({ ...source, totalAmount: "99.00" }), [
    "amountsDiffer",
  ]);
  assert.deepEqual(
    findGermanInvoiceProblems({ ...source, totalAmount: "0.00", items: [], payments: [] }),
    ["nothingToInvoice"],
  );
  assert.deepEqual(findGermanInvoiceProblems({ ...source, isTest: true }), ["testReservation"]);
  assert.deepEqual(findGermanInvoiceProblems({ ...source, alreadyInvoiced: true }), [
    "alreadyInvoiced",
  ]);
});

test("more paid than invoiced leaves nothing due", () => {
  const invoice = buildGermanInvoice({
    ...source,
    payments: [{ date: "2027-01-12", method: "cash", amount: "100.00" }],
  });
  assert.equal(invoice.details.amountPaid, "95.00");
  assert.equal(invoice.details.amountDue, "0.00");
});

test("a cancellation repeats the invoice as it was issued and names it", () => {
  const invoice = buildGermanInvoice(source);
  const cancellation = buildGermanCancellation({ ...invoice, ...numbered });
  assert.deepEqual(cancellation.totals, invoice.totals);
  assert.deepEqual(cancellation.lines, invoice.lines);
  assert.deepEqual(cancellation.seller, invoice.seller);
  assert.deepEqual(cancellation.details.cancels, numbered);
  assert.deepEqual(cancellation.details.payments, []);
  assert.equal(cancellation.details.amountDue, "95.00");
});

test("the small business switch is off until the store says otherwise", () => {
  const profile = { vatRegime: null };
  assert.equal(germanSellerTaxFacts(profile).smallBusiness, false);
  assert.equal(germanSellerTaxFacts({ vatRegime: "vat_exemption" }).smallBusiness, true);
  // The company page's own fields, once the profile has them, win.
  assert.deepEqual(
    germanSellerTaxFacts({
      vatRegime: "vat_exemption",
      smallBusiness: false,
      taxNumber: "12/345/67890",
      ownerName: "Erika Muster",
    }),
    { smallBusiness: false, taxNumber: "12/345/67890", ownerName: "Erika Muster" },
  );
});

const issuedInvoice = { number: "RE-2027-0001", issueDate: "2027-01-12" };
const supplement = {
  source: { ...source, status: "completed" as const, payments: [] },
  invoice: issuedInvoice,
  newItemIds: new Set(["b"]),
};

test("a later charge for services is taxed as the rental is, and settled from the deposit", () => {
  const input = {
    compensation: false,
    itemIds: ["b"],
    charges: [{ description: "Mehrkilometer", quantity: 37, unitPrice: "0.25" }],
  };
  assert.deepEqual(findGermanSupplementProblems(supplement, input), []);
  const charge = buildGermanSupplement(supplement, input, {
    available: "20.00",
    day: "2027-01-15",
  });
  // 20.00 + 37 × 0.25
  assert.deepEqual(charge.totals, {
    totalExclTax: "24.58",
    totalTax: "4.67",
    totalInclTax: "29.25",
  });
  assert.equal(charge.details.amountDue, "9.25");
  assert.deepEqual(charge.details.payments, [
    { date: "2027-01-15", method: "deposit", amount: "20.00" },
  ]);
  assert.deepEqual(charge.details.supplements, {
    ...issuedInvoice,
    itemIds: ["b"],
    itemsTotal: "20.00",
  });
});

test("compensation for damage states no VAT", () => {
  const input = {
    compensation: true,
    itemIds: [],
    charges: [{ description: "Kratzer", quantity: 1, unitPrice: "80" }],
  };
  assert.deepEqual(findGermanSupplementProblems(supplement, input), []);
  const { totals, details } = buildGermanSupplement(supplement, input, null);
  assert.deepEqual([totals.totalTax, totals.totalInclTax], ["0.00", "80.00"]);
  assert.equal(details.compensation, true);
});

test("a later charge needs the booking's invoice, and never repeats one of its lines", () => {
  const input = { compensation: false, itemIds: ["a"], charges: [] };
  assert.deepEqual(findGermanSupplementProblems(supplement, input), ["alreadyInvoiced"]);
  assert.deepEqual(findGermanSupplementProblems({ ...supplement, invoice: null }, input), [
    "invoiceMissing",
  ]);
});
