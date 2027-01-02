import assert from "node:assert/strict";
import { test } from "node:test";

import { mileageAllowanceLine, mileageLine, unitFactsLine } from "./util.contract-line-facts";

const labels = {
  assetNumber: "Artikelnummer",
  licensePlate: "Kennzeichen",
  vin: "FIN",
  serialNumber: "Seriennummer",
};

test("a unit is named by the numbers it has, and only those", () => {
  assert.equal(
    unitFactsLine({ assetNumber: "ANH-0001", licensePlate: "B-AB 12", vin: null }, labels),
    "Artikelnummer: ANH-0001 · Kennzeichen: B-AB 12",
  );
  assert.equal(unitFactsLine({ assetNumber: " " }, labels), "");
});

test("a mileage package or a vehicle says what is included and what each further kilometre costs", () => {
  const t = {
    mileageUnlimited: "Kilometer unbegrenzt",
    mileagePerDay: "{km} km pro Tag frei",
    mileageIncluded: "{km} km enthalten",
    mileageExtra: "jeder weitere km {price}",
  };
  const format = { number: String, money: (amount: string) => `${amount} €` };
  assert.equal(
    mileageLine({ includedKm: 200, extraKmPrice: "0.40" }, t, format),
    "200 km enthalten, jeder weitere km 0.40 €",
  );
  assert.equal(mileageLine({ includedKm: 200, extraKmPrice: null }, t, format), "200 km enthalten");
  assert.equal(
    mileageLine({ includedKm: null, extraKmPrice: null }, t, format),
    "Kilometer unbegrenzt",
  );
  const allowance = { kmPerDay: 150, extraKmPrice: "0.25" };
  assert.equal(
    mileageAllowanceLine(allowance, t, format),
    "150 km pro Tag frei, jeder weitere km 0.25 €",
  );
  assert.equal(
    mileageAllowanceLine({ ...allowance, extraKmPrice: null }, t, format),
    "150 km pro Tag frei",
  );
});
