import { createHash } from "node:crypto";

import { NextResponse, after } from "next/server";

import {
  SERVICE_REQUEST_PHOTO_BYTES,
  SERVICE_REQUEST_PHOTOS_MAX,
  serviceRequestInput,
} from "@louez/api/contracts/service-requests";
import { consumeRateLimit } from "@louez/api/platform/rate-limit";
import { createServiceRequest } from "@louez/api/services/service-requests";

import { log } from "@/lib/evlog";
import { getClientIp } from "@/lib/request";
import { notifyServiceRequest } from "@/lib/service-requests/notify";
import { serviceRequestPhotos } from "@/lib/storage/service-request-photos";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import type { ServiceRequestFailureCode } from "@/lib/storefront/util.service-request-failure";

const SENDER_LIMIT = { windowMs: 10 * 60_000, max: 10 };
/** From every sender together: what a store could answer in an hour, and far more. */
const STORE_LIMIT = { windowMs: 60 * 60_000, max: 60 };
/** The photos at their largest, and the text around them. */
const MAX_BYTES = SERVICE_REQUEST_PHOTOS_MAX * SERVICE_REQUEST_PHOTO_BYTES + 256 * 1024;

const FAILURES: Record<string, ServiceRequestFailureCode> = {
  SERVICE_UNAVAILABLE: "serviceUnavailable",
  SERVICE_REQUEST_DATE_PAST: "dateInPast",
  SERVICE_REQUEST_PHOTO_INVALID: "photoType",
};

const refuse = (error: ServiceRequestFailureCode, status: number, retryAfterSeconds?: number) =>
  NextResponse.json(
    { error },
    {
      status,
      headers: retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : undefined,
    },
  );

const parseJson = (text: unknown): unknown => {
  try {
    return typeof text === "string" ? JSON.parse(text) : null;
  } catch {
    return null;
  }
};

/**
 * A visitor asks a store for an offer: the form and its photos at once.
 * Public, so the sender is counted before the body is read, and a form whose
 * hidden field is filled (a bot) is told it worked.
 */
export async function POST(request: Request) {
  // The address itself is not kept, only its print.
  const sender = createHash("sha256").update(getClientIp(request.headers)).digest("hex");
  const sent = await consumeRateLimit(`service-request:${sender.slice(0, 32)}`, SENDER_LIMIT);
  if (!sent.allowed) return refuse("rateLimited", 429, sent.retryAfterSeconds);

  // Without its length a body could go on for ever.
  const length = Number(request.headers.get("content-length"));
  if (!length || length > MAX_BYTES) return refuse("tooLarge", 413);
  const form = await request.formData().catch(() => null);
  if (!form) return refuse("invalidData", 400);

  const store = await getStoreBySlug(String(form.get("store") ?? ""));
  if (!store) return refuse("serviceUnavailable", 404);
  if (form.get("website")) return NextResponse.json({ id: "sent" });

  const input = serviceRequestInput.safeParse(parseJson(form.get("request")));
  const photos = form.getAll("photos").filter((photo) => photo instanceof File);
  if (!input.success || photos.length > SERVICE_REQUEST_PHOTOS_MAX) {
    return refuse("invalidData", 400);
  }

  const received = await consumeRateLimit(`service-requests:${store.id}`, STORE_LIMIT);
  if (!received.allowed) return refuse("rateLimited", 429, received.retryAfterSeconds);

  try {
    const { id, number, created } = await createServiceRequest(
      serviceRequestPhotos,
      store.id,
      input.data,
      await Promise.all(photos.map(async (photo) => new Uint8Array(await photo.arrayBuffer()))),
    );
    if (created) {
      after(() =>
        notifyServiceRequest(store.id, { id, number, name: input.data.name }).catch((error) =>
          log.error("service-requests", `notification failed: ${String(error)}`),
        ),
      );
    }
    return NextResponse.json({ id });
  } catch (error) {
    const code = (error as { data?: { code?: string } }).data?.code;
    const failure = code ? FAILURES[code] : undefined;
    if (failure) return refuse(failure, 400);
    log.error(
      "service-requests",
      `a request for store ${store.id} was not kept: ${error instanceof Error ? error.message : String(error)}`,
    );
    return refuse("generic", 500);
  }
}
