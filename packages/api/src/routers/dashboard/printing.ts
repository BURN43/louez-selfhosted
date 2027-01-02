import {
  pairingCodeOutput,
  printingErrors,
  printInput,
  printJobCreatedOutput,
  printJobInput,
  printJobOutput,
  printRoutesOutput,
  printTestInput,
  printWriteOutput,
  renameWorkstationInput,
  setPrintOptionsInput,
  setPrintRouteInput,
  workstationCreatedOutput,
  workstationInput,
  workstationNameInput,
  workstationsOutput,
} from "../../contracts/printing";
import type { ProcedureScope } from "../../platform/permissions";
import {
  blockWorkstation,
  createPairingCode,
  createWorkstation,
  getPrintJob,
  getPrintRoutes,
  listWorkstations,
  removeWorkstation,
  renameWorkstation,
  resolvePrint,
  sendToPrinter,
  setPrintOptions,
  setPrintRoute,
} from "../../services/printing";
import { requirePort, sessionStoreProcedure } from "./session-procedures";

/** The store's workstations, which printer takes which document, and what is sent there. */

const SETTINGS: ProcedureScope = { domain: "settings", level: "write", role: "manage_settings" };
const OK = { ok: true as const };

const workstations = sessionStoreProcedure("printing.workstations", {
  domain: "settings",
  level: "read",
  role: "manage_settings",
})
  .output(workstationsOutput)
  .handler(({ context }) => listWorkstations(context.actor.storeId));

const create = sessionStoreProcedure("printing.createWorkstation", SETTINGS)
  .input(workstationNameInput)
  .output(workstationCreatedOutput)
  .handler(({ context, input }) => createWorkstation(context.actor.storeId, input.name));

const rename = sessionStoreProcedure("printing.renameWorkstation", SETTINGS)
  .input(renameWorkstationInput)
  .output(printWriteOutput)
  .handler(async ({ context, input }) => {
    await renameWorkstation(context.actor.storeId, input.workstationId, input.name);
    return OK;
  });

const pairingCode = sessionStoreProcedure("printing.createPairingCode", SETTINGS)
  .meta({ secretOutput: true })
  .input(workstationInput)
  .output(pairingCodeOutput)
  .handler(({ context, input }) => createPairingCode(context.actor.storeId, input.workstationId));

const block = sessionStoreProcedure("printing.blockWorkstation", SETTINGS)
  .input(workstationInput)
  .output(printWriteOutput)
  .handler(async ({ context, input }) => {
    await blockWorkstation(context.actor.storeId, input.workstationId);
    return OK;
  });

const remove = sessionStoreProcedure("printing.removeWorkstation", SETTINGS)
  .input(workstationInput)
  .output(printWriteOutput)
  .handler(async ({ context, input }) => {
    await removeWorkstation(context.actor.storeId, input.workstationId);
    return OK;
  });

const setRoute = sessionStoreProcedure("printing.setRoute", SETTINGS)
  .input(setPrintRouteInput)
  .output(printWriteOutput)
  .handler(async ({ context, input }) => {
    await setPrintRoute(context.actor.storeId, input.documentTypes, input.printer);
    return OK;
  });

const setOptions = sessionStoreProcedure("printing.setOptions", SETTINGS)
  .input(setPrintOptionsInput)
  .output(printWriteOutput)
  .handler(async ({ context, input }) => {
    await setPrintOptions(context.actor.storeId, input.documentType, input.options);
    return OK;
  });

const printTest = sessionStoreProcedure("printing.printTest", SETTINGS)
  .input(printTestInput)
  .output(printJobCreatedOutput)
  .handler(async ({ context, input }) => {
    const { storeId } = context.actor;
    const target = await resolvePrint(storeId, input);
    const test = await requirePort(context.ports.printing).test(target);
    return sendToPrinter(storeId, target, test);
  });

const routes = sessionStoreProcedure("printing.routes", { domain: "reservations", level: "read" })
  .output(printRoutesOutput)
  .handler(({ context }) => getPrintRoutes(context.actor.storeId));

/** Every member reads the store's documents; those who may change things print them. */
const print = sessionStoreProcedure("printing.print", { domain: "reservations", level: "write" })
  .input(printInput)
  .output(printJobCreatedOutput)
  .handler(async ({ context, input }) => {
    const { storeId } = context.actor;
    const target = await resolvePrint(storeId, input);
    const document = await requirePort(context.ports.printing).document({
      storeId,
      documentType: input.documentType,
      ids: input.ids,
      target,
    });
    if (!document) throw printingErrors.documentNotFound();
    return sendToPrinter(storeId, target, document);
  });

const job = sessionStoreProcedure("printing.job", { domain: "reservations", level: "read" })
  .input(printJobInput)
  .output(printJobOutput)
  .handler(({ context, input }) => getPrintJob(context.actor.storeId, input.jobId));

export const dashboardPrintingRouter = {
  workstations,
  createWorkstation: create,
  renameWorkstation: rename,
  createPairingCode: pairingCode,
  blockWorkstation: block,
  removeWorkstation: remove,
  routes,
  setRoute,
  setOptions,
  printTest,
  print,
  job,
};
