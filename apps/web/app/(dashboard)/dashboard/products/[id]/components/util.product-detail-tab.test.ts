import assert from "node:assert/strict";
import { test } from "node:test";

import {
  phoneProductTab,
  productTabStorageKey,
  resolveProductDetailTab,
  tabFromHash,
  wideProductTab,
} from "./util.product-detail-tab";

test("a tab named in the link wins over the remembered one", () => {
  assert.equal(resolveProductDetailTab("stock", "pricing"), "stock");
});

test("without a tab in the link, the remembered one opens", () => {
  assert.equal(resolveProductDetailTab(null, "pricing"), "pricing");
});

test("nothing remembered, or something unknown, opens Réservations", () => {
  assert.equal(resolveProductDetailTab(null, null), "reservations");
  assert.equal(resolveProductDetailTab(null, "history"), "reservations");
});

test("each product of each store has its own key", () => {
  assert.notEqual(productTabStorageKey("s1", "p1"), productTabStorageKey("s1", "p2"));
  assert.notEqual(productTabStorageKey("s1", "p1"), productTabStorageKey("s2", "p1"));
});

test("old fragments still name their tab", () => {
  assert.deepEqual(tabFromHash("#section-pricing"), { tab: "pricing", editingStock: false });
  assert.deepEqual(tabFromHash("#section-stock"), { tab: "stock", editingStock: true });
  assert.deepEqual(tabFromHash("#history"), { tab: "stock", editingStock: false });
  assert.equal(tabFromHash(""), null);
  assert.equal(tabFromHash("#something-else"), null);
});

test("a phone opens a product on editing it, and keeps a tab named before", () => {
  assert.equal(phoneProductTab(null), "edit");
  assert.equal(phoneProductTab("pricing"), "edit");
  assert.equal(phoneProductTab("stock"), "stock");
  assert.equal(phoneProductTab("reservations"), "reservations");
  assert.equal(phoneProductTab("figures"), "figures");
});

test("the phone's figures tab opens Réservations on a wide screen", () => {
  assert.equal(resolveProductDetailTab(null, "figures"), "figures");
  assert.equal(wideProductTab("figures"), "reservations");
  assert.equal(wideProductTab("stock"), "stock");
});
