import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AUTO_SENT_DOCUMENT_TYPES,
  PRINT_DOCUMENTS,
  RESERVATION_DOCUMENT_TYPES,
  printOfDocument,
} from "@louez/types";

// Stores keep these names: their printers, and what they send by itself.
test("the one list keeps the names stores already saved", () => {
  assert.deepEqual(Object.keys(PRINT_DOCUMENTS).sort(), [
    "handover_protocol",
    "incident_report",
    "invoice",
    "rental_contract",
    "return_protocol",
    "unit_label",
  ]);
  assert.deepEqual(AUTO_SENT_DOCUMENT_TYPES, [
    "contract",
    "departure_inspection",
    "return_inspection",
    "invoice",
  ]);
  assert.deepEqual(RESERVATION_DOCUMENT_TYPES, [
    ...AUTO_SENT_DOCUMENT_TYPES,
    "deposit_statement",
    "incident_report",
  ]);
});

test("the deposit statement comes out of the invoices' printer", () => {
  assert.deepEqual(printOfDocument("deposit_statement:abc"), {
    documentType: "invoice",
    id: "abc",
  });
});
