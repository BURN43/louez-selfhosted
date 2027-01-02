import { categoryIconSchema } from "@louez/validations";
import { z } from "zod";

import { apiError } from "../platform/errors";
import { SERVICE_STORE_MAX } from "./service-requests";

/** Work a store offers besides its rentals: what its pages say of it. */

export const SERVICE_POINTS_MAX = 12;
export const SERVICE_IMAGES_MAX = 8;
export const SERVICE_TEXT_MAX = 2000;
export const SERVICE_AREA_MAX = 200;

const rowId = z.string().min(1).max(21);

const serviceFields = {
  name: z.string().trim().min(2).max(120),
  /** Plain text; blank clears it. */
  description: z
    .string()
    .trim()
    .max(SERVICE_TEXT_MAX)
    .nullable()
    .transform((text) => text || null),
  /** What it includes, one line each. */
  points: z.array(z.string().trim().min(1).max(160)).max(SERVICE_POINTS_MAX),
  icon: categoryIconSchema.nullable(),
  images: z.array(z.string().min(1).max(2000)).max(SERVICE_IMAGES_MAX),
  isActive: z.boolean(),
};

export const createServiceInput = z.object(serviceFields);
export const updateServiceInput = z.object({ id: rowId, ...serviceFields });
export const serviceInput = z.object({ id: rowId });
export const setServiceActiveInput = z.object({ id: rowId, isActive: z.boolean() });
/** Every service of the store, in the order the storefront lists them. */
export const reorderServicesInput = z.object({ ids: z.array(rowId).min(1).max(SERVICE_STORE_MAX) });
export const setServiceAreaInput = z.object({
  serviceArea: z
    .string()
    .trim()
    .max(SERVICE_AREA_MAX)
    .transform((text) => text || null),
});

export const storeServiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  points: z.array(z.string()),
  icon: z.string().nullable(),
  images: z.array(z.string()),
  isActive: z.boolean(),
});
export type StoreService = z.infer<typeof storeServiceSchema>;

export const listServicesOutput = z.object({
  /** Where the store works, in its own words; shown with every service. */
  serviceArea: z.string().nullable(),
  items: z.array(storeServiceSchema),
});
export const serviceSavedOutput = z.object({ id: z.string() });
export const serviceWriteOutput = z.object({ ok: z.literal(true) });

export const storeServiceErrors = {
  notFound: () =>
    apiError("NOT_FOUND", "SERVICE_NOT_FOUND", {
      message: "This store has no such service.",
      i18nKey: "errors.notFound",
    }),
  limitReached: () =>
    apiError("CONFLICT", "SERVICE_LIMIT_REACHED", {
      message: `A store lists ${SERVICE_STORE_MAX} services at most.`,
      i18nKey: "errors.serviceLimitReached",
    }),
  imageNotOwned: () =>
    apiError("BAD_REQUEST", "SERVICE_IMAGE_INVALID", {
      message: "An image must be one uploaded to this store.",
      i18nKey: "errors.invalidData",
    }),
  orderOutdated: () =>
    apiError("CONFLICT", "SERVICE_ORDER_OUTDATED", {
      message: "The order must name every service of the store once: list them again.",
      i18nKey: "errors.serviceOrderOutdated",
    }),
};
