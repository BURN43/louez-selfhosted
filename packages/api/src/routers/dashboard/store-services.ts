import {
  createServiceInput,
  listServicesOutput,
  reorderServicesInput,
  serviceInput,
  serviceSavedOutput,
  serviceWriteOutput,
  setServiceActiveInput,
  setServiceAreaInput,
  updateServiceInput,
} from "../../contracts/store-services";
import type { ProcedureScope } from "../../platform/permissions";
import {
  createService,
  deleteService,
  listServices,
  reorderServices,
  setServiceActive,
  setServiceArea,
  updateService,
} from "../../services/store-services";
import { sessionStoreProcedure } from "./session-procedures";

/** What the store offers besides its rentals. */

const WRITE: ProcedureScope = { domain: "products", level: "write" };
const OK = { ok: true as const };

const list = sessionStoreProcedure("storeServices.list", { domain: "products", level: "read" })
  .output(listServicesOutput)
  .handler(({ context }) => listServices(context.actor.storeId));

const create = sessionStoreProcedure("storeServices.create", WRITE)
  .input(createServiceInput)
  .output(serviceSavedOutput)
  .handler(({ context, input }) => createService(context.actor.storeId, input));

const update = sessionStoreProcedure("storeServices.update", WRITE)
  .input(updateServiceInput)
  .output(serviceSavedOutput)
  .handler(({ context, input }) => updateService(context.actor.storeId, input));

const setActive = sessionStoreProcedure("storeServices.setActive", WRITE)
  .input(setServiceActiveInput)
  .output(serviceWriteOutput)
  .handler(async ({ context, input }) => {
    await setServiceActive(context.actor.storeId, input.id, input.isActive);
    return OK;
  });

const reorder = sessionStoreProcedure("storeServices.reorder", WRITE)
  .input(reorderServicesInput)
  .output(serviceWriteOutput)
  .handler(async ({ context, input }) => {
    await reorderServices(context.actor.storeId, input.ids);
    return OK;
  });

const setArea = sessionStoreProcedure("storeServices.setArea", WRITE)
  .input(setServiceAreaInput)
  .output(serviceWriteOutput)
  .handler(async ({ context, input }) => {
    await setServiceArea(context.actor.storeId, input.serviceArea);
    return OK;
  });

const remove = sessionStoreProcedure("storeServices.delete", { ...WRITE, role: "delete" })
  .input(serviceInput)
  .output(serviceWriteOutput)
  .handler(async ({ context, input }) => {
    await deleteService(context.actor.storeId, input.id);
    return OK;
  });

export const dashboardStoreServicesRouter = {
  list,
  create,
  update,
  setActive,
  reorder,
  setArea,
  delete: remove,
};
