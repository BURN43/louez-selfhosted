import assert from "node:assert/strict";
import { test } from "node:test";

import { mileageAllowanceOf } from "./assets";
import {
  bookedMileageOf,
  extraKilometres,
  mileageDays,
  type MileageLine,
  type MileageReading,
} from "./extra-kilometres";

const car = (id: string, more: Partial<MileageLine> = {}): MileageLine => ({
  id,
  quantity: 1,
  mileage: null,
  mileageAllowance: { kmPerDay: 150, extraKmPrice: "0.25" },
  ...more,
});
const pack = (includedKm: number | null, extraKmPrice: string | null, quantity = 1) =>
  car("pack", { quantity, mileage: { includedKm, extraKmPrice }, mileageAllowance: null });
const read = (lineId: string, start: number | null, end: number | null): MileageReading => ({
  key: lineId,
  lineId,
  quantity: 1,
  start,
  end,
});
const charged = (...args: Parameters<typeof extraKilometres>) =>
  extraKilometres(...args).map(({ key, includedKm, extraKm, price, amount }) => [
    key,
    includedKm,
    extraKm,
    price,
    amount,
  ]);

test("120 km too many at 0.25 are 30.00", () => {
  assert.deepEqual(
    extraKilometres({ lines: [car("a")], days: 2, readings: [read("a", 10_000, 10_420)] }),
    [
      {
        key: "a",
        start: 10_000,
        end: 10_420,
        includedKm: 300,
        extraKm: 120,
        price: 0.25,
        amount: 30,
      },
    ],
  );
});

test("a confirmed extension includes its days' kilometres", () => {
  const booking = {
    startDate: new Date("2027-03-01T09:00:00Z"),
    pickupDayUnbilled: false,
    timezone: "Europe/Berlin",
  };
  const days = mileageDays({ ...booking, endDate: new Date("2027-03-03T09:00:00Z") });
  const extended = mileageDays({ ...booking, endDate: new Date("2027-03-04T09:00:00Z") });
  assert.deepEqual([days, extended], [2, 3]);
  const readings = [read("a", 0, 500)];
  assert.deepEqual(charged({ lines: [car("a")], days, readings }), [["a", 300, 200, 0.25, 50]]);
  assert.deepEqual(charged({ lines: [car("a")], days: extended, readings }), [
    ["a", 450, 50, 0.25, 12.5],
  ]);
});

test("two cars each count for themselves", () => {
  const lines = [car("a"), car("b")];
  const readings = [read("a", 0, 10), read("b", 0, 250)];
  // What the first left unused does not cover the second.
  assert.deepEqual(charged({ lines, days: 1, readings }), [["b", 150, 100, 0.25, 25]]);
  // Two units of one line as well.
  const units = ["u1", "u2"].map((key, index) => ({
    ...read("a", 0, 200 + index * 50),
    key,
  }));
  assert.deepEqual(charged({ lines: [car("a", { quantity: 2 })], days: 1, readings: units }), [
    ["u1", 150, 50, 0.25, 12.5],
    ["u2", 150, 100, 0.25, 25],
  ]);
});

test("a package comes on top, covers the dearest first, and the lower price counts", () => {
  const readings = [read("a", 0, 450)];
  assert.deepEqual(charged({ lines: [car("a"), pack(200, "0.40")], days: 1, readings }), [
    ["a", 350, 100, 0.25, 25],
  ]);
  assert.deepEqual(charged({ lines: [car("a"), pack(200, "0.20")], days: 1, readings }), [
    ["a", 350, 100, 0.2, 20],
  ]);
  assert.deepEqual(charged({ lines: [car("a"), pack(100, null, 2)], days: 1, readings }), [
    ["a", 350, 100, 0.25, 25],
  ]);
  assert.deepEqual(charged({ lines: [car("a"), pack(null, null)], days: 1, readings }), []);
  const dear = car("b", { mileageAllowance: { kmPerDay: 150, extraKmPrice: "0.50" } });
  assert.deepEqual(
    charged({
      lines: [car("a"), dear, pack(120, null)],
      days: 1,
      readings: [read("a", 0, 250), read("b", 0, 250)],
    }),
    [["a", 170, 80, 0.25, 20]],
  );
});

test("without daily kilometres a package is settled from the one item read twice", () => {
  const lines = [pack(200, "0.40")];
  const one = { ...read("x", 1000, 1250.5) };
  assert.deepEqual(charged({ lines, days: 3, readings: [one, read("y", null, null)] }), [
    ["x", 200, 50.5, 0.4, 20.2],
  ]);
  assert.deepEqual(charged({ lines, days: 3, readings: [one, read("y", 0, 900)] }), []);
  assert.deepEqual(charged({ lines: [pack(200, "0.40", 2)], days: 3, readings: [one] }), []);
  assert.deepEqual(charged({ lines: [], days: 3, readings: [one] }), []);
});

test("without both readings, or without a price, nothing is charged", () => {
  const lines = [car("a")];
  for (const reading of [
    read("a", null, 900),
    read("a", 0, null),
    read("a", 900, 100),
    { ...read("a", 0, 900), quantity: 2 },
  ]) {
    assert.deepEqual(charged({ lines, days: 1, readings: [reading] }), []);
  }
  const free = car("a", { mileageAllowance: { kmPerDay: 150, extraKmPrice: null } });
  assert.deepEqual(charged({ lines: [free], days: 1, readings: [read("a", 0, 900)] }), []);
});

test("a vehicle's details give its daily kilometres, as the store typed them", () => {
  const specs = { freeKmPerDay: "150", extraKmPrice: "0,25" };
  const mileageAllowance = { kmPerDay: 150, extraKmPrice: "0.25" };
  assert.deepEqual(mileageAllowanceOf({ assetType: "vehicle", specs }), mileageAllowance);
  assert.deepEqual(bookedMileageOf({ assetType: "vehicle", specs }), { mileageAllowance });
  assert.equal(mileageAllowanceOf({ assetType: "tool", specs }), null);
  assert.equal(mileageAllowanceOf({ assetType: "vehicle", specs: { extraKmPrice: "1" } }), null);
  assert.deepEqual(bookedMileageOf({ assetType: null, specs: null }), {});
});
