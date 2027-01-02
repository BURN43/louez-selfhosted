import assert from "node:assert/strict";
import { test } from "node:test";

import { readUnitHuExpiredRefusal } from "./unit-hu-expired-refusal";

const unit = { label: "ANH-0007", productName: "Trailer", until: "2026-05-31" };
const refusal = (code: string, details: unknown) =>
  Object.assign(new Error("refused"), { data: { code, details } });

test("the refused units are read from the pickup's refusal", () => {
  assert.deepEqual(
    readUnitHuExpiredRefusal(refusal("UNIT_HU_EXPIRED", { id: "res", units: [unit, { a: 1 }] })),
    [unit],
  );
});

test("any other error is not this refusal", () => {
  assert.equal(readUnitHuExpiredRefusal(refusal("INSPECTION_REQUIRED", { units: [unit] })), null);
  assert.equal(readUnitHuExpiredRefusal(new Error("network")), null);
  assert.equal(readUnitHuExpiredRefusal(null), null);
});
