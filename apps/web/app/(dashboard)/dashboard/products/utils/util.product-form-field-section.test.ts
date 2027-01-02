import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { phoneFoldOf, productFormFieldPlace } from "./util.product-form-field-section";

// A save refused by validation on the product page opens the tab holding the
// first faulty field, so the field it scrolls to is on screen.
describe("productFormFieldPlace", () => {
  it("names the tab of each part of the form", () => {
    assert.equal(productFormFieldPlace("name"), "product");
    assert.equal(productFormFieldPlace("basePriceDuration"), "pricing");
    assert.equal(productFormFieldPlace("rateTiers"), "pricing");
    assert.equal(productFormFieldPlace("units"), "stock");
    assert.equal(productFormFieldPlace("accessories"), "accessories");
  });

  it("keeps the delivery mode apart: it sits beside the inventory, not in the stock dialog", () => {
    assert.equal(productFormFieldPlace("deliveryMode"), "delivery");
  });

  it("has no tab for what the header holds or an unknown field", () => {
    assert.equal(productFormFieldPlace("status"), null);
    assert.equal(productFormFieldPlace("nope"), null);
  });
});

it("a field with an error opens the phone's row that holds it", () => {
  assert.equal(phoneFoldOf("name"), null);
  assert.equal(phoneFoldOf("deposit"), null);
  assert.equal(phoneFoldOf("description"), "description");
  assert.equal(phoneFoldOf("specs"), "specs");
  assert.equal(phoneFoldOf("rateTiers"), "pricing");
  assert.equal(phoneFoldOf("accessories"), "accessories");
  assert.equal(phoneFoldOf("units"), null);
});
