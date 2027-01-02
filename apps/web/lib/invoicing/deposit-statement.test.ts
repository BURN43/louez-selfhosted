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
  );
  assert.deepEqual([statement.kept, statement.openCents], [[], 0]);
});
