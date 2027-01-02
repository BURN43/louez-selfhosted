import type { ServiceRequestInput } from "@louez/api/contracts/service-requests";

import {
  isServiceRequestFailure,
  type ServiceRequestFailureCode,
} from "@/lib/storefront/util.service-request-failure";

export class ServiceRequestFailure extends Error {
  constructor(readonly code: ServiceRequestFailureCode) {
    super(code);
  }
}

/** Sends the form and its photos in one go: nothing is stored of a form left halfway. */
export const sendServiceRequest = async ({
  storeSlug,
  values,
  photos,
  website,
}: {
  storeSlug: string;
  values: ServiceRequestInput;
  photos: File[];
  website: string;
}): Promise<{ id: string }> => {
  const body = new FormData();
  body.set("store", storeSlug);
  body.set("website", website);
  body.set("request", JSON.stringify(values));
  for (const photo of photos) body.append("photos", photo);

  const response = await fetch("/api/service-requests", { method: "POST", body });
  const answer = (await response.json().catch(() => null)) as {
    id?: string;
    error?: string;
  } | null;
  if (response.ok && answer?.id) return { id: answer.id };
  const code = answer?.error;
  throw new ServiceRequestFailure(
    isServiceRequestFailure(code) ? code : response.status === 413 ? "tooLarge" : "generic",
  );
};
