import { randomUUID } from "node:crypto";

import { db, lockStoreRow, serviceRequests, services, stores } from "@louez/db";
import { toStoreDate } from "@louez/utils";
import { and, asc, count, desc, eq, inArray, lt, lte, or, sql, type SQL } from "drizzle-orm";
import { nanoid } from "nanoid";

import {
  SERVICE_REQUEST_FOLDER,
  SERVICE_REQUEST_KEPT_MONTHS,
  SERVICE_REQUEST_PAGE,
  SERVICE_REQUEST_PHOTO_BYTES,
  SERVICE_REQUEST_PHOTO_TYPES,
  SERVICE_REQUEST_PHOTOS_MAX,
  serviceRequestErrors,
  type ListedServiceRequest,
  type ServiceRequest,
  type ServiceRequestInput,
  type ServiceRequestStatus,
} from "../contracts/service-requests";
import type { LogPort, StoragePort } from "../platform/ports";
import { detectImageType } from "./uploads";
import { yearlyNumbers } from "./yearly-number";

/**
 * Requests for an offer on a store's services, and the contact form's messages
 * to a store without a mailbox. They hold a customer's name,
 * address and photos of their home: every read filters on the store, and a
 * photo is a storage key that no public URL leads to.
 */

const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** Told apart from a booking's number, which also starts with the year. */
export const shownServiceRequestNumber = (number: string) => `A-${number}`;

const ofStore = (storeId: string, id: string) =>
  and(eq(serviceRequests.id, id), eq(serviceRequests.storeId, storeId));

const photoType = (bytes: Uint8Array) =>
  SERVICE_REQUEST_PHOTO_TYPES.find((type) => type === detectImageType(bytes));

const findSubmission = async (
  executor: Pick<typeof db, "select">,
  storeId: string,
  key: string,
) => {
  const [row] = await executor
    .select({ id: serviceRequests.id, number: serviceRequests.number })
    .from(serviceRequests)
    .where(and(eq(serviceRequests.storeId, storeId), eq(serviceRequests.submissionKey, key)))
    .limit(1);
  return row ? { id: row.id, number: shownServiceRequestNumber(row.number), created: false } : null;
};

/** Numbers a request and writes it, once per submission. */
const keepRequest = (
  request: Omit<typeof serviceRequests.$inferInsert, "id" | "number"> & { id: string },
  timezone: string | undefined,
  now: Date,
) =>
  db.transaction(async (tx) => {
    const { id, storeId, submissionKey } = request;
    // One at a time per store: the number follows the highest one given.
    await lockStoreRow(tx, storeId);
    const twin = await findSubmission(tx, storeId, submissionKey);
    if (twin) return twin;
    const numbers = yearlyNumbers(serviceRequests.number, timezone, now);
    const [given] = await tx
      .select({ highest: numbers.highest })
      .from(serviceRequests)
      .where(and(eq(serviceRequests.storeId, storeId), numbers.given));
    const number = numbers.after(given?.highest);
    await tx.insert(serviceRequests).values({ ...request, number, createdAt: now, updatedAt: now });
    return { id, number: shownServiceRequestNumber(number), created: true };
  });

/**
 * Keeps a message from the contact form among the requests, for a store that
 * has no mailbox to send it to. It names no service and no place.
 */
export async function keepContactMessage(
  store: { id: string; timezone?: string },
  input: { name: string; email: string; phone: string | null; message: string },
  now = new Date(),
): Promise<{ id: string; number: string }> {
  return keepRequest(
    {
      ...input,
      id: nanoid(),
      storeId: store.id,
      submissionKey: randomUUID(),
      services: [],
      urgency: "flexible",
      postalCode: "",
      city: "",
      photos: [],
    },
    store.timezone,
    now,
  );
}

/**
 * Keeps a customer's request, its photos first: none is kept when the request
 * is not. `storage.put` drops what a photo says besides its picture (where
 * and when it was taken).
 */
export async function createServiceRequest(
  storage: Pick<StoragePort, "put" | "delete">,
  storeId: string,
  input: ServiceRequestInput,
  photos: readonly Uint8Array[],
  now = new Date(),
): Promise<{ id: string; number: string; created: boolean }> {
  const sent = await findSubmission(db, storeId, input.submissionKey);
  if (sent) return sent;

  const [[store], asked] = await Promise.all([
    db.select({ settings: stores.settings }).from(stores).where(eq(stores.id, storeId)).limit(1),
    db
      .select({ id: services.id, name: services.name })
      .from(services)
      .where(
        and(
          eq(services.storeId, storeId),
          eq(services.isActive, true),
          inArray(services.id, input.serviceIds),
        ),
      )
      .orderBy(services.position),
  ]);
  if (!store || asked.length !== new Set(input.serviceIds).size) {
    throw serviceRequestErrors.serviceUnavailable();
  }
  const timezone = store.settings?.timezone;
  const wishedDate = input.urgency === "date" ? input.wishedDate : null;
  if (wishedDate && wishedDate < toStoreDate(now, timezone))
    throw serviceRequestErrors.dateInPast();

  const typed = photos.map((bytes) => {
    const type = bytes.byteLength <= SERVICE_REQUEST_PHOTO_BYTES ? photoType(bytes) : undefined;
    if (!type) throw serviceRequestErrors.photoInvalid();
    return { bytes, type };
  });
  if (typed.length > SERVICE_REQUEST_PHOTOS_MAX) throw serviceRequestErrors.photoInvalid();

  const id = nanoid();
  const keys: string[] = [];
  const dropPhotos = () => Promise.allSettled(keys.map((key) => storage.delete(key)));
  try {
    for (const { bytes, type } of typed) {
      const key = `${storeId}/${SERVICE_REQUEST_FOLDER}/${id}/${nanoid()}.${EXTENSIONS[type]}`;
      keys.push(key);
      await storage.put(key, bytes, type);
    }
    const result = await keepRequest(
      {
        id,
        storeId,
        submissionKey: input.submissionKey,
        services: asked,
        message: input.message,
        urgency: input.urgency,
        wishedDate,
        name: input.name,
        phone: input.phone || null,
        email: input.email || null,
        postalCode: input.postalCode,
        city: input.city,
        street: input.street || null,
        photos: keys,
      },
      timezone,
      now,
    );
    if (!result.created) await dropPhotos();
    return result;
  } catch (error) {
    await dropPhotos();
    throw error;
  }
}

/** What the customer's confirmation page says: nothing of who asked. */
export async function getSentServiceRequest(storeId: string, id: string) {
  const [row] = await db
    .select({ number: serviceRequests.number, services: serviceRequests.services })
    .from(serviceRequests)
    .where(ofStore(storeId, id))
    .limit(1);
  return row
    ? {
        number: shownServiceRequestNumber(row.number),
        services: row.services.map(({ name }) => name),
      }
    : null;
}

const listColumns = {
  id: serviceRequests.id,
  number: serviceRequests.number,
  status: serviceRequests.status,
  services: serviceRequests.services,
  name: serviceRequests.name,
  city: serviceRequests.city,
  urgency: serviceRequests.urgency,
  wishedDate: serviceRequests.wishedDate,
  createdAt: serviceRequests.createdAt,
};

const asListed = <T extends { number: string; services: { name: string }[] }>(row: T) => ({
  ...row,
  number: shownServiceRequestNumber(row.number),
  services: row.services.map(({ name }) => name),
});

/** The requests in a state, the newest first. */
export async function listServiceRequests(
  storeId: string,
  input: { status: ServiceRequestStatus; cursor?: string },
): Promise<{ items: ListedServiceRequest[]; nextCursor: string | null }> {
  const [last] = input.cursor
    ? await db
        .select({ id: serviceRequests.id, createdAt: serviceRequests.createdAt })
        .from(serviceRequests)
        .where(ofStore(storeId, input.cursor))
        .limit(1)
    : [];
  if (input.cursor && !last) throw serviceRequestErrors.notFound();
  const rows = await db
    .select(listColumns)
    .from(serviceRequests)
    .where(
      and(
        eq(serviceRequests.storeId, storeId),
        eq(serviceRequests.status, input.status),
        last
          ? or(
              lt(serviceRequests.createdAt, last.createdAt),
              and(eq(serviceRequests.createdAt, last.createdAt), lt(serviceRequests.id, last.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(serviceRequests.createdAt), desc(serviceRequests.id))
    .limit(SERVICE_REQUEST_PAGE + 1);
  const items = rows.slice(0, SERVICE_REQUEST_PAGE).map(asListed);
  return { items, nextCursor: rows.length > items.length ? (items.at(-1)?.id ?? null) : null };
}

export async function countServiceRequests(
  storeId: string,
): Promise<Record<ServiceRequestStatus, number>> {
  const rows = await db
    .select({ status: serviceRequests.status, count: count() })
    .from(serviceRequests)
    .where(eq(serviceRequests.storeId, storeId))
    .groupBy(serviceRequests.status);
  const counts = { new: 0, in_progress: 0, done: 0 };
  for (const row of rows) counts[row.status] = row.count;
  return counts;
}

export async function getServiceRequest(storeId: string, id: string): Promise<ServiceRequest> {
  const [row] = await db
    .select({
      ...listColumns,
      message: serviceRequests.message,
      phone: serviceRequests.phone,
      email: serviceRequests.email,
      postalCode: serviceRequests.postalCode,
      street: serviceRequests.street,
      photos: serviceRequests.photos,
      note: serviceRequests.note,
    })
    .from(serviceRequests)
    .where(ofStore(storeId, id))
    .limit(1);
  if (!row) throw serviceRequestErrors.notFound();
  const { photos, ...request } = row;
  return { ...asListed(request), photoCount: photos.length };
}

/** Where a photo is stored, for the store that received it. */
export async function getServiceRequestPhotoKey(
  storeId: string,
  id: string,
  index: number,
): Promise<string | null> {
  const [row] = await db
    .select({ photos: serviceRequests.photos })
    .from(serviceRequests)
    .where(ofStore(storeId, id))
    .limit(1);
  return row?.photos[index] ?? null;
}

async function updateRequest(
  storeId: string,
  id: string,
  fields: { status: ServiceRequestStatus; doneAt: SQL | null } | { note: string | null },
) {
  const [result] = await db
    .update(serviceRequests)
    .set({ ...fields, updatedAt: new Date() })
    .where(ofStore(storeId, id));
  if (result.affectedRows === 0) throw serviceRequestErrors.notFound();
}

export const setServiceRequestStatus = (
  storeId: string,
  id: string,
  status: ServiceRequestStatus,
) =>
  updateRequest(storeId, id, {
    status,
    // Said twice, it was done the first time; worked on again, it is not done.
    doneAt:
      status === "done"
        ? sql`COALESCE(${serviceRequests.doneAt}, ${sql.param(new Date(), serviceRequests.doneAt)})`
        : null,
  });

export const setServiceRequestNote = (storeId: string, id: string, note: string | null) =>
  updateRequest(storeId, id, { note });

/**
 * Deletes a request for good, its photos first: one that cannot be deleted
 * leaves the request in place, to try again. Its row stays locked meanwhile, so
 * nobody takes up a request whose photos are going.
 */
const deleteWithPhotos = (storage: Pick<StoragePort, "delete">, which: SQL | undefined) =>
  db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: serviceRequests.id, photos: serviceRequests.photos })
      .from(serviceRequests)
      .where(which)
      .limit(1)
      .for("update");
    if (!row) return false;
    for (const key of row.photos) await storage.delete(key);
    await tx.delete(serviceRequests).where(eq(serviceRequests.id, row.id));
    return true;
  });

export async function deleteServiceRequest(
  storage: Pick<StoragePort, "delete">,
  storeId: string,
  id: string,
) {
  if (!(await deleteWithPhotos(storage, ofStore(storeId, id)))) {
    throw serviceRequestErrors.notFound();
  }
}

/** The requests one run of the purge takes on. */
const PURGE_LIMIT = 50;

/** The same day and time some months before, or that month's last day. */
const monthsBefore = (date: Date, months: number) => {
  const before = new Date(date);
  before.setUTCMonth(before.getUTCMonth() - months);
  if (before.getUTCDate() !== date.getUTCDate()) before.setUTCDate(0);
  return before;
};

/**
 * Deletes the requests done `SERVICE_REQUEST_KEPT_MONTHS` ago, of every store,
 * with their photos. One that fails is logged and goes behind the others, so a
 * later run tries it again without holding them back.
 */
export async function purgeDoneServiceRequests(
  storage: Pick<StoragePort, "delete">,
  options: { now?: Date; limit?: number; log?: LogPort } = {},
): Promise<{ deleted: number; failed: number }> {
  const now = options.now ?? new Date();
  const due = lte(serviceRequests.doneAt, monthsBefore(now, SERVICE_REQUEST_KEPT_MONTHS));
  const rows = await db
    .select({ id: serviceRequests.id })
    .from(serviceRequests)
    .where(due)
    .orderBy(asc(serviceRequests.updatedAt))
    .limit(options.limit ?? PURGE_LIMIT);
  let deleted = 0;
  let failed = 0;
  for (const { id } of rows) {
    try {
      if (await deleteWithPhotos(storage, and(eq(serviceRequests.id, id), due))) deleted++;
    } catch (error) {
      failed++;
      options.log?.error({
        event: "service_request_purge_failed",
        requestId: id,
        error: error instanceof Error ? error.message : String(error),
      });
      await db.update(serviceRequests).set({ updatedAt: now }).where(eq(serviceRequests.id, id));
    }
  }
  return { deleted, failed };
}
