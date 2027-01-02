import assert from "node:assert/strict";
import { test } from "node:test";

import { resolveStoreHeroHeading } from "./util.store-hero";

const resolve = (categoryNames: string[], heroHeading?: string) =>
  resolveStoreHeroHeading({ heroHeading, storeName: "Shop", categoryNames });

test("the store's own title wins, blanks aside", () => {
  assert.deepEqual(resolve(["Bikes"], "  Ride today "), { kind: "custom", text: "Ride today" });
  assert.equal(resolve(["Bikes"], "   ").kind, "headingOne");
});

test("without one, one or two categories make the title", () => {
  assert.deepEqual(resolve(["Bikes"]), { kind: "headingOne", values: { item: "Bikes" } });
  assert.deepEqual(resolve(["Bikes", "Tents"]), {
    kind: "headingTwo",
    values: { first: "Bikes", second: "Tents" },
  });
});

test("none, many or long categories fall back to the store's name", () => {
  const fallback = { kind: "headingStore", values: { store: "Shop" } };
  assert.deepEqual(resolve([]), fallback);
  assert.deepEqual(resolve(["A", "B", "C"]), fallback);
  assert.deepEqual(resolve(["Construction machinery", "Scaffolding and ladders"]), fallback);
});
