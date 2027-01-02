import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { MAX_PRINTED } from "@louez/api/contracts/printing";
import { getPrintRoutes } from "@louez/api/services/printing";

import { getLabelsById } from "@/app/(dashboard)/dashboard/products/units/queries";
import { parseLabelSize } from "@/lib/labels/label-layout";
import { getStorePageTitle } from "@/lib/instance-branding";
import { getCurrentStore } from "@/lib/store-context";

import { UnitLabels } from "./unit-labels";

// Reads the session and the active store: request-bound, like every dashboard page.
export const instant = false;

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
  const [labels, { routes }] = await Promise.all([
    getLabelsById(store.id, unitIds.filter(Boolean).slice(0, MAX_PRINTED)),
    getPrintRoutes(store.id),
  ]);
  if (labels.length === 0) redirect("/dashboard/products/units");

  const chosen = [format].flat()[0];
  // Without a choice, the labels the store's own printer holds.
  const size =
    chosen === undefined
      ? (routes.find(({ documentType }) => documentType === "unit_label")?.options.labelSize ??
        null)
      : parseLabelSize(chosen);

  return <UnitLabels labels={labels} size={size} />;
};

export default UnitLabelsPage;
