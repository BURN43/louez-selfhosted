import assert from "node:assert/strict";
import { test } from "node:test";

import { rentLeft, suggestConsequences } from "./util.incident-suggestion";

const at = (day: number, hour = 9) => new Date(Date.UTC(2030, 0, day, hour));

test("the rent left counts the full days after the problem", () => {
  // Three days for 120 €, stolen on the second morning: the last day is not owed.
  assert.equal(rentLeft(120, at(8), at(11), at(10, 7)), 40);
  assert.equal(rentLeft(120, at(8), at(11), at(11, 8)), 0);
  assert.equal(rentLeft(120, at(8), at(11), at(7)), 120);
});

test("each problem suggests what the terms say", () => {
  assert.deepEqual(suggestConsequences("theft", true, "usable"), {
    isBlocked: true,
    rentDecision: "ended",
    depositDecision: "held",
  });
  assert.equal(suggestConsequences("loss", false, "usable").isBlocked, false);
  assert.equal(suggestConsequences("defect", true, "limited").rentDecision, "reduced");
  assert.equal(suggestConsequences("defect", true, "unusable").isBlocked, true);
  assert.equal(suggestConsequences("accident", true, "usable").rentDecision, "open");
});
