import assert from "node:assert/strict";
import { test } from "node:test";

import { damageRowsOf, startedDaysLate } from "./util.return-deductions";

test("each day begun since the return was due counts", () => {
  const due = new Date("2027-01-10T10:00:00Z");
  assert.equal(startedDaysLate(due, new Date("2027-01-10T09:00:00Z")), 0);
  assert.equal(startedDaysLate(due, due), 0);
  assert.equal(startedDaysLate(due, new Date("2027-01-10T10:01:00Z")), 1);
  assert.equal(startedDaysLate(due, new Date("2027-01-11T10:30:00Z")), 2);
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
