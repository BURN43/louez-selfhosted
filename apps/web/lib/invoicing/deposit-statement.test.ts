import assert from "node:assert/strict";
import { test } from "node:test";

import { buildDepositStatement, type DepositStatementPayment } from "./deposit-statement";

const payment = (
  id: string,
  type: string,
  amount: string,
  more: Partial<DepositStatementPayment> = {},
) =>
  ({
    id,
    type,
    amount,
    status: "completed",
    method: "cash",
    currency: "EUR",
    notes: null,
    refundOfPaymentId: null,
    stripeRefundId: null,
    day: "2027-01-14",
    ...more,
  }) as DepositStatementPayment;

const nothingReported = { day: "2027-01-14", deductions: [] };

test("a deposit is accounted for: received, kept and why, given back", () => {
  const statement = buildDepositStatement(
    [
      payment("d", "deposit", "100.00"),
      payment("k", "damage", "30.00"),
      payment("n", "damage", "10.00", { notes: "Spiegel" }),
      payment("r", "deposit_return", "50.00", { method: "transfer" }),
      payment("x", "deposit", "70.00", { status: "cancelled" }),
      payment("o", "rental", "70.00"),
    ],
    "EUR",
    new Map([["k", { number: "RE-2", reason: "Kratzer" }]]),
    nothingReported,
  );
  assert.deepEqual(
    statement.received.map((entry) => entry.cents),
    [10000],
  );
  assert.deepEqual(
    statement.kept.map(({ cents, reason, invoiceNumber }) => [cents, reason, invoiceNumber]),
    [
      [3000, "Kratzer", "RE-2"],
      [1000, "Spiegel", null],
    ],
  );
  assert.deepEqual(
    statement.returned.map(({ cents, method }) => [cents, method]),
    [[5000, "transfer"]],
  );
  assert.equal(statement.openCents, 1000);
});

test("damage paid beside a deposit given back was not kept from it", () => {
  const statement = buildDepositStatement(
    [
      payment("d", "deposit", "100.00"),
      payment("r", "deposit_return", "100.00"),
      payment("k", "damage", "30.00"),
    ],
    "EUR",
    new Map(),
    nothingReported,
  );
  assert.deepEqual([statement.kept, statement.openCents], [[], 0]);
});

test("what the return report keeps counts as kept before an invoice charges it, and only once", () => {
  const deduction = { id: "r:0", label: "Reinigung", amount: "40.00", kind: "service" as const };
  const read = (...more: DepositStatementPayment[]) => {
    const { kept, openCents } = buildDepositStatement(
      [payment("d", "deposit", "100.00"), ...more],
      "EUR",
      new Map(),
      { day: "2027-01-14", deductions: [deduction] },
    );
    return [kept.map(({ cents, reason }) => [cents, reason]), openCents];
  };
  assert.deepEqual(read(), [[[4000, "Reinigung"]], 6000]);
  // Part of it recorded by hand already.
  assert.deepEqual(read(payment("k", "damage", "15.00", { notes: "Reinigung" })), [
    [
      [1500, "Reinigung"],
      [2500, "Reinigung"],
    ],
    6000,
  ]);
});
