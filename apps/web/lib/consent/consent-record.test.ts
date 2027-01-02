import assert from "node:assert/strict";
import { test } from "node:test";

import { CONSENT_VERSION, parseConsentRecord, withConsentChoice } from "./consent-record";

const AT = new Date("2027-01-02T12:00:00Z");

test("a choice holds for twelve months, and only in the version it was made for", () => {
  const record = withConsentChoice(null, { offered: ["a", "b"], accepted: ["a"], now: AT });
  const raw = JSON.stringify(record);

  assert.deepEqual(parseConsentRecord(raw, new Date("2027-12-31T12:00:00Z")), record);
  assert.equal(parseConsentRecord(raw, new Date("2028-01-03T12:00:00Z")), null);
  const older = JSON.stringify({ ...record, version: CONSENT_VERSION - 1 });
  assert.equal(parseConsentRecord(older, AT), null);
  for (const broken of [null, "", "{", "null", "[]", JSON.stringify({ ...record, at: "soon" })]) {
    assert.equal(parseConsentRecord(broken, AT), null);
  }
});

test("allowing one service changes no other answer and does not renew the choice", () => {
  const record = withConsentChoice(null, { offered: ["a", "b"], accepted: ["a"], now: AT });
  const later = new Date("2027-06-01T12:00:00Z");
  assert.deepEqual(withConsentChoice(record, { offered: ["b"], accepted: ["b"], now: later }), {
    version: CONSENT_VERSION,
    at: AT.toISOString(),
    asked: ["a", "b"],
    accepted: ["a", "b"],
  });
});
