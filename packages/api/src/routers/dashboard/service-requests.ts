import {
  countServiceRequestsOutput,
  listServiceRequestsInput,
  listServiceRequestsOutput,
  serviceRequestIdInput,
  serviceRequestOutput,
  serviceRequestWriteOutput,
  setServiceRequestNoteInput,
  setServiceRequestStatusInput,
} from "../../contracts/service-requests";
import type { ProcedureScope } from "../../platform/permissions";
import {
  countServiceRequests,
  deleteServiceRequest,
  getServiceRequest,
  listServiceRequests,
  setServiceRequestNote,
  setServiceRequestStatus,
} from "../../services/service-requests";
import { sessionStoreProcedure } from "./session-procedures";

/** What customers asked an offer for. */

const READ: ProcedureScope = { domain: "customers", level: "read" };
const WRITE: ProcedureScope = { domain: "customers", level: "write" };
const OK = { ok: true as const };

const list = sessionStoreProcedure("serviceRequests.list", READ)
  .input(listServiceRequestsInput)
  .output(listServiceRequestsOutput)
  .handler(({ context, input }) => listServiceRequests(context.actor.storeId, input));

const count = sessionStoreProcedure("serviceRequests.count", READ)
  .output(countServiceRequestsOutput)
  .handler(({ context }) => countServiceRequests(context.actor.storeId));

const get = sessionStoreProcedure("serviceRequests.get", READ)
  .input(serviceRequestIdInput)
  .output(serviceRequestOutput)
  .handler(({ context, input }) => getServiceRequest(context.actor.storeId, input.id));

const setStatus = sessionStoreProcedure("serviceRequests.setStatus", WRITE)
  .input(setServiceRequestStatusInput)
  .output(serviceRequestWriteOutput)
  .handler(async ({ context, input }) => {
    await setServiceRequestStatus(context.actor.storeId, input.id, input.status);
    return OK;
  });

const setNote = sessionStoreProcedure("serviceRequests.setNote", WRITE)
  .input(setServiceRequestNoteInput)
  .output(serviceRequestWriteOutput)
  .handler(async ({ context, input }) => {
    await setServiceRequestNote(context.actor.storeId, input.id, input.note);
    return OK;
  });

const remove = sessionStoreProcedure("serviceRequests.delete", { ...WRITE, role: "delete" })
  .input(serviceRequestIdInput)
  .output(serviceRequestWriteOutput)
  .handler(async ({ context, input }) => {
    await deleteServiceRequest(context.ports.storage, context.actor.storeId, input.id);
    return OK;
  });

export const dashboardServiceRequestsRouter = {
  list,
  count,
  get,
  setStatus,
  setNote,
  delete: remove,
};
