import assert from "node:assert/strict";
import { test } from "node:test";

import { formatReading } from "./util.reading";

test("a reading is written as its reader writes numbers", () => {
  assert.equal(formatReading("12500.00", "km", "de-DE"), "12.500 km");
  assert.equal(formatReading("850.5", "h", "de-DE"), "850,5 h");
  assert.equal(formatReading(12500, "km", "fr-FR"), "12 500 km");
  assert.equal(formatReading("3", null, "en-GB"), "3");
});
