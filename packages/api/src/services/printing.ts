import { createHash, randomBytes, randomInt } from "node:crypto";

import { db, printJobs, printRoutes, printWorkstations } from "@louez/db";
import { and, asc, eq, gt, inArray, isNotNull, lte } from "drizzle-orm";

import {
  LABEL_SIZES,
  type PollPrintJobsInput,
  PRINT_DOCUMENTS,
  type PrintDocumentType,
  type PrinterRef,
  type PrintOptions,
  printingErrors,
} from "../contracts/printing";

/**
 * The print client, a small program on a computer of the store, asks every few
 * seconds whether there is something to print: the store never reaches into the
 * office. Its key opens these jobs and nothing else.
 */

const PAIRING_CODE_MS = 10 * 60_000;
/** No letter or digit that reads as another. 31^8, tried within ten minutes: out of reach. */
const PAIRING_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const PAIRING_CODE_LENGTH = 8;

/** A job nobody took is not printed hours later, when nobody waits for it. */
export const PRINT_JOB_TTL_MS = 10 * 60_000;
/** After that long without news, a job that was taken is said to be unknown. */
const PRINT_JOB_SILENCE_MS = 3 * 60_000;
const PRINT_JOB_RETENTION_MS = 30 * 86_400_000;
const MAX_PDF_BYTES = 8 * 1024 * 1024;

/** The client asks every 3 seconds, and its visit is written down every 20. */
const SEEN_EVERY_MS = 20_000;
const ONLINE_MS = 60_000;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const ago = (ms: number, now: Date) => new Date(now.getTime() - ms);
const isOnline = (lastSeenAt: Date | null, now: Date) =>
  lastSeenAt !== null && lastSeenAt > ago(ONLINE_MS, now);
const affectedRows = (result: unknown) => (result as [{ affectedRows: number }])[0].affectedRows;

// ── Workstations ────────────────────────────────────────────────────────────

const ofStore = (storeId: string, workstationId: string) =>
  and(eq(printWorkstations.id, workstationId), eq(printWorkstations.storeId, storeId));

export async function createWorkstation(storeId: string, name: string) {
  const [{ id: workstationId }] = await db
    .insert(printWorkstations)
    .values({ storeId, name, installedPrinters: [] })
    .$returningId();
  return { workstationId };
}

const updateWorkstation = async (
  storeId: string,
  workstationId: string,
  values: Partial<typeof printWorkstations.$inferInsert>,
) => {
  const result = await db
    .update(printWorkstations)
    .set(values)
    .where(ofStore(storeId, workstationId));
  if (affectedRows(result) === 0) throw printingErrors.workstationNotFound();
};

export const renameWorkstation = (storeId: string, workstationId: string, name: string) =>
  updateWorkstation(storeId, workstationId, { name });

/**
 * The code that connects a computer to this workstation, or another one in its
 * place: its printers stay as they were set. A new code replaces the last one.
 */
export async function createPairingCode(storeId: string, workstationId: string, now = new Date()) {
  const code = Array.from(
    { length: PAIRING_CODE_LENGTH },
    () => PAIRING_ALPHABET[randomInt(PAIRING_ALPHABET.length)],
  ).join("");
  // The column keeps whole seconds.
  const expiresAt = new Date(Math.floor((now.getTime() + PAIRING_CODE_MS) / 1000) * 1000);
  await updateWorkstation(storeId, workstationId, {
    codeHash: sha256(code),
    codeExpiresAt: expiresAt,
  });
  return { code: `${code.slice(0, 4)}-${code.slice(4)}`, expiresAt };
}

/**
 * Uses the code up and gives the computer its key, or null for a code that is
 * wrong, used or over. The key of a computer connected before stops working.
 */
export async function connectWorkstation(
  code: string,
  now = new Date(),
): Promise<{ key: string; name: string } | null> {
  const key = `lzp_${randomBytes(32).toString("base64url")}`;
  const codeHash = sha256(code);
  const [workstation] = await db
    .select({ id: printWorkstations.id, name: printWorkstations.name })
    .from(printWorkstations)
    .where(eq(printWorkstations.codeHash, codeHash));
  if (!workstation) return null;
  const used = await db
    .update(printWorkstations)
    .set({
      codeHash: null,
      codeExpiresAt: null,
      keyHash: sha256(key),
      connectedAt: now,
      lastSeenAt: now,
    })
    .where(and(eq(printWorkstations.codeHash, codeHash), gt(printWorkstations.codeExpiresAt, now)));
  return affectedRows(used) === 1 ? { key, name: workstation.name } : null;
}

/** Its key stops working at once and nothing waits for it; its printers stay set for a new one. */
export async function blockWorkstation(storeId: string, workstationId: string) {
  await updateWorkstation(storeId, workstationId, {
    keyHash: null,
    codeHash: null,
    codeExpiresAt: null,
    lastSeenAt: null,
  });
  await db
    .delete(printJobs)
    .where(and(eq(printJobs.workstationId, workstationId), eq(printJobs.status, "waiting")));
}

export async function removeWorkstation(storeId: string, workstationId: string) {
  const result = await db.delete(printWorkstations).where(ofStore(storeId, workstationId));
  if (affectedRows(result) === 0) throw printingErrors.workstationNotFound();
}

const workstationsOf = (storeId: string) =>
  db
    .select()
    .from(printWorkstations)
    .where(eq(printWorkstations.storeId, storeId))
    .orderBy(asc(printWorkstations.createdAt), asc(printWorkstations.id));
type WorkstationRow = typeof printWorkstations.$inferSelect;

export async function listWorkstations(storeId: string, now = new Date()) {
  const stateOf = ({ keyHash, connectedAt, lastSeenAt }: WorkstationRow) => {
    if (!connectedAt) return "new" as const;
    if (!keyHash) return "blocked" as const;
    return isOnline(lastSeenAt, now) ? ("online" as const) : ("offline" as const);
  };
  return (await workstationsOf(storeId)).map((workstation) => ({
    id: workstation.id,
    name: workstation.name,
    state: stateOf(workstation),
    connectedAt: workstation.connectedAt,
    lastSeenAt: workstation.lastSeenAt,
    printers: workstation.installedPrinters.map(({ name }) => name),
  }));
}

// ── Which printer takes which document ──────────────────────────────────────

const usualOptions = (documentType: PrintDocumentType): PrintOptions => ({
  copies: 1,
  duplex: false,
  grayscale: false,
  labelSize: PRINT_DOCUMENTS[documentType] === "label" ? LABEL_SIZES[0] : null,
  mode: "driver",
});

const isKnownType = (type: string): type is PrintDocumentType => type in PRINT_DOCUMENTS;

export async function getPrintRoutes(storeId: string, now = new Date()) {
  const [workstations, rows] = await Promise.all([
    workstationsOf(storeId),
    db.select().from(printRoutes).where(eq(printRoutes.storeId, storeId)),
  ]);
  const printerOf = (workstation: WorkstationRow, name: string) => ({
    workstationId: workstation.id,
    workstation: workstation.name,
    name,
    isOnline: isOnline(workstation.lastSeenAt, now),
  });
  return {
    printers: workstations
      .filter(({ keyHash }) => keyHash !== null)
      .flatMap((workstation) =>
        workstation.installedPrinters.map(({ name }) => printerOf(workstation, name)),
      ),
    routes: rows.flatMap(({ documentType, workstationId, printer, options }) => {
      const workstation = workstations.find(({ id }) => id === workstationId);
      if (!workstation || !isKnownType(documentType)) return [];
      return {
        documentType,
        printer: printerOf(workstation, printer),
        isInstalled: workstation.installedPrinters.some(({ name }) => name === printer),
        options,
      };
    }),
  };
}

/** The printer, when one of the store's computers has named it, with its resolution. */
async function installedPrinter(storeId: string, { workstationId, name }: PrinterRef) {
  const [workstation] = await db
    .select({ installedPrinters: printWorkstations.installedPrinters })
    .from(printWorkstations)
    .where(ofStore(storeId, workstationId));
  const printer = workstation?.installedPrinters.find((installed) => installed.name === name);
  if (!printer) throw printingErrors.printerNotFound();
  return { workstationId, name, dpi: printer.dpi };
}

/** Another printer for these documents; how they print stays, but for the label language. */
export async function setPrintRoute(
  storeId: string,
  documentTypes: PrintDocumentType[],
  printer: PrinterRef | null,
) {
  if (!printer) {
    await db
      .delete(printRoutes)
      .where(
        and(eq(printRoutes.storeId, storeId), inArray(printRoutes.documentType, documentTypes)),
      );
    return;
  }
  const { workstationId, name } = await installedPrinter(storeId, printer);
  const { routes } = await getPrintRoutes(storeId);
  for (const documentType of documentTypes) {
    const current = routes.find((route) => route.documentType === documentType)?.options;
    const values = {
      workstationId,
      printer: name,
      options: { ...(current ?? usualOptions(documentType)), mode: "driver" as const },
    };
    await db
      .insert(printRoutes)
      .values({ storeId, documentType, ...values })
      .onDuplicateKeyUpdate({ set: values });
  }
}

export async function setPrintOptions(
  storeId: string,
  documentType: PrintDocumentType,
  options: PrintOptions,
) {
  await db
    .update(printRoutes)
    .set({ options })
    .where(and(eq(printRoutes.storeId, storeId), eq(printRoutes.documentType, documentType)));
}

/**
 * Where and how one document prints: as set for its type, or on the printer
 * named. The label language only ever reaches the printer it was set for.
 */
export async function resolvePrint(
  storeId: string,
  {
    documentType,
    printer,
    labelSize,
  }: {
    documentType: PrintDocumentType;
    printer?: PrinterRef;
    labelSize?: PrintOptions["labelSize"];
  },
) {
  const { routes } = await getPrintRoutes(storeId);
  const route = routes.find((candidate) => candidate.documentType === documentType);
  const chosen = printer ?? route?.printer;
  if (!chosen) throw printingErrors.noPrinter();
  const target = await installedPrinter(storeId, chosen);
  const isRouted =
    route?.printer.workstationId === target.workstationId && route.printer.name === target.name;
  const options = { ...(route?.options ?? usualOptions(documentType)) };
  if (labelSize !== undefined && PRINT_DOCUMENTS[documentType] === "label") {
    options.labelSize = labelSize;
  }
  if (!isRouted || !options.labelSize) options.mode = "driver";
  return { ...target, options };
}
export type PrintTarget = Awaited<ReturnType<typeof resolvePrint>>;

// ── Jobs ────────────────────────────────────────────────────────────────────

/** Sends a PDF the server itself made to one of the store's printers. */
export async function sendToPrinter(
  storeId: string,
  { workstationId, name, options }: Pick<PrintTarget, "workstationId" | "name" | "options">,
  { title, pdf }: { title: string; pdf: Buffer },
): Promise<{ jobId: string }> {
  if (pdf.length > MAX_PDF_BYTES || pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw printingErrors.documentInvalid();
  }
  const [{ id: jobId }] = await db
    .insert(printJobs)
    .values({
      storeId,
      workstationId,
      printer: name,
      options,
      title: title.slice(0, 100),
      pdf,
      createdAt: new Date(),
    })
    .$returningId();
  return { jobId };
}

export async function getPrintJob(storeId: string, jobId: string, now = new Date()) {
  const [job] = await db
    .select({
      status: printJobs.status,
      printer: printJobs.printer,
      error: printJobs.error,
      createdAt: printJobs.createdAt,
      takenAt: printJobs.takenAt,
      workstation: printWorkstations.name,
      lastSeenAt: printWorkstations.lastSeenAt,
    })
    .from(printJobs)
    .innerJoin(printWorkstations, eq(printWorkstations.id, printJobs.workstationId))
    .where(and(eq(printJobs.id, jobId), eq(printJobs.storeId, storeId)));
  if (!job) throw printingErrors.jobNotFound();
  const isExpired = job.status === "waiting" && job.createdAt <= ago(PRINT_JOB_TTL_MS, now);
  const isSilent =
    job.status === "printing" &&
    job.takenAt !== null &&
    job.takenAt <= ago(PRINT_JOB_SILENCE_MS, now);
  return {
    status: isExpired ? ("expired" as const) : isSilent ? ("unknown" as const) : job.status,
    printer: job.printer,
    workstation: job.workstation,
    isOnline: isOnline(job.lastSeenAt, now),
    error: job.error,
  };
}

// ── What the print client calls ─────────────────────────────────────────────

/**
 * One visit of a computer: it names its printers, says how the last job went and
 * leaves with the next one. Null for a key that was never given or was blocked.
 */
export async function pollPrintJobs(
  key: string,
  { printers: installedPrinters, done }: PollPrintJobsInput,
  now = new Date(),
) {
  const [workstation] = await db
    .select()
    .from(printWorkstations)
    .where(eq(printWorkstations.keyHash, sha256(key)));
  if (!workstation) return null;

  const listOf = (list: PollPrintJobsInput["printers"]) =>
    JSON.stringify(list.map(({ name, dpi }) => [name, dpi]));
  const isNews = listOf(installedPrinters) !== listOf(workstation.installedPrinters);
  if (isNews || !workstation.lastSeenAt || workstation.lastSeenAt <= ago(SEEN_EVERY_MS, now)) {
    await db
      .update(printWorkstations)
      .set({ installedPrinters, lastSeenAt: now })
      .where(eq(printWorkstations.id, workstation.id));
    await dropOldJobs(workstation.storeId, now);
  }

  if (done) {
    await db
      .update(printJobs)
      .set({ status: done.error === null ? "printed" : "failed", error: done.error })
      .where(
        and(
          eq(printJobs.id, done.id),
          eq(printJobs.workstationId, workstation.id),
          eq(printJobs.status, "printing"),
        ),
      );
  }

  const [next] = await db
    .select({
      id: printJobs.id,
      options: printJobs.options,
      printer: printJobs.printer,
      title: printJobs.title,
      pdf: printJobs.pdf,
    })
    .from(printJobs)
    .where(
      and(
        eq(printJobs.workstationId, workstation.id),
        eq(printJobs.status, "waiting"),
        gt(printJobs.createdAt, ago(PRINT_JOB_TTL_MS, now)),
      ),
    )
    .orderBy(asc(printJobs.createdAt), asc(printJobs.id))
    .limit(1);
  if (!next?.pdf) return { job: null };

  // Taken by one call only, whatever asks at the same moment: nothing prints twice.
  const taken = await db
    .update(printJobs)
    .set({ status: "printing", takenAt: now, pdf: null })
    .where(and(eq(printJobs.id, next.id), eq(printJobs.status, "waiting")));
  return { job: affectedRows(taken) === 1 ? { ...next, pdf: next.pdf } : null };
}

/** Invoices and contracts hold customers' data: none stays longer than it has to. */
async function dropOldJobs(storeId: string, now: Date) {
  await db
    .update(printJobs)
    .set({ pdf: null })
    .where(
      and(
        eq(printJobs.storeId, storeId),
        isNotNull(printJobs.pdf),
        lte(printJobs.createdAt, ago(PRINT_JOB_TTL_MS, now)),
      ),
    );
  await db
    .delete(printJobs)
    .where(
      and(
        eq(printJobs.storeId, storeId),
        lte(printJobs.createdAt, ago(PRINT_JOB_RETENTION_MS, now)),
      ),
    );
}
