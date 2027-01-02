import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { unzipSync } from "fflate";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// The accountant's files: the journal's period, its signs and its VAT rates, and the PDFs as
// they were issued, for the store that asks and no other.

const STORE = "ie_store_000000000001";
const OTHER_STORE = "ie_store_000000000002";
const JANUARY = { startDate: "2027-01-01", endDate: "2027-01-31" };

describe("invoice exports (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let exports: typeof import("./queries");
  let archive: typeof import("./invoices");

  const addInvoice = async (input: {
    id: string;
    number: string;
    issueDate: string;
    storeId?: string;
    cancels?: string;
    kind?: "complementary";
    isTest?: boolean;
  }) => {
    const { db } = louezDb;
    const storeId = input.storeId ?? STORE;
    await db.insert(louezDb.reservations).values({
      id: `r_${input.id}`,
      storeId,
      customerId: "ie_customer_000000001",
      number: `B-${input.number}`,
      status: "completed",
      startDate: new Date("2027-01-04T08:00:00Z"),
      endDate: new Date("2027-01-05T08:00:00Z"),
      subtotalAmount: "226.00",
      depositAmount: "0.00",
      totalAmount: "226.00",
      isTest: input.isTest ?? false,
    });
    await db.insert(louezDb.documents).values({
      id: `d_${input.id}`,
      reservationId: `r_${input.id}`,
      type: "invoice",
      number: input.number,
      fileName: `${input.number}.pdf`,
      fileUrl: `data:application/pdf;base64,${Buffer.from(`%PDF ${input.number}`).toString("base64")}`,
    });
    await db.insert(louezDb.invoices).values({
      id: input.id,
      storeId,
      reservationId: `r_${input.id}`,
      customerId: "ie_customer_000000001",
      type: input.cancels ? "credit_note" : "invoice",
      kind: input.kind ?? (input.cancels ? "credit_note" : "initial"),
      number: input.number,
      issueDate: input.issueDate,
      currency: "EUR",
      sellerSnapshot: {} as never,
      buyerSnapshot: {
        customerType: "business",
        companyName: "=Bau; GmbH",
        firstName: "Erika",
        lastName: "Beispiel",
      } as never,
      lines: [],
      vatBreakdown: [
        { taxRate: "7.00", taxableAmount: "100.00", taxAmount: "7.00", exemptionReason: null },
        { taxRate: "19.00", taxableAmount: "100.00", taxAmount: "19.00", exemptionReason: null },
      ],
      totalExclTax: "200.00",
      totalTax: "26.00",
      totalInclTax: "226.00",
      en16931Snapshot: {
        format: "factur-x-en16931",
        xml: "<x/>",
        german: { servicePeriod: { start: "2027-01-04", end: "2027-01-05" } },
      },
      documentId: `d_${input.id}`,
      precedingInvoiceId: input.cancels ?? null,
      processingRule: "b2b",
    });
  };

  before(async () => {
    database = await createTestDatabase("invoice_exports");
    louezDb = await import("@louez/db");
    exports = await import("./queries");
    archive = await import("./invoices");
    await addInvoice({ id: "ie_1", number: "RE-2026-0009", issueDate: "2026-12-31" });
    await addInvoice({
      id: "ie_2",
      number: "ST-2027-0001",
      issueDate: "2027-01-01",
      cancels: "ie_1",
    });
    await addInvoice({ id: "ie_3", number: "RE-2027-0001", issueDate: "2027-01-31" });
    await addInvoice({ id: "ie_4", number: "RE-2027-0002", issueDate: "2027-02-01" });
    await addInvoice({
      id: "ie_5",
      number: "RE-2027-0001",
      issueDate: "2027-01-05",
      storeId: OTHER_STORE,
    });
    await addInvoice({ id: "ie_6", number: "TEST-1", issueDate: "2027-01-05", isTest: true });
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  test("the journal has a line per VAT rate, cancellations negative with the number they cancel", async () => {
    const { headers, rows } = await exports.queryExportData(STORE, {
      type: "invoices",
      format: "csv",
      days: JANUARY,
      german: true,
    });
    const column = (name: string) => rows.map((row) => row[headers.indexOf(name)]);
    assert.deepEqual(column("Rechnungsnummer"), [
      "ST-2027-0001",
      "ST-2027-0001",
      "RE-2027-0001",
      "RE-2027-0001",
    ]);
    assert.deepEqual(column("Art").slice(1, 3), ["Stornorechnung", "Rechnung"]);
    assert.deepEqual(column("Storno/Korrektur zu"), ["RE-2026-0009", "RE-2026-0009", "", ""]);
    assert.deepEqual(column("USt-Satz %"), ["7.00", "19.00", "7.00", "19.00"]);
    assert.deepEqual(column("USt"), ["-7.00", "-19.00", "7.00", "19.00"]);
    assert.deepEqual(column("Brutto"), ["-107.00", "-119.00", "107.00", "119.00"]);
  });

  test("the journal names corrections and later charges", async () => {
    const march = { issueDate: "2027-03-02", kind: "complementary" as const };
    await addInvoice({ ...march, id: "ie_7", number: "RE-2027-0003" });
    await addInvoice({ ...march, id: "ie_8", number: "ST-2027-0002", cancels: "ie_3" });
    const { headers, rows } = await exports.queryExportData(STORE, {
      type: "invoices",
      format: "csv",
      days: { startDate: "2027-03-01", endDate: "2027-03-31" },
      german: true,
    });
    const pick = ["Art", "Storno/Korrektur zu", "Brutto"].map((name) => headers.indexOf(name));
    assert.deepEqual(
      rows.filter((_row, index) => index % 2 === 0).map((row) => pick.map((i) => row[i])),
      [
        ["Nachberechnung", "", "107.00"],
        ["Rechnungskorrektur", "RE-2027-0001", "-107.00"],
      ],
    );
  });

  test("a payment names the invoice that states it", async () => {
    const { db, payments, invoicePayments } = louezDb;
    const createdAt = new Date("2027-01-31T09:00:00Z");
    for (const id of ["ie_pay_1", "ie_pay_2"]) {
      await db.insert(payments).values({
        id,
        reservationId: "r_ie_3",
        amount: "10.00",
        type: "rental",
        method: "cash",
        status: "completed",
        createdAt,
      });
    }
    await db
      .insert(invoicePayments)
      .values({ id: "ie_link", invoiceId: "ie_3", paymentId: "ie_pay_1" });
    const { json } = await exports.queryExportData(STORE, { type: "payments", format: "json" });
    assert.deepEqual(Object.fromEntries(json.map((row) => [row.paymentId, row.invoiceNumbers])), {
      ie_pay_1: "RE-2027-0001",
      ie_pay_2: null,
    });
  });

  test("the archive holds the period's PDFs as they were issued", async () => {
    const stream = await archive.createInvoiceArchive(STORE, JANUARY);
    assert.ok(stream);
    const files = unzipSync(new Uint8Array(await new Response(stream).arrayBuffer()));
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(files).map(([name, bytes]) => [name, Buffer.from(bytes).toString()]),
      ),
      {
        "ST-2027-0001.pdf": "%PDF ST-2027-0001",
        "RE-2027-0001.pdf": "%PDF RE-2027-0001",
      },
    );
    assert.equal(
      await archive.createInvoiceArchive(STORE, { startDate: "2025-01-01", endDate: "2025-01-31" }),
      null,
    );
  });
});
