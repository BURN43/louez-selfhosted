import { z } from "zod";

import { apiError } from "../platform/errors";

/** A customer asking a store for an offer on its services. */

/** The services a store can list, and a request can name. */
export const SERVICE_STORE_MAX = 40;
export const SERVICE_REQUEST_MESSAGE_MAX = 4000;
export const SERVICE_REQUEST_NOTE_MAX = 4000;
export const SERVICE_REQUEST_PHOTOS_MAX = 6;
/** One photo, as it is sent. */
export const SERVICE_REQUEST_PHOTO_BYTES = 8 * 1024 * 1024;
export const SERVICE_REQUEST_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const SERVICE_REQUEST_PAGE = 50;
/** A done request is deleted with its photos this long after. */
export const SERVICE_REQUEST_KEPT_MONTHS = 6;

/** The photos' own folder in a store's storage: the public `/files` route refuses it. */
export const SERVICE_REQUEST_FOLDER = "service-requests";
export const isPrivateImageKey = (key: string) => key.split("/").includes(SERVICE_REQUEST_FOLDER);

export const SERVICE_REQUEST_STATUSES = ["new", "in_progress", "done"] as const;
export const SERVICE_REQUEST_URGENCIES = ["flexible", "soon", "date"] as const;

export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];
export type ServiceRequestUrgency = (typeof SERVICE_REQUEST_URGENCIES)[number];

const rowId = z.string().min(1).max(21);

/** What is wrong with a field: a key of `storefront.services.errors`. */
export type ServiceRequestIssue =
  | "serviceRequired"
  | "messageRequired"
  | "dateRequired"
  | "nameRequired"
  | "contactRequired"
  | "phoneInvalid"
  | "emailInvalid"
  | "postalCodeRequired"
  | "cityRequired"
  | "tooLong";

/**
 * The form, step by step: each is checked before the next one shows, and all
 * again on the server. `message` words an issue in the visitor's language.
 */
export const buildServiceRequestSteps = (
  message: (issue: ServiceRequestIssue) => string = (issue) => issue,
) => {
  const line = (max: number) => z.string().trim().max(max, message("tooLong"));
  return {
    choice: z.object({
      serviceIds: z.array(rowId).min(1, message("serviceRequired")).max(SERVICE_STORE_MAX),
    }),
    work: z
      .object({
        message: line(SERVICE_REQUEST_MESSAGE_MAX).min(3, message("messageRequired")),
        urgency: z.enum(SERVICE_REQUEST_URGENCIES),
        wishedDate: z.union([z.literal(""), z.iso.date()]),
      })
      .refine((value) => value.urgency !== "date" || value.wishedDate !== "", {
        path: ["wishedDate"],
        error: message("dateRequired"),
      }),
    contact: z
      .object({
        name: line(200).min(2, message("nameRequired")),
        phone: line(50).refine((phone) => phone === "" || phone.replace(/\D/g, "").length >= 5, {
          error: message("phoneInvalid"),
        }),
        email: line(255).refine((email) => email === "" || z.email().safeParse(email).success, {
          error: message("emailInvalid"),
        }),
        postalCode: line(20).min(3, message("postalCodeRequired")),
        city: line(100).min(1, message("cityRequired")),
        street: line(200),
      })
      .refine((value) => value.phone !== "" || value.email !== "", {
        path: ["phone"],
        error: message("contactRequired"),
      }),
  };
};

const steps = buildServiceRequestSteps();
export const serviceRequestInput = z
  .object({
    /** Made by the form: a second sending of the same one is the same request. */
    submissionKey: z.uuid(),
  })
  .and(steps.choice)
  .and(steps.work)
  .and(steps.contact);
export type ServiceRequestInput = z.infer<typeof serviceRequestInput>;

const status = z.enum(SERVICE_REQUEST_STATUSES);
const urgency = z.enum(SERVICE_REQUEST_URGENCIES);

const listedRequest = z.object({
  id: z.string(),
  number: z.string(),
  status,
  /** The services asked for, as they were named then. */
  services: z.array(z.string()),
  name: z.string(),
  city: z.string(),
  urgency,
  /** `YYYY-MM-DD`, with `urgency` "date". */
  wishedDate: z.string().nullable(),
  createdAt: z.date(),
});
export type ListedServiceRequest = z.infer<typeof listedRequest>;

export const listServiceRequestsInput = z.object({
  status,
  /** The id of the last request read. */
  cursor: rowId.optional(),
});
export const listServiceRequestsOutput = z.object({
  items: z.array(listedRequest),
  nextCursor: z.string().nullable(),
});

/** How many requests each state holds. */
export const countServiceRequestsOutput = z.object({
  new: z.number().int(),
  in_progress: z.number().int(),
  done: z.number().int(),
});

export const serviceRequestIdInput = z.object({ id: rowId });
export const serviceRequestOutput = listedRequest.extend({
  message: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  postalCode: z.string(),
  street: z.string().nullable(),
  /** Each opens at `/api/service-requests/<id>/photos/<index>`, signed in only. */
  photoCount: z.number().int(),
  note: z.string().nullable(),
});
export type ServiceRequest = z.infer<typeof serviceRequestOutput>;

export const setServiceRequestStatusInput = z.object({ id: rowId, status });
export const setServiceRequestNoteInput = z.object({
  id: rowId,
  note: z
    .string()
    .trim()
    .max(SERVICE_REQUEST_NOTE_MAX)
    .transform((text) => text || null),
});
export const serviceRequestWriteOutput = z.object({ ok: z.literal(true) });

export const serviceRequestErrors = {
  notFound: () =>
    apiError("NOT_FOUND", "SERVICE_REQUEST_NOT_FOUND", {
      message: "This store has no such request.",
      i18nKey: "errors.notFound",
    }),
  serviceUnavailable: () =>
    apiError("CONFLICT", "SERVICE_UNAVAILABLE", {
      message: "The store no longer offers one of these services.",
      i18nKey: "errors.notFound",
    }),
  dateInPast: () =>
    apiError("BAD_REQUEST", "SERVICE_REQUEST_DATE_PAST", {
      message: "The wished day is over.",
      i18nKey: "errors.invalidData",
    }),
  photoInvalid: () =>
    apiError("BAD_REQUEST", "SERVICE_REQUEST_PHOTO_INVALID", {
      message: "A photo must be a JPEG, PNG or WebP of 8 MB at most, six in all.",
      i18nKey: "errors.invalidData",
    }),
};
