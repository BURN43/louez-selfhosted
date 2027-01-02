import assert from "node:assert/strict";
import { test } from "node:test";

import { meterUnitNamed } from "@louez/utils";

import messages from "@/messages/de.json";

import { CHECKLIST_TEMPLATES, pointsOfTemplate } from "./util.checklist-templates";

const texts = messages.dashboard.settings.inspection.checklist;
const pointsOf = (template: (typeof CHECKLIST_TEMPLATES)[number]) =>
  pointsOfTemplate(template, (key) => {
    const text = (texts.points as Record<string, string>)[key.replace("points.", "")];
    assert.ok(text, key);
    return text;
  });

test("each template starts with a short list of its own, no point twice", () => {
  for (const template of CHECKLIST_TEMPLATES) {
    const names = pointsOf(template).map(({ name }) => name);
    assert.ok(texts.templates[template]);
    assert.equal(new Set(names).size, names.length);
    if (template !== "blank") assert.ok(names.length >= 5 && names.length <= 9, template);
  }
});

test("an excavator's hours and a vehicle's kilometres are its meter", () => {
  const meters = (template: "excavator" | "vehicle") =>
    pointsOf(template).flatMap(({ numberUnit }) => meterUnitNamed(numberUnit) ?? []);
  assert.deepEqual(meters("excavator"), ["h"]);
  assert.deepEqual(meters("vehicle"), ["km"]);
});
