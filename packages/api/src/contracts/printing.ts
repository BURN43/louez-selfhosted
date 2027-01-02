import { z } from "zod";

import { apiError } from "../platform/errors";

/** Printing without a dialog, on a computer of the store that runs the print client. */

/**
 * Every document the store prints, in the order the settings list them. A new
 * one is an entry here, its name in the messages (`printing.documents`) and its
 * PDF in apps/web lib/api/printing-port.ts.
 */
export const PRINT_DOCUMENTS = {
  unit_label: "label",
  /** Its cancellation, correction and deposit statement too. */
  invoice: "a4",
  rental_contract: "a4",
  handover_protocol: "a4",
  return_protocol: "a4",
  incident_report: "a4",
} as const satisfies Record<string, "label" | "a4">;
export type PrintDocumentType = keyof typeof PRINT_DOCUMENTS;
export const PRINT_DOCUMENT_TYPES = Object.keys(PRINT_DOCUMENTS) as PrintDocumentType[];
export const A4_DOCUMENT_TYPES = PRINT_DOCUMENT_TYPES.filter(
  (type) => PRINT_DOCUMENTS[type] === "a4",
);
const documentType = z.enum(
  Object.keys(PRINT_DOCUMENTS) as [PrintDocumentType, ...PrintDocumentType[]],
);

/** The labels printers commonly hold, in millimetres; any other size is typed in. */
export const LABEL_SIZES = [
  { width: 100, height: 150 },
  { width: 62, height: 29 },
  { width: 57, height: 32 },
] as const;
const labelSide = z.number().min(20).max(210).multipleOf(0.1);
/** Wide enough for a QR code a phone reads, and the unit's number next to it or below. */
export const labelSize = z.object({ width: labelSide, height: labelSide });
export type LabelSize = z.infer<typeof labelSize>;

const rowId = z.string().min(1).max(21);
const printerName = z.string().min(1).max(200);
const workstationName = z.string().trim().min(1).max(100);

export const MAX_COPIES = 9;
export const printOptions = z.object({
  copies: z.number().int().min(1).max(MAX_COPIES),
  duplex: z.boolean(),
  grayscale: z.boolean(),
  labelSize: labelSize.nullable(),
  mode: z.enum(["driver", "tspl"]),
});
export type PrintOptions = z.infer<typeof printOptions>;

/** A printer of a workstation, as the computer names it. */
export const printerRef = z.object({ workstationId: rowId, name: printerName });
export type PrinterRef = z.infer<typeof printerRef>;

const storePrinter = printerRef.extend({ workstation: z.string(), isOnline: z.boolean() });
export type StorePrinter = z.infer<typeof storePrinter>;
const printRoute = z.object({
  documentType,
  printer: storePrinter,
  /** False once the computer no longer names it. */
  isInstalled: z.boolean(),
  options: printOptions,
});
export type PrintRoute = z.infer<typeof printRoute>;
/** Which printer takes which document, and every printer there is to choose from. */
export const printRoutesOutput = z.object({
  routes: z.array(printRoute),
  printers: z.array(storePrinter),
});

export const workstationsOutput = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    /** `new`: no computer yet. `blocked`: its key was blocked. */
    state: z.enum(["new", "online", "offline", "blocked"]),
    connectedAt: z.date().nullable(),
    lastSeenAt: z.date().nullable(),
    printers: z.array(z.string()),
  }),
);
export type Workstation = z.infer<typeof workstationsOutput>[number];

export const workstationNameInput = z.object({ name: workstationName });
export const workstationInput = z.object({ workstationId: rowId });
export const renameWorkstationInput = z.object({ workstationId: rowId, name: workstationName });
export const workstationCreatedOutput = z.object({ workstationId: z.string() });
export const pairingCodeOutput = z.object({ code: z.string(), expiresAt: z.date() });
export const printWriteOutput = z.object({ ok: z.literal(true) });

/** Where these documents go; `printer: null` leaves them to the browser. */
export const setPrintRouteInput = z.object({
  documentTypes: z.array(documentType).min(1),
  printer: printerRef.nullable(),
});

export const setPrintOptionsInput = z
  .object({ documentType, options: printOptions })
  // An A4 printer would print the label language as pages of signs.
  .refine(
    ({ documentType: type, options: { labelSize: size, mode } }) =>
      PRINT_DOCUMENTS[type] === "label"
        ? size !== null || mode === "driver"
        : !size && mode === "driver",
    { path: ["options"] },
  );
export const printTestInput = z.object({ documentType });

/** As many labels as the page that shows them. */
export const MAX_PRINTED = 300;
export const printInput = z.object({
  documentType,
  /** The units of the labels; for the other documents, the one to print. */
  ids: z.array(rowId).min(1).max(MAX_PRINTED),
  /** Another printer than the one the document goes to. */
  printer: printerRef.optional(),
  /** Other labels than the ones set; null for sheets of A4. */
  labelSize: labelSize.nullable().optional(),
});

export const printJobInput = z.object({ jobId: rowId });
export const printJobCreatedOutput = z.object({ jobId: z.string() });
/**
 * `printed` means handed to the printer's queue: no computer knows more.
 * `expired` was never taken; `unknown` was taken, and the computer went silent.
 */
export const printJobOutput = z.object({
  status: z.enum(["waiting", "printing", "printed", "failed", "expired", "unknown"]),
  printer: z.string(),
  workstation: z.string(),
  isOnline: z.boolean(),
  error: z.string().nullable(),
});
export type PrintJobState = z.infer<typeof printJobOutput>;

// ── What the print client sends ─────────────────────────────────────────────

/** Read without case, spaces or dashes: it is typed by hand. */
export const connectWorkstationInput = z.object({
  code: z
    .string()
    .max(40)
    .transform((code) => code.toUpperCase().replace(/[^A-Z0-9]/g, "")),
});

export const pollPrintJobsInput = z.object({
  printers: z
    .array(z.object({ name: printerName, dpi: z.number().int().min(72).max(4800) }))
    .max(50),
  /** How the last job went; sent again until the store has heard it. */
  done: z
    .object({
      id: rowId,
      error: z
        .string()
        .transform((error) => error.slice(0, 300))
        .nullable(),
    })
    .nullish(),
});
export type PollPrintJobsInput = z.infer<typeof pollPrintJobsInput>;

export const printingErrors = {
  workstationNotFound: () =>
    apiError("NOT_FOUND", "PRINT_WORKSTATION_NOT_FOUND", {
      message: "This store has no such workstation.",
      i18nKey: "errors.notFound",
    }),
  printerNotFound: () =>
    apiError("NOT_FOUND", "PRINTER_NOT_FOUND", {
      message: "This store has no such printer.",
      i18nKey: "errors.printerNotFound",
    }),
  noPrinter: () =>
    apiError("CONFLICT", "PRINTER_NOT_CHOSEN", {
      message: "The store uses no printer for this.",
      i18nKey: "errors.printerNotChosen",
    }),
  jobNotFound: () =>
    apiError("NOT_FOUND", "PRINT_JOB_NOT_FOUND", {
      message: "This store has no such print job.",
      i18nKey: "errors.notFound",
    }),
  documentNotFound: () =>
    apiError("NOT_FOUND", "PRINT_DOCUMENT_NOT_FOUND", {
      message: "The store has no such document to print.",
      i18nKey: "errors.notFound",
    }),
  documentInvalid: () =>
    apiError("BAD_REQUEST", "PRINT_DOCUMENT_INVALID", {
      message: "Only a PDF of 8 MB at most can be printed.",
      i18nKey: "errors.printDocumentInvalid",
    }),
};
