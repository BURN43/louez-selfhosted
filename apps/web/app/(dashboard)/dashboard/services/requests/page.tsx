import { redirect } from "next/navigation";

import { resolveStoreTimezone } from "@/lib/dashboard/util.store-day";
import { getCurrentStore } from "@/lib/store-context";

import { RequestsPageContent } from "./requests-page-content";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

const ServiceRequestsPage = async () => {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");

  return <RequestsPageContent timezone={resolveStoreTimezone(store.settings?.timezone)} />;
};

export default ServiceRequestsPage;
