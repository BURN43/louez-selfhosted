import assert from "node:assert/strict";
import { test } from "node:test";

import { getExtraFormErrors, newExtraForm, toExtraForm, toSaveExtraInput } from "./util.extra-form";

test("a template fills in no price: the store has to", () => {
  const form = newExtraForm("mileage", { name: "Package", choiceGroup: "Kilometres" });
  assert.equal(form.kind, "mileage");
  assert.deepEqual(getExtraFormErrors(form), ["price", "includedKm"]);
  assert.deepEqual(getExtraFormErrors({ ...form, price: "0", isUnlimited: true }), []);
});

test("an unlimited package has no kilometre past it, and all products means no target", () => {
  const input = toSaveExtraInput(
    {
      ...newExtraForm("mileage", { name: "Package" }),
      price: "12,5",
      isUnlimited: true,
      includedKm: "100",
      extraKmPrice: "0,35",
      targets: [{ type: "product", id: "p1" }],
    },
    "Driver",
  );
  assert.equal(input.includedKm, null);
  assert.equal(input.extraKmPrice, "");
  assert.deepEqual(input.productIds, []);
  assert.equal(input.driverFieldLabel, undefined);
});

test("a stored extra reopens as it was saved", () => {
  const form = toExtraForm(
    {
      id: "x",
      name: "Package",
      description: "",
      price: "25.00",
      priceKind: "fixed",
      isActive: true,
      extra: {
        kind: "mileage",
        chargePer: "booking",
        choiceGroup: "Kilometres",
        productIds: [],
        categoryIds: ["c1"],
        mileage: { includedKm: 100, extraKmPrice: "0.35" },
      },
    },
    "de-DE",
  );
  assert.equal(form.price, "25");
  assert.equal(form.appliesToAll, false);
  const input = toSaveExtraInput(form, "Driver");
  assert.deepEqual(input.categoryIds, ["c1"]);
  assert.equal(input.includedKm, 100);
  assert.equal(input.extraKmPrice, "0,35");
});
