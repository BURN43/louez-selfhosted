import { NextResponse } from "next/server";

import { getServiceRequestPhotoKey } from "@louez/api/services/service-requests";

import { readServiceRequestPhoto } from "@/lib/storage/service-request-photos";
import { getCurrentStore } from "@/lib/store-context";

interface RouteContext {
  params: Promise<{ id: string; index: string }>;
}

const missing = () => new NextResponse(null, { status: 404 });

/** A customer's photo, for the members of the store that received it. */
export async function GET(_request: Request, { params }: RouteContext) {
  const store = await getCurrentStore();
  if (!store) return new NextResponse(null, { status: 401 });
  const { id, index } = await params;
  const key = /^\d$/.test(index)
    ? await getServiceRequestPhotoKey(store.id, id, Number(index))
    : null;
  if (!key) return missing();

  const photo = await readServiceRequestPhoto(key).catch(() => null);
  if (!photo) return missing();
  return new NextResponse(photo.body, {
    headers: {
      "Content-Type": photo.contentType ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
