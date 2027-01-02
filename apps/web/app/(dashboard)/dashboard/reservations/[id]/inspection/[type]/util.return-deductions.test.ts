import assert from "node:assert/strict";
import { test } from "node:test";

import { damageRowsOf, extraKmOf, startedDaysLate } from "./util.return-deductions";

const mileage = { includedKm: 200, extraKmPrice: 0.4 };

test("each day begun since the return was due counts", () => {
  const due = new Date("2027-01-10T10:00:00Z");
  assert.equal(startedDaysLate(due, new Date("2027-01-10T09:00:00Z")), 0);
  assert.equal(startedDaysLate(due, due), 0);
  assert.equal(startedDaysLate(due, new Date("2027-01-10T10:01:00Z")), 1);
  assert.equal(startedDaysLate(due, new Date("2027-01-11T10:30:00Z")), 2);
});

test("the kilometres past the package come from the one item read twice", () => {
  const read = { start: 1000, end: 1250.5 };
  assert.deepEqual(extraKmOf(mileage, [read, { start: null, end: null }]), {
    drivenKm: 250.5,
    extraKm: 50.5,
    amount: 20.2,
    ...read,
  });
  assert.equal(extraKmOf(mileage, [read, read]), null);
  assert.equal(extraKmOf(mileage, [{ start: 1000, end: 1200 }]), null);
  assert.equal(extraKmOf(mileage, [{ start: 1000, end: 900 }]), null);
  assert.equal(extraKmOf(null, [read]), null);
});

test("each new damage may be charged, and a defect the item left with never is", () => {
  const trailer = {
    id: "line",
    name: "Trailer",
    defects: [{ id: "old", description: "Scratch" }],
    damages: [{ id: "new", description: "Dent" }],
  };
  assert.deepEqual(damageRowsOf([trailer]), [{ key: "line:new", label: "Trailer: Dent" }]);
  assert.deepEqual(damageRowsOf([{ ...trailer, damages: [] }]), []);
});
