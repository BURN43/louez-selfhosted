import { createIncidentSchema, updateIncidentSchema } from "@louez/validations";
import { z } from "zod";

import { apiError } from "../platform/errors";

/** A problem with a rented item, as the dashboard records it on the reservation. */

export const createIncidentInput = createIncidentSchema;
export const createIncidentOutput = z.object({ incidentId: z.string() });

export const updateIncidentInput = updateIncidentSchema;
export const updateIncidentOutput = z.object({ ok: z.literal(true) });

/** The item is back in the offer. */
export const releaseIncidentInput = z.object({ incidentId: z.string().min(1).max(21) });
export const releaseIncidentOutput = z.object({ ok: z.literal(true) });

export const incidentErrors = {
  notFound: (id: string) =>
    apiError("NOT_FOUND", "INCIDENT_NOT_FOUND", {
      message: `The reservation has no such problem report: ${id}.`,
      i18nKey: "errors.notFound",
      details: { id },
    }),
  itemNotFound: (id: string) =>
    apiError("NOT_FOUND", "INCIDENT_ITEM_NOT_FOUND", {
      message: `The reservation has no such item: ${id}.`,
      i18nKey: "errors.notFound",
      details: { id },
    }),
};
