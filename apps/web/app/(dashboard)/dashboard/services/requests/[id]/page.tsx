import { notFound, redirect } from "next/navigation";

import { getServiceRequest } from "@louez/api/services/service-requests";

import { resolveStoreTimezone } from "@/lib/dashboard/util.store-day";
import { getCurrentStore } from "@/lib/store-context";

import { RequestView } from "./request-view";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const ServiceRequestPage = async ({ params }: { params: Promise<{ id: string }> }) => {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");
  const { id } = await params;
  const request = await getServiceRequest(store.id, id).catch((error) => {
    if ((error as { data?: { code?: string } }).data?.code === "SERVICE_REQUEST_NOT_FOUND") {
      return null;
    }
    throw error;
  });
  if (!request) notFound();

  return (
    <RequestView
      initial={request}
      timezone={resolveStoreTimezone(store.settings?.timezone)}
      country={store.settings?.country}
    />
  );
};

export default ServiceRequestPage;
