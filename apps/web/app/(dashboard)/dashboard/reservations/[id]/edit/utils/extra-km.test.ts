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
  assert.deepEqual(findBookedMileage([line(null), line(limited)], 2), {
    includedKm: 100,
    extraKmPrice: 0.35,
  });
  assert.equal(findBookedMileage([line(null)], 2), null);
  assert.equal(findBookedMileage([line({ includedKm: null, extraKmPrice: null })], 2), null);
  assert.equal(findBookedMileage([line({ includedKm: 100, extraKmPrice: null })], 2), null);
  assert.equal(findBookedMileage([line(limited, 2)], 2), null);
});

test("a vehicle's daily kilometres count for the days booked, with the package on top", () => {
  const car = (quantity = 1) => ({
    quantity,
    productSnapshot: {
      name: "Car",
      description: null,
      images: [],
      mileageAllowance: { kmPerDay: 150, extraKmPrice: "0.25" },
    },
  });
  assert.deepEqual(findBookedMileage([car()], 2), { includedKm: 300, extraKmPrice: 0.25 });
  const packed = line({ includedKm: 100, extraKmPrice: "0.35" });
  assert.deepEqual(findBookedMileage([car(), packed], 2), { includedKm: 400, extraKmPrice: 0.25 });
  assert.equal(findBookedMileage([car(), line({ includedKm: null, extraKmPrice: null })], 2), null);
  assert.equal(findBookedMileage([car(2)], 2), null);
  assert.equal(findBookedMileage([car(), car()], 2), null);
});
