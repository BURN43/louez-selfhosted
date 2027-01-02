import {
  createIncidentInput,
  createIncidentOutput,
  releaseIncidentInput,
  releaseIncidentOutput,
  updateIncidentInput,
  updateIncidentOutput,
} from "../../contracts/incidents";
import type { ProcedureScope } from "../../platform/permissions";
import {
  createIncident,
  releaseIncident,
  updateIncident,
} from "../../services/reservation-incidents";
import { productActor } from "./product-context";
import { sessionStoreProcedure } from "./session-procedures";

/** The problems a reservation had with its items: reported, completed, closed, the item released. */

const WRITE: ProcedureScope = { domain: "reservations", level: "write" };

const create = sessionStoreProcedure("incidents.create", WRITE)
  .input(createIncidentInput)
  .output(createIncidentOutput)
  .handler(({ context, input }) =>
    createIncident(productActor(context), context.ports.storage, input),
  );

const update = sessionStoreProcedure("incidents.update", WRITE)
  .input(updateIncidentInput)
  .output(updateIncidentOutput)
  .handler(async ({ context, input }) => {
    await updateIncident(context.actor.storeId, input);
    return { ok: true as const };
  });

const release = sessionStoreProcedure("incidents.release", WRITE)
  .input(releaseIncidentInput)
  .output(releaseIncidentOutput)
  .handler(async ({ context, input }) => {
    await releaseIncident(productActor(context), input.incidentId);
    return { ok: true as const };
  });

export const dashboardIncidentsRouter = { create, update, release };
