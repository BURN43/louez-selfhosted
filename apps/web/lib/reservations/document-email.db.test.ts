import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { pathToFileURL } from "node:url";

import * as types from "@louez/types";
import { eq } from "drizzle-orm";
import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// The e-mail of a reservation's documents, on a migrated database. What leaves
// the machine stands in: the transport, and the PDFs that are rendered.

interface Mail {
  to: string;
  subject: string;
  html: string;
  attachments: Array<{ filename: string; content: Buffer }>;
}
const mails: Mail[] = [];
const world = { failNext: false, configured: true, pdfBytes: 10 };

const pdf = (label: string) =>
  Buffer.concat([Buffer.from(`%PDF-${label}`), Buffer.alloc(world.pdfBytes)]);

const FAKES: Record<string, object> = {
  "server-only": {},
  "@louez/email": { isEmailConfigured: () => world.configured, sendEmail: async () => undefined },
  "@/lib/email/client": {
    sendEmail: async (mail: Mail) => {
      if (world.failNext) {
        world.failNext = false;
        throw new Error("the provider is down");
      }
      mails.push(mail);
      return { messageId: `m${mails.length}` };
    },
  },
  "./logo": { resolveEmailLogo: async () => ({ url: null, attachments: [] }) },
  "@/lib/pdf/image-utils": { readStoreLogoForPdf: async () => null },
  "@/lib/pdf/generate": {
    generateContract: async () => ({
      fileName: "contract.pdf",
      fileUrl: `data:application/pdf;base64,${pdf("contract").toString("base64")}`,
    }),
  },
  "@/lib/pdf/generate-incident": {
    renderIncidentReportPdf: async () => ({ fileName: "incident.pdf", buffer: pdf("incident") }),
  },
  "@/lib/pdf/generate-inspection": {
    getInspectionReportPdf: async (id: string) => ({
      fileName: `${id}.pdf`,
      buffer: pdf(id),
      locale: "de",
    }),
  },
};

// packages/api is an ES module and @louez/types is not: its names are spelled out for it.
FAKES["@louez/types"] = types;

const KEY = "__louezDocumentEmailFakes";
Reflect.set(globalThis, KEY, FAKES);
const directory = mkdtempSync(join(tmpdir(), "louez-document-email-"));
const fakeUrls = Object.fromEntries(
  Object.keys(FAKES).map((specifier, index) => {
    const path = join(directory, `fake-${index}.cjs`);
    writeFileSync(
      path,
      Object.keys(FAKES[specifier] ?? {})
        .map((name) => `exports.${name} = globalThis.${KEY}[${JSON.stringify(specifier)}].${name};`)
        .join("\n"),
    );
    return [specifier, pathToFileURL(path).href];
  }),
);
after(() => rmSync(directory, { recursive: true }));

Reflect.get(
  nodeModule,
  "registerHooks",
)({
  resolve(
    specifier: string,
    context: unknown,
    next: (specifier: string, context: unknown) => unknown,
  ) {
    const fake = fakeUrls[specifier];
    return fake ? { url: fake, shortCircuit: true } : next(specifier, context);
  },
});

const STORE = "store_documents______";
const OTHER_STORE = "store_other__________";
const USER = "user_documents_______";
const RESERVATION = "res_documents________";
const CUSTOMER = "customer_documents___";
const REPORT = "inspection_departure_";

describe("the e-mail of a reservation's documents", { skip: skipWithoutTestDatabase() }, () => {
  let database: TestDatabase;
  let louez: typeof import("@louez/db");
  let email: typeof import("./document-email");
  let effects: typeof import("./document-email-effects");
  let autoSend: typeof import("@louez/api/services/document-auto-send");
  let counter = 0;

  before(async () => {
    database = await createTestDatabase("document_email");
    louez = await import("@louez/db");
    autoSend = await import("@louez/api/services/document-auto-send");
    email = await import("./document-email");
    effects = await import("./document-email-effects");
    const { db } = louez;
    await db.insert(louez.users).values({ id: USER, name: "Mia", email: "mia@example.com" });
    await db.insert(louez.stores).values([
      { id: STORE, userId: USER, name: "Verleih", slug: "verleih" },
      { id: OTHER_STORE, userId: USER, name: "Other", slug: "other" },
    ]);
    await db.insert(louez.customers).values({
      id: CUSTOMER,
      storeId: STORE,
      email: "kunde@example.com",
      firstName: "Ada",
      lastName: "Muster",
    });
    await db.insert(louez.reservations).values({
      id: RESERVATION,
      storeId: STORE,
      customerId: CUSTOMER,
      number: "2031-0001",
      status: "confirmed",
      locale: "de",
      startDate: new Date("2031-05-10T09:00:00Z"),
      endDate: new Date("2031-05-12T09:00:00Z"),
      subtotalAmount: "10.00",
      depositAmount: "0.00",
      totalAmount: "10.00",
    });
    await db.insert(louez.inspections).values([
      {
        id: REPORT,
        storeId: STORE,
        reservationId: RESERVATION,
        type: "departure",
        status: "signed",
      },
      {
        id: "inspection_return____",
        storeId: STORE,
        reservationId: RESERVATION,
        type: "return",
        status: "draft",
      },
    ]);
  });

  after(async () => {
    await louez?.db.$client.end();
    await database?.drop();
  });

  beforeEach(async () => {
    mails.length = 0;
    Object.assign(world, { failNext: false, configured: true, pdfBytes: 10 });
    await louez.db.delete(louez.emailLogs);
  });

  const CONTRACT = `contract:${RESERVATION}`;
  const DEPARTURE = `departure_inspection:${REPORT}`;
  const request = (patch: Partial<Parameters<typeof email.sendDocumentEmail>[0]> = {}) => ({
    logId: `send_${String(++counter).padStart(16, "0")}`,
    storeId: STORE,
    reservationId: RESERVATION,
    documents: [CONTRACT, DEPARTURE],
    to: "kunde@example.com",
    message: "",
    userId: USER,
    ...patch,
  });
  const read = (storeId = STORE) =>
    email.readReservationDocumentEmails({ storeId, reservationId: RESERVATION });

  test("lists what is finished, never a draft", async () => {
    const found = await read();
    assert.deepEqual(
      found?.documents.map(({ key }) => key),
      [CONTRACT, DEPARTURE],
    );
    assert.equal(found?.to, "kunde@example.com");
  });

  test("sends the chosen PDFs in the customer's language and keeps who, when and to whom", async () => {
    assert.equal(await email.sendDocumentEmail(request()), null);
    const [mail] = mails;
    assert.equal(mail?.subject, "Ihre Unterlagen zur Buchung 2031-0001 - Verleih");
    assert.deepEqual(
      mail?.attachments.map(({ filename }) => filename),
      ["contract.pdf", `${REPORT}.pdf`],
    );
    const sent = (await read())?.sent;
    assert.equal(sent?.length, 1);
    assert.equal(sent?.[0]?.by, "Mia");
    assert.equal(sent?.[0]?.status, "sent");
    assert.deepEqual(
      sent?.[0]?.documents.map(({ name }) => name),
      ["contract", "departure_inspection"],
    );
  });

  test("what the member types is text, never markup", async () => {
    await email.sendDocumentEmail(request({ message: "Gruß <script>alert(1)</script>" }));
    assert.ok(!mails[0]?.html.includes("<script>"));
    assert.ok(mails[0]?.html.includes("&lt;script&gt;"));
  });

  test("the same send pressed twice goes out once", async () => {
    const once = request();
    const results = await Promise.all([
      email.sendDocumentEmail(once),
      email.sendDocumentEmail(once),
    ]);
    assert.equal(mails.length, 1);
    assert.ok(results.includes(null));
    assert.equal(await email.sendDocumentEmail(once), null);
    assert.equal(mails.length, 1);
  });

  test("a refusal of the provider is kept as failed, and can be sent again", async () => {
    const once = request();
    world.failNext = true;
    assert.equal(await email.sendDocumentEmail(once), "failed");
    assert.equal((await read())?.sent[0]?.status, "failed");
    assert.equal(await email.sendDocumentEmail(once), null);
    assert.equal(mails.length, 1);
  });

  test("another store reaches neither the reservation nor its documents", async () => {
    assert.equal(await read(OTHER_STORE), null);
    assert.equal(
      await email.sendDocumentEmail(request({ storeId: OTHER_STORE })),
      "reservation_gone",
    );
    assert.equal(
      await email.sendDocumentEmail(request({ documents: ["invoice:foreign______________"] })),
      "document_gone",
    );
    assert.equal(mails.length, 0);
  });

  test("more than 8 MB is refused, never sent in part", async () => {
    world.pdfBytes = 5 * 1024 * 1024;
    assert.equal(await email.sendDocumentEmail(request()), "too_large");
    assert.equal(mails.length, 0);
  });

  test("without a mailbox it says so and keeps nothing", async () => {
    world.configured = false;
    assert.equal(await email.sendDocumentEmail(request()), "not_configured");
    assert.equal((await read())?.canSend, false);
    assert.equal((await read())?.sent.length, 0);
  });

  const byItself = (patch: object = {}) =>
    effects.createDocumentEmailEffectSenders()["reservation.documentEmail"](
      {
        storeId: STORE,
        reservationId: RESERVATION,
        types: ["contract", "departure_inspection"],
        documentId: null,
        asked: false,
        ...patch,
      },
      {
        effectId: `effect_${String(++counter).padStart(14, "0")}`,
        row: { storeId: STORE, reservationId: RESERVATION, customerId: CUSTOMER },
        signal: new AbortController().signal,
        throwIfAborted: () => undefined,
        assertClaim: async () => undefined,
      },
    );
  const sign = (contract: Date | null, report: Date | null) =>
    louez.db.transaction(async (tx) => {
      await tx.update(louez.reservations).set({ signedAt: contract });
      await tx
        .update(louez.inspections)
        .set({ signedAt: report, status: report ? "signed" : "completed" })
        .where(eq(louez.inspections.id, REPORT));
    });
  const attached = () =>
    mails.map(({ attachments }) => attachments.map(({ filename }) => filename));
  const SIGNED = new Date("2031-05-10T09:00:00Z");

  test("signed together, contract and report go out in one e-mail, once", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), new Date("2026-01-01T09:05:00Z"));
    assert.equal(await byItself(), undefined);
    assert.match(JSON.stringify(await byItself()), /nothing_to_send/);
    assert.deepEqual(attached(), [["contract.pdf", `${REPORT}.pdf`]]);
    assert.equal((await read())?.sent[0]?.by, null);
  });

  test("the contract waits for a report under way, and nothing unsigned goes out", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), null);
    assert.match(JSON.stringify(await byItself()), /waits_for_report/);
    await sign(null, null);
    assert.match(
      JSON.stringify(await byItself({ types: ["departure_inspection"] })),
      /nothing_to_send/,
    );
    assert.equal(mails.length, 0);
  });

  test("a request signed online keeps its contract until the store hands over", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), null);
    const [report] = await louez.db.select().from(louez.inspections);
    await louez.db.delete(louez.inspections);
    await louez.db.update(louez.reservations).set({ status: "pending" });
    assert.match(JSON.stringify(await byItself()), /waits_for_report/);
    await louez.db.update(louez.reservations).set({ status: "confirmed" });
    assert.equal(await byItself(), undefined);
    assert.deepEqual(attached(), [["contract.pdf"]]);
    await louez.db.insert(louez.inspections).values(report!);
  });

  test("picked up with that report unsigned, the contract goes alone", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), null);
    await louez.db.update(louez.reservations).set({ status: "ongoing" });
    assert.equal(await byItself(), undefined);
    await louez.db.update(louez.reservations).set({ status: "confirmed" });
    assert.deepEqual(attached(), [["contract.pdf"]]);
  });

  test("a problem's report is listed, goes out when a member sends it, and never by itself", async () => {
    const id = "incident_____________";
    await louez.db.insert(louez.reservationIncidents).values({
      id,
      storeId: STORE,
      reservationId: RESERVATION,
      reservationItemId: "item_________________",
      kind: "accident",
      itemName: "Anhänger 1",
      occurredAt: SIGNED,
      description: "Delle",
      photos: [],
      rentDecision: "unchanged",
      depositDecision: "unchanged",
    });
    const key = `incident_report:${id}`;
    const listed = (await read())?.documents.find((document) => document.key === key);
    assert.equal(listed?.number, "Anhänger 1");
    await sign(new Date("2026-01-01T09:00:00Z"), new Date("2026-01-01T09:05:00Z"));
    await byItself();
    assert.equal(await email.sendDocumentEmail(request({ documents: [key] })), null);
    await louez.db.delete(louez.reservationIncidents);
    assert.deepEqual(attached(), [["contract.pdf", `${REPORT}.pdf`], ["incident.pdf"]]);
  });

  test("signed again after it was sent, the new version goes out", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), new Date("2026-01-01T09:05:00Z"));
    await byItself();
    await sign(SIGNED, new Date("2026-01-01T09:05:00Z"));
    assert.equal(await byItself(), undefined);
    assert.deepEqual(attached()[1], ["contract.pdf"]);
  });

  test("a type the store turned off stays, unless the member asked for it", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), new Date("2026-01-01T09:05:00Z"));
    await autoSend.setDocumentAutoSend(STORE, { type: "contract", enabled: false });
    assert.match(JSON.stringify(await byItself({ types: ["contract"] })), /turned_off/);
    assert.equal(await byItself({ types: ["contract"], asked: true }), undefined);
    await autoSend.setDocumentAutoSend(STORE, { type: "contract", enabled: true });
    assert.deepEqual(attached(), [["contract.pdf"]]);
  });

  test("an address typed for one e-mail never becomes the customer's", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), new Date("2026-01-01T09:05:00Z"));
    await email.sendDocumentEmail(request({ documents: [CONTRACT], to: "accountant@example.com" }));
    assert.equal(await byItself(), undefined);
    assert.deepEqual(
      mails.map(({ to }) => to),
      ["accountant@example.com", "kunde@example.com"],
    );
  });

  test("without a mailbox nothing is sent by itself, and nothing counts as failed", async () => {
    await sign(new Date("2026-01-01T09:00:00Z"), new Date("2026-01-01T09:05:00Z"));
    world.configured = false;
    assert.match(JSON.stringify(await byItself()), /skipped.*not_configured/);
    assert.equal((await read())?.sent.length, 0);
  });
});
