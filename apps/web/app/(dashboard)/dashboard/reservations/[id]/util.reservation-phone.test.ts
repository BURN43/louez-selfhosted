import assert from "node:assert/strict";
import test from "node:test";

import type { CounterFormat, CounterModel, CounterMoney } from "./util.reservation-counter";
import { phonePoints, phoneTotal, readHandoverSettled } from "./util.reservation-phone";

// The words are their keys (and values): the reading, not the wording, is tested.
const format = {
  t: (key: string, values?: Record<string, string | number>) =>
    values ? `${key} ${JSON.stringify(values)}` : key,
  money: (amount: number) => `€${amount}`,
  isToday: () => true,
  time: (date: Date) => date.toISOString().slice(11, 16),
} as unknown as CounterFormat;

const money = (patch: Partial<CounterMoney> = {}, deposit = {}): CounterMoney => ({
  rentalTotal: 225,
  rentalPaid: 0,
  rentalDue: 225,
  rentalOverpaid: 0,
  damageFees: 0,
  hasOnlinePaymentPending: false,
  deposit: {
    amount: 250,
    collected: 0,
    returned: 0,
    held: 0,
    stillToReturn: 0,
    hasLiveHold: false,
    holdExpiresAt: null,
    status: null,
    holdUnconfirmed: false,
    ...deposit,
  },
  ...patch,
});

const point = (id: string, patch = {}) => ({
  id,
  icon: "money" as const,
  label: id,
  action: "view-payments" as const,
  actionLabel: id,
  ...patch,
});
const model = (...points: ReturnType<typeof point>[]) => ({ points }) as unknown as CounterModel;
const nothing = readHandoverSettled({
  identity: null,
  payments: [],
  contractSignedAt: null,
  inspection: null,
  returnInspection: null,
});
const read = (status: string, m: CounterModel, figures = money(), settled = nothing) =>
  phonePoints({ status, model: m, figures, format, settled });

test("before the handover: what blocks first, then rental, deposit, contract, protocol", () => {
  const points = read(
    "confirmed",
    model(
      point("contract", { action: "send-signature", blocking: true }),
      point("due"),
      point("deposit", { action: "request-deposit", disabledReason: "connect Stripe" }),
      point("inspection", { action: "start-departure-inspection" }),
      point("dispute"),
    ),
  );
  assert.deepEqual(
    points.map((entry) => [entry.id, entry.action, entry.disabledReason]),
    [
      ["dispute", "view-payments", undefined],
      // Recorded by hand, whatever Stripe says: a store without it still takes the money.
      ["rental", "record-rental", undefined],
      ["deposit", "record-deposit", undefined],
      ["contract", "sign-in-store", undefined],
      ["inspection", "start-departure-inspection", undefined],
    ],
  );
  assert.equal(points[3]?.detail, "phone.notSignedRequired");
});

test("the rental is not asked for twice: paid, or on its way online, it has no row", () => {
  assert.deepEqual(
    read("confirmed", model(), money({ rentalDue: 0 })).filter((step) => !step.done),
    [],
  );
  assert.deepEqual(read("confirmed", model(), money({ hasOnlinePaymentPending: true })), []);
});

test("a request says its note and its money above: only what needs an answer is listed", () => {
  const points = read("pending", model(point("stock"), point("note"), point("paid")));
  assert.deepEqual(
    points.map((entry) => entry.id),
    ["stock"],
  );
});

test("a closed rental keeps its own words: the deposit goes back, the balance stays listed", () => {
  const points = read(
    "completed",
    model(point("due"), point("deposit", { action: "give-back-deposit" })),
  );
  assert.deepEqual(
    points.map((entry) => entry.action),
    ["give-back-deposit", "view-payments"],
  );
});

test("« Pays at pickup » only when nothing goes through the online payment", () => {
  const counter = { paidOnline: false, delivers: false };
  assert.deepEqual(phoneTotal(money(), counter), { amount: 475, label: "phone.paysAtPickup" });
  assert.equal(phoneTotal(money(), { ...counter, paidOnline: true })?.label, "phone.stillOpen");
  assert.equal(phoneTotal(money(), { ...counter, delivers: true })?.label, "phone.stillOpen");
});

test("the total counts what is left: a hold secures the deposit, nothing left shows nothing", () => {
  const counter = { paidOnline: false, delivers: false };
  assert.equal(phoneTotal(money({}, { hasLiveHold: true }), counter)?.amount, 225);
  assert.equal(phoneTotal(money({ rentalDue: 0 }, { collected: 250 }), counter), null);
});

test("the handover keeps its order, what is done stays with its time and opens again", () => {
  const steps = read(
    "confirmed",
    model(
      point("contract", { action: "sign-in-store" }),
      point("inspection", { action: "start-departure-inspection" }),
      point("preparation"),
    ),
    money({ rentalDue: 0, rentalPaid: 225 }, { collected: 250 }),
    readHandoverSettled({
      identity: { createdAt: "2031-06-10T08:05:00Z", user: { name: "Ada Lovelace" } },
      payments: [
        { type: "rental", status: "completed", paidAt: "2031-06-10T08:10:00Z", createdAt: "" },
        { type: "rental", status: "failed", createdAt: "2031-06-10T08:55:00Z" },
        { type: "deposit", status: "completed", createdAt: "2031-06-10T08:12:00Z" },
      ],
      contractSignedAt: null,
      inspection: null,
      returnInspection: null,
    }),
  );
  assert.deepEqual(
    steps.map((step) => [step.id, Boolean(step.done), step.action]),
    [
      ["identity", true, "uncheck-identity"],
      ["rental", true, "view-payments"],
      ["deposit", true, "view-deposit"],
      ["contract", false, "sign-in-store"],
      ["inspection", false, "start-departure-inspection"],
      ["preparation", false, "view-payments"],
    ],
  );
  assert.match(steps[0]?.detail ?? "", /Ada L\..*08:05/);
  assert.match(steps[1]?.detail ?? "", /08:10/);
});

test("coming back, the inspection comes before the money", () => {
  const steps = read("ongoing", model(point("due"), point("deposit"), point("inspection")));
  assert.deepEqual(
    steps.map((step) => step.id),
    ["inspection", "rental", "deposit"],
  );
});

test("the finished return protocol keeps its row, done, until and after the closing", () => {
  const settled = { ...nothing, returnInspection: new Date("2030-06-01T16:05:00Z") };
  for (const status of ["ongoing", "completed"]) {
    const [row] = read(status, model(), money({ rentalDue: 0 }), settled);
    assert.equal(row?.id, "inspection", status);
    assert.equal(row?.done, true, status);
    assert.equal(row?.action, "start-return-inspection", status);
    assert.match(row?.detail ?? "", /16:05/);
  }
  // Still to do, the open point is the only row.
  const open = read("ongoing", model(point("inspection")), money({ rentalDue: 0 }));
  assert.deepEqual(
    open.map((entry) => entry.done),
    [undefined],
  );
});
