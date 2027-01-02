import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { env } from "@/env";
import { getUnitsById } from "@/app/(dashboard)/dashboard/products/units/queries";
import { getStorePageTitle } from "@/lib/instance-branding";
import { getCurrentStore } from "@/lib/store-context";

import { UnitLabels } from "./unit-labels";

// Reads the session and the active store: request-bound, like every dashboard page.
export const instant = false;

/** As many as the list shows at once. */
const MAX_LABELS = 300;

interface UnitLabelsPageProps {
  searchParams: Promise<{ ids?: string | string[]; format?: string | string[] }>;
}

export const generateMetadata = async (): Promise<Metadata> => {
  const [t, store] = await Promise.all([getTranslations("assets"), getCurrentStore()]);
  // Outside the dashboard layout, so the store's name is added here.
  return { title: getStorePageTitle(t("labelsTitle"), store) };
};

/** The labels of the units named, to stick on them: sheets of A4 or a label roll. */
const UnitLabelsPage = async ({ searchParams }: UnitLabelsPageProps) => {
  const store = await getCurrentStore();
  if (!store) redirect("/onboarding");
  const { ids, format } = await searchParams;
  const unitIds = [ids ?? []].flat().flatMap((value) => value.split(","));
  const units = await getUnitsById(store.id, unitIds.filter(Boolean).slice(0, MAX_LABELS));
  if (units.length === 0) redirect("/dashboard/products/units");

  return (
    <UnitLabels
      format={format === "roll" ? "roll" : "a4"}
      labels={units.map(({ id, assetNumber, identifier, productName, storageLocation }) => ({
        id,
        number: assetNumber ?? identifier,
        name: productName,
        storageLocation,
        url: new URL(`/u/${id}`, env.NEXT_PUBLIC_APP_URL).href,
      }))}
    />
  );
};

export default UnitLabelsPage;
