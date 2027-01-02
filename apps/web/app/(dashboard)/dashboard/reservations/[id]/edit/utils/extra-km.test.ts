import assert from "node:assert/strict";
import { test } from "node:test";

import { calculateExtraKm, findBookedMileage } from "./extra-km";

const line = (
  mileage: { includedKm: number | null; extraKmPrice: string | null } | null,
  n = 1,
) => ({
  quantity: n,
  productSnapshot: { name: "Line", description: null, images: [], mileage },
});

test("only the kilometres past the package are charged", () => {
  const mileage = { includedKm: 100, extraKmPrice: 0.35 };
  assert.deepEqual(calculateExtraKm(mileage, "1000", "1145"), {
    drivenKm: 145,
    extraKm: 45,
    amount: 15.75,
  });
  assert.equal(calculateExtraKm(mileage, "1000", "1080")?.extraKm, 0);
  assert.equal(calculateExtraKm(mileage, "1000", ""), null);
  assert.equal(calculateExtraKm(mileage, "1000", "900"), null);
});

test("nothing is proposed without one package with a limit and a price", () => {
  const limited = { includedKm: 100, extraKmPrice: "0.35" };
  assert.deepEqual(findBookedMileage([line(null), line(limited)]), {
    includedKm: 100,
    extraKmPrice: 0.35,
  });
  assert.equal(findBookedMileage([line(null)]), null);
  assert.equal(findBookedMileage([line({ includedKm: null, extraKmPrice: null })]), null);
  assert.equal(findBookedMileage([line({ includedKm: 100, extraKmPrice: null })]), null);
  assert.equal(findBookedMileage([line(limited, 2)]), null);
});
