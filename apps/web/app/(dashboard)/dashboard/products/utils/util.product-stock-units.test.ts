import assert from "node:assert/strict";
import { test } from "node:test";

import { type LiveUnit, resizeUnits, withLiveUnits } from "./util.product-stock-units";

const saved = (id: string, size = "M") => ({
  id,
  identifier: `ANH-${id}`,
  attributes: { size },
});
const live = (id: string, more: Partial<LiveUnit> = {}): LiveUnit => ({
  ...saved(id),
  lifecycleStatus: "active",
  ...more,
});

test("a higher count adds units without a name, with the last one's variant values", () => {
  const units = resizeUnits([saved("1"), saved("2", "L")], 4);
  assert.deepEqual(units.slice(2), [
    { identifier: "", attributes: { size: "L" } },
    { identifier: "", attributes: { size: "L" } },
  ]);
  assert.deepEqual(resizeUnits([], 1), [{ identifier: "", attributes: {} }]);
});

test("a lower count only takes off units not saved yet, the last ones first", () => {
  const units = [saved("1"), saved("2"), { identifier: "a" }, { identifier: "b" }];
  assert.deepEqual(resizeUnits(units, 3), units.slice(0, 3));
  assert.deepEqual(resizeUnits(units, 1), units.slice(0, 2));
});

test("the store's units now replace the form's: retired out, brought back in, names kept", () => {
  const units = [saved("1", "XL"), saved("2"), { identifier: "" }];
  assert.equal(withLiveUnits(units, [live("1"), live("2")]), units);
  assert.deepEqual(
    withLiveUnits(units, [
      live("1", { identifier: "The blue one" }),
      live("2", { lifecycleStatus: "retired" }),
      live("3"),
    ]),
    [
      { id: "1", identifier: "The blue one", attributes: { size: "XL" } },
      saved("3"),
      { identifier: "" },
    ],
  );
});
