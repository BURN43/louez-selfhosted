import { redirect } from "next/navigation";

import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import { parseDismissedNotices } from "@louez/api/contracts/dismissed-notices";
import { SERVICE_REQUEST_KEPT_MONTHS } from "@louez/api/contracts/service-requests";
import { db, users } from "@louez/db";

import { auth } from "@/lib/auth";
import { hasOwnPrivacyText } from "@/lib/service-requests/own-privacy-text";
import { getCurrentStore } from "@/lib/store-context";

import { ServicesPageContent } from "./services-page-content";

// TODO: Cache Components adoption. Refactor this route so this opt-out can be removed.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

/** What to add to the store's own privacy text, until this user closed the notice. */
const readPrivacyPassage = async (store: { name: string; legalNotice: string | null }) => {
  if (!hasOwnPrivacyText(store.legalNotice)) return null;
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await db.query.users.findFirst({
    columns: { dismissedNotices: true },
    where: eq(users.id, session.user.id),
  });
  if (parseDismissedNotices(user?.dismissedNotices).includes("services-privacy-text")) return null;
  const t = await getTranslations("storefront.legal.serviceRequests");
  return [
    t("title"),
    t("data"),
    t("purpose"),
    t("photos", { name: store.name }),
    t("retention", { months: SERVICE_REQUEST_KEPT_MONTHS }),
  ].join("\n\n");
};

const ServicesPage = async () => {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");

  return (
    <ServicesPageContent
      inGermany={store.settings?.country === "DE"}
      privacyPassage={await readPrivacyPassage(store)}
    />
  );
};

export default ServicesPage;
