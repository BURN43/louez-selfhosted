import assert from "node:assert/strict";
import { after, before, describe, mock, test } from "node:test";

import { eq } from "drizzle-orm";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

import { apiErrorCode } from "@/lib/orpc/errors";

// German invoices in the database: their numbers under concurrent clicks, one standing invoice
// per reservation, the cancellation, the store boundary, and the number series' settings.

const STORE = "gi_store_000000000001";
const OTHER_STORE = "gi_store_000000000002";
const CUSTOMER = "gi_customer_000000001";

mock.module("@/lib/evlog", {
  namedExports: { log: { info: () => {}, warn: () => {}, error: () => {} } },
});
// The contract and the reports are only listed here.
mock.module("@/lib/pdf/generate", { namedExports: { generateContract: async () => null } });
mock.module("@/lib/pdf/generate-inspection", {
  namedExports: { getInspectionReportPdf: async () => null },
});
// No logo in the test store, and no storage to read one from.
mock.module("@/lib/pdf/image-utils", {
  namedExports: { readStoreLogoForPdf: async () => null },
});

describe("German invoices (database)", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louezDb: typeof import("@louez/db");
  let service: typeof import("./german-service");
  let numbering: typeof import("./german-numbering");
  let eligibility: typeof import("./eligibility");
  const year = new Date().getUTCFullYear();

  const addReservation = async (id: string, status = "confirmed") => {
    const { db } = louezDb;
    await db.insert(louezDb.reservations).values({
      id,
      storeId: STORE,
      customerId: CUSTOMER,
      number: id,
      status: status as "confirmed",
      startDate: new Date("2027-01-12T08:00:00Z"),
      // Past midnight in Berlin: the store's day counts, not the server's.
      endDate: new Date("2027-01-13T23:30:00Z"),
      subtotalAmount: "119.00",
      depositAmount: "50.00",
      totalAmount: "119.00",
      subtotalExclTax: "100.00",
      taxAmount: "19.00",
      currency: "EUR",
    });
    await db.insert(louezDb.reservationItems).values({
      id: `i_${id}`.slice(0, 21),
      reservationId: id,
      quantity: 1,
      unitPrice: "119.00",
      depositPerUnit: "50.00",
      totalPrice: "119.00",
      taxRate: "19.00",
      taxAmount: "19.00",
      priceExclTax: "100.00",
      totalExclTax: "100.00",
      productSnapshot: { name: "Anhänger", description: null, images: [] },
    });
    return id;
  };

  const readInvoice = async (id: string) => {
    const invoice = await louezDb.db.query.invoices.findFirst({
      where: eq(louezDb.invoices.id, id),
    });
    assert.ok(invoice);
    return invoice;
  };

  before(async () => {
    database = await createTestDatabase("german_invoices");
    louezDb = await import("@louez/db");
    service = await import("./german-service");
    numbering = await import("./german-numbering");
    eligibility = await import("./eligibility");
    const { db } = louezDb;
    const settings = {
      reservationMode: "request" as const,
      advanceNoticeMinutes: 0,
      country: "DE",
      currency: "EUR",
      timezone: "Europe/Berlin",
      tax: { enabled: true, displayMode: "inclusive" as const, defaultRate: 19 },
    };
    await db.insert(louezDb.stores).values([
      { id: STORE, userId: "owner", name: "Verleih", slug: "verleih", settings },
      { id: OTHER_STORE, userId: "owner", name: "Andere", slug: "andere", settings },
    ]);
    await db.insert(louezDb.storeLegalProfiles).values({
      storeId: STORE,
      legalName: "Beispiel Vermietung",
      legalForm: "Einzelunternehmen",
      companyNumber: "",
      vatNumber: "DE123456789",
      registeredAddress: "Musterstraße 1",
      registeredPostalCode: "12345",
      registeredCity: "Musterstadt",
      country: "DE",
      // Whatever the electronic invoicing switch says, no payment is invoiced on its own.
      invoicingEnabled: true,
    });
    await db.insert(louezDb.customers).values({
      id: CUSTOMER,
      storeId: STORE,
      email: "erika@example.test",
      firstName: "Erika",
      lastName: "Beispiel",
      address: "Beispielweg 2",
      postalCode: "54321",
      city: "Beispielort",
    });
  });

  after(async () => {
    await louezDb?.db.$client.end();
    await database?.drop();
  });

  test("clicks at the same time give one invoice per reservation, and numbers without a gap", async () => {
    const ids = await Promise.all(
      ["gi_res_a_000000000001", "gi_res_b_000000000001", "gi_res_c_000000000001"].map((id) =>
        addReservation(id),
      ),
    );
    const results = await Promise.allSettled(
      [...ids, ...ids].map((id) => service.issueGermanInvoice(STORE, id)),
    );
    const numbers = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value.number] : [],
    );
    assert.deepEqual(
      numbers.sort(),
      [1, 2, 3].map((n) => `RE-${year}-000${n}`),
    );
    for (const result of results) {
      if (result.status === "rejected") {
        assert.equal(apiErrorCode(result.reason), "INVOICE_NOT_READY");
      }
    }
  });

  test("an invoice holds the PDF with its XML, the store's days and the payments it states", async () => {
    const id = await addReservation("gi_res_d_000000000001", "ongoing");
    const { db, payments, documents, invoicePayments } = louezDb;
    await db.insert(payments).values([
      {
        id: "gi_payment_0000000001",
        reservationId: id,
        amount: "60.00",
        type: "rental",
        method: "transfer",
        status: "completed",
        paidAt: new Date("2027-01-11T10:00:00Z"),
      },
      {
        id: "gi_payment_0000000002",
        reservationId: id,
        amount: "10.00",
        type: "rental",
        method: "transfer",
        status: "completed",
        refundOfPaymentId: "gi_payment_0000000001",
      },
      {
        id: "gi_payment_0000000003",
        reservationId: id,
        amount: "50.00",
        type: "deposit",
        method: "cash",
        status: "completed",
      },
    ]);
    const draft = await service.getGermanInvoiceDraft(STORE, id);
    assert.deepEqual(draft.problems, []);
    assert.equal(draft.draft?.amountPaid, "50.00");

    const { invoiceId, number } = await service.issueGermanInvoice(STORE, id);
    const invoice = await readInvoice(invoiceId);
    assert.equal(invoice.totalInclTax, "119.00");
    const details = invoice.en16931Snapshot.german as { servicePeriod: unknown; amountDue: string };
    assert.deepEqual(details.servicePeriod, { start: "2027-01-12", end: "2027-01-14" });
    assert.equal(details.amountDue, "69.00");

    const [document] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, invoice.documentId));
    assert.equal(document.fileName, `Rechnung-${number}.pdf`);
    const pdf = Buffer.from(document.fileUrl.split(",")[1], "base64");
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    const links = await db
      .select({ paymentId: invoicePayments.paymentId })
      .from(invoicePayments)
      .where(eq(invoicePayments.invoiceId, invoiceId));
    assert.deepEqual(links, [{ paymentId: "gi_payment_0000000001" }]);
    // The automatic invoice per payment stays off in Germany.
    assert.deepEqual(
      await eligibility.getPaymentInvoiceGenerationEligibility("gi_payment_0000000001"),
      { enabled: false, reason: "invoicing_disabled" },
    );
  });

  test("a cancellation has its own number, leaves the invoice as it was, and frees the reservation", async () => {
    const id = await addReservation("gi_res_e_000000000001");
    const { invoiceId, number } = await service.issueGermanInvoice(STORE, id);
    const before = await readInvoice(invoiceId);
    // What changed since is not read again: the cancellation repeats the invoice.
    await louezDb.db
      .update(louezDb.reservations)
      .set({ totalAmount: "238.00" })
      .where(eq(louezDb.reservations.id, id));

    const results = await Promise.allSettled([
      service.cancelGermanInvoice(STORE, invoiceId),
      service.cancelGermanInvoice(STORE, invoiceId),
    ]);
    const done = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const refused = results.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
    assert.equal(done.length, 1);
    assert.equal(done[0].number, `ST-${year}-0001`);
    assert.equal(apiErrorCode(refused[0]), "INVOICE_ALREADY_CANCELLED");

    const cancellation = await readInvoice(done[0].invoiceId);
    assert.equal(cancellation.precedingInvoiceId, invoiceId);
    assert.equal(cancellation.totalInclTax, "119.00");
    assert.match(String(cancellation.en16931Snapshot.xml), new RegExp(`>${number}<`));
    assert.deepEqual(await readInvoice(invoiceId), before);
    await assert.rejects(
      service.cancelGermanInvoice(STORE, cancellation.id),
      (error) => apiErrorCode(error) === "INVOICE_ALREADY_CANCELLED",
    );

    await louezDb.db
      .update(louezDb.reservations)
      .set({ totalAmount: "119.00" })
      .where(eq(louezDb.reservations.id, id));
    const next = await service.issueGermanInvoice(STORE, id);
    assert.notEqual(next.number, number);
  });

  test("a payment is held by its invoice, and can be cancelled once that invoice is", async () => {
    await import("@louez/mcp/testing/cjs-named-exports");
    const { cancelPayment } = await import("@louez/api/services/payment-records");
    const id = await addReservation("gi_res_p_000000000001");
    const paymentId = "gi_payment_0000000009";
    await louezDb.db.insert(louezDb.payments).values({
      id: paymentId,
      reservationId: id,
      amount: "60.00",
      type: "rental",
      method: "cash",
      status: "completed",
    });
    const cancel = () =>
      cancelPayment(
        {
          storeId: STORE,
          storeSettings: null,
          userId: null,
          credential: null,
          confirm: async () => null,
          dispatchEffects: async () => {},
        } as Parameters<typeof cancelPayment>[0],
        { paymentId, reason: "Typing error" },
      );
    const { invoiceId } = await service.issueGermanInvoice(STORE, id);
    await assert.rejects(cancel(), (error) => apiErrorCode(error) === "PAYMENT_INVOICED");
    await service.cancelGermanInvoice(STORE, invoiceId);
    await cancel();
    const payment = await louezDb.db.query.payments.findFirst({
      where: eq(louezDb.payments.id, paymentId),
    });
    assert.ok(payment?.cancelledAt);
  });

  test("corrections at the same time never take off more than the invoice, and hold its payment", async () => {
    await import("@louez/mcp/testing/cjs-named-exports");
    const { cancelPayment } = await import("@louez/api/services/payment-records");
    const id = await addReservation("gi_res_k_000000000001");
    const paymentId = "gi_payment_0000000010";
    await louezDb.db.insert(louezDb.payments).values({
      id: paymentId,
      reservationId: id,
      amount: "60.00",
      type: "rental",
      method: "cash",
      status: "completed",
    });
    const { invoiceId } = await service.issueGermanInvoice(STORE, id);
    const correct = () =>
      service.correctGermanInvoice(STORE, invoiceId, { reason: "Defekt", discount: "70.00" });
    const results = await Promise.allSettled([correct(), correct()]);
    const done = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const refused = results.flatMap((r) => (r.status === "rejected" ? [r.reason] : []));
    assert.equal(done.length, 1);
    assert.equal(apiErrorCode(refused[0]), "INVOICE_CORRECTION_AMOUNT");
    const correction = await readInvoice(done[0].invoiceId);
    assert.deepEqual(
      [correction.type, correction.kind, correction.totalInclTax, correction.precedingInvoiceId],
      ["credit_note", "complementary", "70.00", invoiceId],
    );
    // Still standing: no second invoice, no payment let go.
    assert.deepEqual((await service.getGermanInvoiceDraft(STORE, id)).problems, [
      "alreadyInvoiced",
    ]);
    const cancel = () =>
      cancelPayment(
        {
          storeId: STORE,
          storeSettings: null,
          userId: null,
          credential: null,
          confirm: async () => null,
          dispatchEffects: async () => {},
        } as Parameters<typeof cancelPayment>[0],
        { paymentId, reason: "Typing error" },
      );
    await assert.rejects(cancel(), (error) => apiErrorCode(error) === "PAYMENT_INVOICED");
    await assert.rejects(
      service.cancelGermanInvoice(STORE, correction.id),
      (error) => apiErrorCode(error) === "INVOICE_ALREADY_CANCELLED",
    );
    await assert.rejects(
      service.correctGermanInvoice(OTHER_STORE, invoiceId, { reason: "x", discount: "1.00" }),
      (error) => apiErrorCode(error) === "INVOICE_NOT_FOUND",
    );

    const cancellation = await readInvoice(
      (await service.cancelGermanInvoice(STORE, invoiceId)).invoiceId,
    );
    assert.equal(cancellation.totalInclTax, "49.00");
    await cancel();
  });

  test("a later charge takes the added line once, keeps it from the deposit, and gives that back when cancelled", async () => {
    const id = await addReservation("gi_res_n_000000000001", "completed");
    const { db, payments, reservationItems, reservations } = louezDb;
    await db.insert(payments).values({
      id: "gi_payment_0000000011",
      reservationId: id,
      amount: "50.00",
      type: "deposit",
      method: "cash",
      status: "completed",
    });
    const input = {
      compensation: false,
      itemIds: [],
      deductionIds: [],
      charges: [],
      useDeposit: true,
    };
    const charges = [{ description: "Reinigung", quantity: 1, unitPrice: "35.70" }];
    assert.deepEqual(
      (await service.previewGermanSupplement(STORE, id, { ...input, charges })).problems,
      ["invoiceMissing"],
    );
    const main = await service.issueGermanInvoice(STORE, id);
    assert.deepEqual((await service.getGermanSupplementDraft(STORE, id)).newItems, []);

    const itemId = "gi_item_late_00000001";
    await db.insert(reservationItems).values({
      id: itemId,
      reservationId: id,
      quantity: 1,
      unitPrice: "11.90",
      depositPerUnit: "0.00",
      totalPrice: "11.90",
      taxRate: "19.00",
      taxAmount: "1.90",
      priceExclTax: "10.00",
      totalExclTax: "10.00",
      isCustomItem: true,
      productSnapshot: { name: "Verspätung", description: null, images: [] },
    });
    await db
      .update(reservations)
      .set({
        totalAmount: "130.90",
        subtotalAmount: "130.90",
        subtotalExclTax: "110.00",
        taxAmount: "20.90",
      })
      .where(eq(reservations.id, id));
    const draft = await service.getGermanSupplementDraft(STORE, id);
    assert.deepEqual(draft.newItems, [{ id: itemId, description: "Verspätung", total: "11.90" }]);
    assert.equal(draft.depositHeld, "50.00");

    const full = { ...input, itemIds: [itemId], charges };
    const results = await Promise.allSettled([
      service.issueGermanSupplement(STORE, id, full),
      service.issueGermanSupplement(STORE, id, full),
    ]);
    const done = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    assert.equal(done.length, 1);
    const charge = await readInvoice(done[0].invoiceId);
    assert.deepEqual(
      [charge.type, charge.kind, charge.totalInclTax],
      ["invoice", "complementary", "47.60"],
    );
    const readDeposit = async () => (await service.getGermanSupplementDraft(STORE, id)).depositHeld;
    assert.equal(await readDeposit(), "2.40");
    const statement = await service.renderGermanDepositStatement(STORE, id);
    assert.equal(statement?.pdf.subarray(0, 5).toString(), "%PDF-");

    // The booking's invoice, made anew, leaves out what the later charge holds.
    await service.cancelGermanInvoice(STORE, main.invoiceId);
    assert.equal((await service.getGermanInvoiceDraft(STORE, id)).draft?.totalInclTax, "119.00");
    await service.cancelGermanInvoice(STORE, charge.id);
    assert.equal(await readDeposit(), "50.00");
    assert.equal((await service.getGermanInvoiceDraft(STORE, id)).draft?.totalInclTax, "130.90");
  });

  test("what the return report keeps is charged once, by kind, and open again when cancelled", async () => {
    const id = await addReservation("gi_report_res_0000001", "completed");
    const { db, inspections, payments } = louezDb;
    const { readDepositKeeping } = await import("@louez/api/services/deposit-deductions");
    await db.insert(payments).values({
      id: "gi_payment_0000000021",
      reservationId: id,
      amount: "50.00",
      type: "deposit",
      method: "cash",
      status: "completed",
    });
    const keeping = async () => (await readDepositKeeping([id])).get(id);
    await db.insert(inspections).values({
      id: "gi_report_00000000001",
      storeId: STORE,
      reservationId: id,
      type: "return",
      status: "draft",
      depositDeductions: {
        deposit: "50.00",
        isCollected: true,
        deductions: [
          { label: "Reinigung", amount: "23.80", kind: "service" },
          { label: "Kratzer", amount: "60.00", kind: "damage" },
        ],
      },
    });
    assert.equal(await keeping(), undefined, "an unfinished report keeps nothing");
    await db
      .update(inspections)
      .set({ status: "completed" })
      .where(eq(inspections.reservationId, id));
    assert.equal((await keeping())?.kept, 83.8);

    await service.issueGermanInvoice(STORE, id);
    const { deductions } = await service.getGermanSupplementDraft(STORE, id);
    const [cleaning, scratch] = deductions;
    assert.deepEqual([cleaning?.kind, scratch?.kind], ["service", "damage"]);
    const chargeOf = (deduction: typeof cleaning) => ({
      compensation: deduction!.kind === "damage",
      itemIds: [],
      deductionIds: [deduction!.id],
      charges: [{ description: deduction!.label, quantity: 1, unitPrice: deduction!.amount }],
      useDeposit: true,
    });
    const charged = await service.issueGermanSupplement(STORE, id, chargeOf(cleaning));
    const first = await readInvoice(charged.invoiceId);
    assert.deepEqual([first.totalTax, first.totalInclTax], ["3.80", "23.80"]);
    await assert.rejects(
      service.issueGermanSupplement(STORE, id, chargeOf(cleaning)),
      (error) => apiErrorCode(error) === "INVOICE_NOT_READY",
    );
    // 23.80 taken from the deposit, 60.00 still to charge.
    assert.equal((await keeping())?.kept, 83.8);

    const damage = await service.issueGermanSupplement(STORE, id, chargeOf(scratch));
    const second = await readInvoice(damage.invoiceId);
    assert.deepEqual([second.totalTax, second.totalInclTax], ["0.00", "60.00"]);
    // The deposit held 50.00: 26.20 of it were left for the damage.
    assert.deepEqual(await keeping(), { open: [], kept: 50 });
    const draft = await service.getGermanSupplementDraft(STORE, id);
    assert.deepEqual([draft.deductions, draft.depositHeld], [[], "0.00"]);

    await service.cancelGermanInvoice(STORE, damage.invoiceId);
    assert.deepEqual(
      (await keeping())?.open.map(({ label }) => label),
      ["Kratzer"],
    );
    assert.equal((await keeping())?.kept, 83.8);
  });

  test("another store reaches neither the reservation nor the invoice", async () => {
    const id = await addReservation("gi_res_f_000000000001");
    await assert.rejects(
      service.getGermanInvoiceDraft(OTHER_STORE, id),
      (error) => apiErrorCode(error) === "INVOICING_DISABLED",
    );
    await assert.rejects(
      service.issueGermanInvoice(OTHER_STORE, id),
      (error) => apiErrorCode(error) === "INVOICING_DISABLED",
    );
    const { invoiceId } = await service.issueGermanInvoice(STORE, id);
    await assert.rejects(
      service.cancelGermanInvoice(OTHER_STORE, invoiceId),
      (error) => apiErrorCode(error) === "INVOICE_NOT_FOUND",
    );
  });

  test("the invoice goes to the customer when asked; the rest is listed by name, to send by hand", async () => {
    await import("@louez/mcp/testing/cjs-named-exports");
    const { listReservationDocuments, readReservationDocument } =
      await import("@/lib/reservations/reservation-documents");
    const { apiEffects, db, payments } = louezDb;
    const queuedFor = (reservationId: string) =>
      db
        .select({ payload: apiEffects.payload })
        .from(apiEffects)
        .where(eq(apiEffects.reservationId, reservationId));

    const quiet = await addReservation("gi_res_s_000000000001");
    await service.issueGermanInvoice(STORE, quiet, false);
    assert.deepEqual(await queuedFor(quiet), []);

    const id = await addReservation("gi_res_t_000000000001");
    const issued = await service.issueGermanInvoice(STORE, id, true);
    await service.correctGermanInvoice(STORE, issued.invoiceId, {
      reason: "Kratzer",
      discount: "10.00",
    });
    await service.cancelGermanInvoice(STORE, issued.invoiceId);
    const queued = await queuedFor(id);
    assert.deepEqual(
      queued.map(({ payload }) => payload),
      [
        {
          storeId: STORE,
          reservationId: id,
          types: ["invoice"],
          documentId: issued.invoiceId,
          asked: true,
        },
      ],
    );

    const scope = { storeId: STORE, reservationId: id };
    const names = async () =>
      (await listReservationDocuments(scope)).map(({ name }) => name).sort();
    const issuedNames = ["cancellation", "contract", "correction", "invoice"];
    assert.deepEqual(await names(), issuedNames);
    await db.insert(payments).values({
      id: "gi_pay_s_000000000001",
      reservationId: id,
      amount: "50.00",
      type: "deposit",
      method: "cash",
      status: "completed",
      currency: "EUR",
      paidAt: new Date("2027-01-12T08:00:00Z"),
    });
    assert.deepEqual(await names(), [...issuedNames, "deposit_statement"].sort());
    const statement = (await listReservationDocuments(scope)).at(-1);
    assert.ok(statement);
    assert.equal(statement.finishedAt, null);
    const file = await readReservationDocument(scope, statement, "de");
    assert.equal(file?.pdf.subarray(0, 5).toString(), "%PDF-");
  });

  test("a refused invoice uses no number", async () => {
    const before = await numbering.getGermanNumbering(STORE);
    const id = await addReservation("gi_res_g_000000000001", "quote");
    await assert.rejects(
      service.issueGermanInvoice(STORE, id),
      (error) => apiErrorCode(error) === "INVOICE_NOT_READY",
    );
    assert.deepEqual(await numbering.getGermanNumbering(STORE), before);
  });

  test("the series' prefix and next number are set by the store, and only go up", async () => {
    const current = await numbering.getGermanNumbering(STORE);
    assert.equal(current.invoicePrefix, "RE");
    const change = {
      storeId: STORE,
      invoicePrefix: "RG",
      cancellationPrefix: "ST",
      nextInvoiceNumber: 100,
      nextCancellationNumber: current.nextCancellationNumber,
    };
    await assert.rejects(
      numbering.updateGermanNumbering({ ...change, nextInvoiceNumber: 1 }),
      (error) => apiErrorCode(error) === "INVOICE_NUMBER_TAKEN",
    );
    await assert.rejects(
      numbering.updateGermanNumbering({ ...change, cancellationPrefix: "RG" }),
      (error) => apiErrorCode(error) === "INVOICE_PREFIX_TAKEN",
    );
    // `RE-…` already names invoices: a cancellation may not take it.
    await assert.rejects(
      numbering.updateGermanNumbering({ ...change, cancellationPrefix: "RE" }),
      (error) => apiErrorCode(error) === "INVOICE_PREFIX_TAKEN",
    );
    assert.equal((await numbering.updateGermanNumbering(change)).nextInvoiceNumber, 100);
    const id = await addReservation("gi_res_h_000000000001");
    assert.equal((await service.issueGermanInvoice(STORE, id)).number, `RG-${year}-0100`);
  });
});
