import assert from "node:assert/strict";
import { test } from "node:test";

import type { InvoiceLineSnapshot } from "@louez/types";

import { toCents } from "./core";
import { buildGermanCorrection } from "./german-correction";
import {
  buildGermanCancellation,
  type GermanInvoice,
  type IssuedGermanInvoice,
} from "./german-invoice";

const line = (id: string, rate: number, net: string, tax: string): InvoiceLineSnapshot => ({
  id,
  description: id,
  quantity: "1",
  unitPriceExclTax: net,
  totalExclTax: net,
  taxRate: rate.toFixed(2),
  taxAmount: tax,
  totalInclTax: (Number(net) + Number(tax)).toFixed(2),
});

const party = { address: null, email: null, phone: null };
/** 119.00 at 19 % and 53.50 at 7 %. */
const invoice = {
  number: "RE-2027-0001",
  issueDate: "2027-01-12",
  seller: party,
  buyer: party,
  lines: [
    line("trailer", 19, "60.00", "11.40"),
    line("ramp", 19, "40.00", "7.60"),
    line("book", 7, "50.00", "3.50"),
  ],
  vatBreakdown: [
    { taxRate: "19.00", taxableAmount: "100.00", taxAmount: "19.00", exemptionReason: null },
    { taxRate: "7.00", taxableAmount: "50.00", taxAmount: "3.50", exemptionReason: null },
  ],
  totals: { totalExclTax: "150.00", totalTax: "22.50", totalInclTax: "172.50" },
  processingRule: "b2c",
  details: {
    reservationNumber: "1",
    servicePeriod: { start: "2027-01-12", end: "2027-01-14" },
    payments: [],
    amountPaid: "0.00",
    amountDue: "172.50",
  },
} as unknown as IssuedGermanInvoice;

const issued = (content: GermanInvoice, number: string): IssuedGermanInvoice => ({
  ...content,
  number,
  issueDate: "2027-01-20",
});
const correct = (
  corrections: IssuedGermanInvoice[],
  change: { discount: string } | { lines: { lineId: string; amount: string }[] },
) => buildGermanCorrection(invoice, corrections, { reason: "Defekt", ...change });

test("a discount is spread over the VAT rates, to the cent", () => {
  const correction = correct([], { discount: "10.00" });
  assert.ok(correction);
  assert.equal(correction.totals.totalInclTax, "10.00");
  assert.deepEqual(
    correction.lines.map((entry) => [entry.taxRate, entry.totalInclTax]),
    [
      ["19.00", "6.90"],
      ["7.00", "3.10"],
    ],
  );
  assert.equal(correction.details.corrects?.newTotal, "162.50");
});

test("many small corrections never drift from the invoice's VAT", () => {
  const corrections: IssuedGermanInvoice[] = [];
  for (let index = 0; index < 40; index += 1) {
    const next = correct(corrections, { lines: [{ lineId: "trailer", amount: "0.07" }] });
    assert.ok(next);
    corrections.push(issued(next, `ST-${index}`));
  }
  const taxCents = corrections.reduce((cents, entry) => cents + toCents(entry.totals.totalTax), 0);
  // 2.80 off 119.00: the rest owes what 116.20 owes.
  assert.equal(1900 - taxCents, Math.round((11620 * 19) / 119));
});

test("no correction takes off all that is left, more than a line, or nothing", () => {
  assert.equal(correct([], { discount: "172.50" }), null);
  assert.equal(correct([], { discount: "0.00" }), null);
  assert.equal(correct([], { lines: [{ lineId: "trailer", amount: "71.41" }] }), null);
  assert.equal(correct([], { lines: [{ lineId: "other", amount: "1.00" }] }), null);
  const first = correct([], { lines: [{ lineId: "trailer", amount: "71.40" }] });
  assert.ok(first);
  const corrections = [issued(first, "ST-1")];
  assert.equal(correct(corrections, { lines: [{ lineId: "trailer", amount: "0.01" }] }), null);
  assert.equal(correct(corrections, { discount: "101.10" }), null);
  assert.ok(correct(corrections, { discount: "101.09" }));
});

test("a cancellation undoes the invoice and its corrections, and no more", () => {
  const first = correct([], { lines: [{ lineId: "trailer", amount: "20.00" }] });
  assert.ok(first);
  const second = correct([issued(first, "ST-1")], { discount: "12.34" });
  assert.ok(second);
  const cancellation = buildGermanCancellation(invoice, [
    issued(first, "ST-1"),
    issued(second, "ST-2"),
  ]);
  for (const key of ["totalExclTax", "totalTax", "totalInclTax"] as const) {
    assert.equal(
      toCents(cancellation.totals[key]) + toCents(first.totals[key]) + toCents(second.totals[key]),
      toCents(invoice.totals[key]),
      key,
    );
  }
  assert.equal(
    cancellation.vatBreakdown.reduce((cents, entry) => cents + toCents(entry.taxAmount), 0),
    toCents(cancellation.totals.totalTax),
  );
});
