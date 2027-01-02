import assert from "node:assert/strict";
import { test } from "node:test";

import { emailOfFinished } from "./util.document-delivery";

const at = (minute: number) => new Date(Date.UTC(2031, 4, 10, 9, minute));
const email = (id: string, minute: number, keys: string[]) => ({
  id,
  sentAt: at(minute),
  to: "kunde@example.com",
  by: null,
  status: "sent" as const,
  documents: keys.map((key) => ({ key, name: "contract" as const, number: null })),
});
const alone = email("alone", 1, ["contract:r"]);
const both = email("both", 6, ["contract:r", "departure_inspection:i"]);

test("signed again with the report: the contract's own e-mail is not the one of both", () => {
  const documents = [
    { key: "contract:r", finishedAt: at(5) },
    { key: "departure_inspection:i", finishedAt: at(5) },
  ];
  assert.equal(emailOfFinished(documents, [alone]), undefined);
  assert.equal(emailOfFinished(documents, [both, alone])?.id, "both");
});

test("a report signed after the contract went out: the report's e-mail says it", () => {
  const documents = [
    { key: "contract:r", finishedAt: at(0) },
    { key: "departure_inspection:i", finishedAt: at(5) },
  ];
  const report = email("report", 6, ["departure_inspection:i"]);
  assert.equal(emailOfFinished(documents, [report, alone])?.id, "report");
});
