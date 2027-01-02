import { z } from "zod";

import { inspectionPhotoSchema } from "./inspection";

/** What went wrong with a rented item: a theft, a loss, a defect or an accident. */
export const INCIDENT_KINDS = ["theft", "loss", "defect", "accident"] as const;
export type IncidentKind = (typeof INCIDENT_KINDS)[number];

const id = z.string().min(1).max(21);
const shortText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((text) => text || null);

const policeFields = { policeStation: shortText(255), policeReference: shortText(100) };

export const createIncidentSchema = z.object({
  reservationId: id,
  reservationItemId: id,
  productUnitId: id.nullable(),
  kind: z.enum(INCIDENT_KINDS),
  occurredAt: z.coerce.date(),
  place: shortText(255),
  description: z.string().trim().min(1).max(5000),
  /** A loss: the whole item, or a part of it. */
  isWholeItem: z.boolean().nullable(),
  /** A defect: what can still be done with the item. */
  usability: z.enum(["usable", "limited", "unusable"]).nullable(),
  othersInvolved: shortText(2000),
  ...policeFields,
  photos: z.array(inspectionPhotoSchema.pick({ key: true })).max(10),
  rentDecision: z.enum(["open", "unchanged", "reduced", "ended"]),
  /** What the customer gets back of the rent, as decided. Recorded, never paid out here. */
  rentReduction: z
    .string()
    .regex(/^\d{1,8}(\.\d{1,2})?$/)
    .nullable(),
  depositDecision: z.enum(["unchanged", "held"]),
  /** Takes the item out of the offer. */
  isBlocked: z.boolean(),
});
export type CreateIncidentInput = z.infer<typeof createIncidentSchema>;

/** What is added later: the police's reference, or that the matter is closed. */
export const updateIncidentSchema = z.object({
  incidentId: id,
  policeStation: policeFields.policeStation.optional(),
  policeReference: policeFields.policeReference.optional(),
  isClosed: z.boolean().optional(),
});
export type UpdateIncidentInput = z.infer<typeof updateIncidentSchema>;
