import assert from "node:assert/strict";
import { test } from "node:test";

import type { InspectionPoint } from "@louez/api/services/inspection-checklists";
import type { AssetType } from "@louez/types";

import { withMeterPoint } from "./util.meter-point";

const item = (assetType: AssetType | null, productUnitId: string | null = "unit") => ({
  productUnitId,
  product: { assetType },
});
const labels = { km: "Kilometerstand", h: "Betriebsstunden", fuel: "Tankfüllung" };
const unitsAsked = (
  of: ReturnType<typeof item>,
  more: {
    items?: ReturnType<typeof item>[];
    hasMileage?: boolean;
    points?: InspectionPoint[];
  } = {},
) =>
  withMeterPoint(more.points ?? [], of, {
    items: more.items ?? [of],
    hasMileage: more.hasMileage ?? false,
    labels,
  }).map(({ name, numberUnit }) => [name, numberUnit]);

test("a unit with a meter is read, in what its meter counts", () => {
  assert.deepEqual(unitsAsked(item("machine")), [["Betriebsstunden", "h"]]);
  assert.deepEqual(unitsAsked(item("machine", null)), []);
  assert.deepEqual(unitsAsked(item("trailer")), []);
});

test("a kilometre package is counted on what is pulled, not on the machine beside it", () => {
  const trailer = item("trailer");
  const machine = item("machine", null);
  const booking = { items: [trailer, machine], hasMileage: true };
  assert.deepEqual(unitsAsked(trailer, booking), [["Kilometerstand", "km"]]);
  assert.deepEqual(unitsAsked(machine, booking), []);
  assert.deepEqual(unitsAsked(item(null), { hasMileage: true }), [["Kilometerstand", "km"]]);
});

test("a checklist that asks for it already is left as it is", () => {
  const point: InspectionPoint = {
    id: "own",
    name: "Zähler",
    fieldType: "number",
    numberUnit: "Std.",
    appliesTo: "both",
    isRequired: true,
  };
  assert.deepEqual(unitsAsked(item("machine"), { points: [point] }), [["Zähler", "Std."]]);
});

test("a vehicle is always asked for its kilometres and its fuel, first", () => {
  const asked = [
    ["Kilometerstand", "km"],
    ["Tankfüllung", "%"],
  ];
  assert.deepEqual(unitsAsked(item("vehicle")), asked);
  assert.deepEqual(unitsAsked(item("vehicle", null)), asked);
  const point = (name: string, numberUnit: string | null): InspectionPoint => ({
    id: name,
    name,
    fieldType: numberUnit ? "number" : "checkbox",
    numberUnit,
    appliesTo: "both",
    isRequired: false,
  });
  const own = [point("Licht", null), point("Tank", "Achtel"), point("Kilometer", "km")];
  assert.deepEqual(unitsAsked(item("vehicle"), { points: own }), [
    ["Tank", "Achtel"],
    ["Kilometer", "km"],
    ["Licht", null],
  ]);
  assert.deepEqual(unitsAsked(item("trailer"), { points: own.slice(0, 1) }), [["Licht", null]]);
});
