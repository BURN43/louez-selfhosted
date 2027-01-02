import assert from "node:assert/strict";
import { test } from "node:test";

import {
  cleanSpecs,
  filledSpecs,
  formatAssetNumber,
  invalidSpecKeys,
  unitChecksOf,
  unitCheckStage,
  unitCheckStageStart,
  unitFieldsOf,
} from "./assets";

test("a product keeps the filled details of its own type", () => {
  const specs = { grossWeight: " 750 ", seats: "5", plug: "", braked: "true" };
  assert.deepEqual(cleanSpecs("trailer", specs), { grossWeight: "750", braked: "true" });
  assert.equal(cleanSpecs(null, specs), null);
  assert.equal(cleanSpecs("tool", specs), null);
  assert.deepEqual(
    filledSpecs("trailer", specs).map(({ field }) => field.key),
    ["grossWeight", "braked"],
  );
});

test("a detail must be what its field takes", () => {
  assert.deepEqual(invalidSpecKeys("trailer", { grossWeight: "750 kg", payload: "1.250,5" }), [
    "grossWeight",
    "payload",
  ]);
  assert.deepEqual(
    invalidSpecKeys("trailer", { grossWeight: "1300", payload: "950,5", braked: "true" }),
    [],
  );
  assert.deepEqual(invalidSpecKeys("trailer", { braked: "no", plug: "x".repeat(201) }), [
    "plug",
    "braked",
  ]);
});

test("an asset number carries its type's letters", () => {
  assert.equal(formatAssetNumber("trailer", 7), "ANH-0007");
  assert.equal(formatAssetNumber(null, 12345), "GER-12345");
});

test("a check is due 30 then 7 days ahead and valid through its last day", () => {
  const today = "2027-02-25";
  assert.equal(unitCheckStage(null, today), null);
  assert.equal(unitCheckStage("2027-03-28", today), null);
  assert.equal(unitCheckStage("2027-03-27", today), "due_30");
  assert.equal(unitCheckStage("2027-03-05", today), "due_30");
  assert.equal(unitCheckStage("2027-03-04", today), "due_7");
  assert.equal(unitCheckStage("2027-02-25", today), "due_7");
  assert.equal(unitCheckStage("2027-02-24", today), "expired");
  for (const stage of ["due_30", "due_7", "expired"] as const) {
    assert.equal(unitCheckStage("2027-03-27", unitCheckStageStart("2027-03-27", stage)), stage);
  }
});

test("a roadworthiness test only counts for what drives on the road", () => {
  const dates = { huUntil: "2027-03-01", inspectionUntil: "2027-04-01" };
  assert.deepEqual(
    unitChecksOf({ assetType: "trailer", ...dates }).map(({ kind }) => kind),
    ["hu", "inspection"],
  );
  assert.deepEqual(
    unitChecksOf({ assetType: "machine", ...dates }).map(({ kind }) => kind),
    ["inspection"],
  );
  assert.ok(!unitFieldsOf(null).includes("huUntil"));
});
