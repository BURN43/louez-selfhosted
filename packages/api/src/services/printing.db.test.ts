import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, beforeEach, describe, mock, test } from "node:test";

import { createTestDatabase, skipWithoutTestDatabase, type TestDatabase } from "@louez/db/testing";

// tsx loads these packages as CommonJS, whose `export *` names ESM cannot see.
const require = createRequire(import.meta.url);
for (const name of ["@louez/types", "@louez/utils", "@louez/validations"]) {
  const namedExports: Record<string, unknown> = require(name);
  mock.module(name, { namedExports });
}

process.env.AUTH_SECRET ??= "printing-test-secret";

const OWNER = "print_owner_00000001";
const STORE = "print_store_a_000001";
const OTHER = "print_store_b_000001";
const PDF = Buffer.from("%PDF-1.7 test");
const MINUTE = 60_000;
const NOW = new Date("2030-06-01T09:00:00Z");
const later = (ms: number) => new Date(NOW.getTime() + ms);

describe(
  "printing on the store's own printer (database)",
  {
    skip: skipWithoutTestDatabase(),
  },
  () => {
    let database: TestDatabase;
    let louezDb: typeof import("@louez/db");
    let printing: typeof import("./printing");

    before(async () => {
      database = await createTestDatabase("api_printing");
      louezDb = await import("@louez/db");
      printing = await import("./printing");
      await louezDb.db.insert(louezDb.users).values({ id: OWNER, email: "owner@print.test" });
      await louezDb.db.insert(louezDb.stores).values([
        { id: STORE, userId: OWNER, name: "A", slug: "print-a" },
        { id: OTHER, userId: OWNER, name: "B", slug: "print-b" },
      ]);
    });
    beforeEach(async () => {
      await louezDb.db.delete(louezDb.printWorkstations);
    });
    after(async () => {
      await louezDb?.db.$client.end();
      await database?.drop();
    });

    const typed = (code: string) => code.replace("-", "");
    const errorCode = (code: string) => (error: { data?: { code?: string } }) =>
      error.data?.code === code;

    const INSTALLED = [
      { name: "QL", dpi: 300 },
      { name: "Laser", dpi: 600 },
    ];
    const connect = async (storeId = STORE, now = new Date()) => {
      const { workstationId } = await printing.createWorkstation(storeId, "Office");
      const { code } = await printing.createPairingCode(storeId, workstationId, now);
      const connected = await printing.connectWorkstation(typed(code), now);
      assert.ok(connected);
      await printing.pollPrintJobs(connected.key, { printers: INSTALLED }, now);
      return { key: connected.key, workstationId };
    };
    /** A connected computer whose printer "QL" takes the store's labels. */
    const connectWithLabels = async (storeId = STORE) => {
      const workstation = await connect(storeId);
      const { workstationId } = workstation;
      await printing.setPrintRoute(storeId, ["unit_label"], { workstationId, name: "QL" });
      return workstation;
    };
    const send = async (storeId = STORE, pdf = PDF) =>
      printing.sendToPrinter(
        storeId,
        await printing.resolvePrint(storeId, { documentType: "unit_label" }),
        { title: "Labels", pdf },
      );
    const poll = (key: string, now?: Date, done?: { id: string; error: string | null }) =>
      printing.pollPrintJobs(key, { printers: INSTALLED, done }, now);

    test("a code connects one computer, once, even when two use it together", async () => {
      const { workstationId } = await printing.createWorkstation(STORE, "Office");
      const { code, expiresAt } = await printing.createPairingCode(STORE, workstationId, NOW);
      assert.match(code, /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
      assert.deepEqual(expiresAt, later(10 * MINUTE));
      const attempts = await Promise.all(
        [1, 2, 3].map(() => printing.connectWorkstation(typed(code), NOW)),
      );
      assert.equal(attempts.filter(Boolean).length, 1);
      assert.equal(await printing.connectWorkstation(typed(code), NOW), null);
      const rows = await louezDb.db.select().from(louezDb.printWorkstations);
      const connected = attempts.find(Boolean);
      assert.equal(connected?.name, "Office");
      assert.ok(!JSON.stringify(rows).includes(connected?.key ?? ""), "the key is not stored");
    });

    test("a code is over after ten minutes, and when a new one is asked for", async () => {
      const { workstationId } = await printing.createWorkstation(STORE, "Office");
      const first = await printing.createPairingCode(STORE, workstationId, NOW);
      const tooLate = later(10 * MINUTE + 1000);
      assert.equal(await printing.connectWorkstation(typed(first.code), tooLate), null);
      await printing.createPairingCode(STORE, workstationId, NOW);
      assert.equal(await printing.connectWorkstation(typed(first.code), NOW), null);
    });

    test("a job is taken once, whatever asks at the same moment", async () => {
      const { key } = await connectWithLabels();
      const { jobId } = await send();
      const answers = await Promise.all(Array.from({ length: 8 }, () => poll(key)));
      const jobs = answers.flatMap((answer) => answer?.job ?? []);
      assert.equal(jobs.length, 1);
      assert.equal(jobs[0].id, jobId);
      assert.equal(jobs[0].printer, "QL");
      assert.deepEqual(Buffer.from(jobs[0].pdf), PDF);
      const [row] = await louezDb.db.select().from(louezDb.printJobs);
      assert.equal(row.pdf, null, "the document does not stay");

      assert.equal((await printing.getPrintJob(STORE, jobId)).status, "printing");
      await poll(key, undefined, { id: jobId, error: null });
      assert.equal((await printing.getPrintJob(STORE, jobId)).status, "printed");
      // The same news sent again, or other news, changes nothing any more.
      await poll(key, undefined, { id: jobId, error: "print_failed" });
      assert.equal((await printing.getPrintJob(STORE, jobId)).status, "printed");
    });

    test("a failure comes back with its reason", async () => {
      const { key } = await connectWithLabels();
      const { jobId } = await send();
      await poll(key);
      await poll(key, undefined, { id: jobId, error: "printer_missing" });
      const job = await printing.getPrintJob(STORE, jobId);
      assert.deepEqual([job.status, job.error], ["failed", "printer_missing"]);
    });

    test("a store reaches its own workstations, printers and jobs only", async () => {
      const mine = await connectWithLabels(STORE);
      const theirs = await connectWithLabels(OTHER);
      const { jobId } = await send(OTHER);

      assert.equal((await poll(mine.key))?.job, null);
      await poll(mine.key, undefined, { id: jobId, error: "print_failed" });
      assert.equal((await printing.getPrintJob(OTHER, jobId)).status, "waiting");
      await assert.rejects(printing.getPrintJob(STORE, jobId), errorCode("PRINT_JOB_NOT_FOUND"));
      const { workstationId } = theirs;
      for (const attempt of [
        () => printing.blockWorkstation(STORE, workstationId),
        () => printing.removeWorkstation(STORE, workstationId),
        () => printing.renameWorkstation(STORE, workstationId, "Mine"),
        () => printing.createPairingCode(STORE, workstationId),
      ]) {
        await assert.rejects(attempt(), errorCode("PRINT_WORKSTATION_NOT_FOUND"));
      }
      const printer = { workstationId, name: "QL" };
      for (const attempt of [
        () => printing.setPrintRoute(STORE, ["invoice"], printer),
        () => printing.resolvePrint(STORE, { documentType: "invoice", printer }),
      ]) {
        await assert.rejects(attempt(), errorCode("PRINTER_NOT_FOUND"));
      }
      assert.equal((await poll(theirs.key))?.job?.id, jobId);
    });

    test("only a printer the computer named, and only a PDF", async () => {
      const { workstationId } = await connect();
      const printer = { workstationId, name: "/etc/passwd" };
      await assert.rejects(
        printing.setPrintRoute(STORE, ["unit_label"], printer),
        errorCode("PRINTER_NOT_FOUND"),
      );
      await assert.rejects(send(), errorCode("PRINTER_NOT_CHOSEN"));
      await printing.setPrintRoute(STORE, ["unit_label"], { workstationId, name: "QL" });
      for (const pdf of [Buffer.from("#!/bin/sh"), Buffer.concat([PDF, Buffer.alloc(8 << 20)])]) {
        await assert.rejects(send(STORE, pdf), errorCode("PRINT_DOCUMENT_INVALID"));
      }
    });

    test("each document goes where it is set to, the way it is set", async () => {
      const { workstationId } = await connectWithLabels();
      const laser = { workstationId, name: "Laser" };
      await printing.setPrintRoute(STORE, ["invoice", "rental_contract"], laser);
      const contract = { copies: 2, duplex: true, grayscale: true, labelSize: null };
      await printing.setPrintOptions(STORE, "rental_contract", { ...contract, mode: "driver" });
      const resolve = (input: Parameters<typeof printing.resolvePrint>[1]) =>
        printing.resolvePrint(STORE, input);

      const target = await resolve({ documentType: "rental_contract" });
      assert.deepEqual(target, { ...laser, dpi: 600, options: { ...contract, mode: "driver" } });
      assert.equal((await resolve({ documentType: "invoice" })).options.copies, 1);

      // The label language stays with the printer it was set for, and with labels.
      const label = {
        copies: 1,
        duplex: false,
        grayscale: false,
        labelSize: { width: 57, height: 32 },
      };
      await printing.setPrintOptions(STORE, "unit_label", { ...label, mode: "tspl" });
      const documentType = "unit_label";
      assert.equal((await resolve({ documentType })).options.mode, "tspl");
      const elsewhere = await resolve({ documentType, printer: laser });
      assert.deepEqual(elsewhere.options, { ...label, mode: "driver" });
      assert.equal((await resolve({ documentType, labelSize: null })).options.mode, "driver");
      await printing.setPrintRoute(STORE, [documentType], laser);
      assert.deepEqual((await resolve({ documentType })).options, { ...label, mode: "driver" });

      await printing.setPrintRoute(STORE, ["rental_contract"], null);
      await assert.rejects(
        resolve({ documentType: "rental_contract" }),
        errorCode("PRINTER_NOT_CHOSEN"),
      );
      // Without a route, a printer named still prints.
      assert.equal(
        (await resolve({ documentType: "rental_contract", printer: laser })).name,
        "Laser",
      );
    });

    test("a blocked key stops at once; the printers stay for the next computer", async () => {
      const { key, workstationId } = await connectWithLabels();
      const { jobId } = await send();
      await printing.blockWorkstation(STORE, workstationId);
      assert.equal(await poll(key), null);
      await assert.rejects(printing.getPrintJob(STORE, jobId), errorCode("PRINT_JOB_NOT_FOUND"));
      const [blocked] = await printing.listWorkstations(STORE);
      assert.equal(blocked.state, "blocked");
      assert.equal((await printing.getPrintRoutes(STORE)).routes.length, 1);

      const { code } = await printing.createPairingCode(STORE, workstationId);
      const next = await printing.connectWorkstation(typed(code));
      assert.ok(next && next.key !== key);
      assert.equal((await printing.listWorkstations(STORE))[0].state, "online");
      // Connecting again replaces the key: the computer before stops.
      const again = await printing.createPairingCode(STORE, workstationId);
      assert.ok(await poll(next.key), "until the new code is used, the old key works");
      await printing.connectWorkstation(typed(again.code));
      assert.equal(await poll(next.key), null);
    });

    test("a job nobody took expires and is never printed, its document is dropped", async () => {
      const { key } = await connectWithLabels();
      const { jobId } = await send();
      const late = new Date(Date.now() + 11 * MINUTE);
      assert.equal((await printing.getPrintJob(STORE, jobId, late)).status, "expired");
      assert.equal((await poll(key, late))?.job, null);
      const [row] = await louezDb.db.select().from(louezDb.printJobs);
      assert.equal(row.pdf, null);
    });

    test("a computer that goes silent is offline, and its job's end is unknown", async () => {
      const { key } = await connectWithLabels();
      const { jobId } = await send();
      await poll(key);
      const silent = new Date(Date.now() + 4 * MINUTE);
      const job = await printing.getPrintJob(STORE, jobId, silent);
      assert.deepEqual([job.status, job.isOnline], ["unknown", false]);
      assert.equal((await poll(key, silent))?.job, null, "it is not printed a second time");
    });

    test("the label language is for label printers only", async () => {
      const { setPrintOptionsInput } = await import("../contracts/printing");
      const options = { copies: 1, duplex: false, grayscale: false, mode: "tspl" };
      const size = { width: 62, height: 29 };
      const isValid = (documentType: string, labelSize: typeof size | null) =>
        setPrintOptionsInput.safeParse({ documentType, options: { ...options, labelSize } })
          .success;
      assert.equal(isValid("unit_label", size), true);
      assert.equal(isValid("unit_label", null), false);
      assert.equal(isValid("invoice", null), false);
      assert.equal(isValid("invoice", size), false);
    });
  },
);
