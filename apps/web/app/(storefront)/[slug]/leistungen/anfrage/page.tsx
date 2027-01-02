import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getTranslations } from "next-intl/server";

import { toStoreDate } from "@louez/utils";

import { ServiceRequestForm } from "@/components/storefront/services/service-request-form";
import { BackLink } from "@/components/storefront/ui/back-link";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import { generateStoreMetadata } from "@/lib/seo";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import { loadServices } from "@/lib/storefront/services.queries";
import { SERVICES_HREF, getServiceHref } from "@/lib/storefront/util.services";
import { resolveCategoryIcon } from "@/lib/utils/util.category-icon";

interface ServiceRequestPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const instant = false;

export const generateMetadata = async ({ params }: ServiceRequestPageProps): Promise<Metadata> => {
  const { slug } = await params;
  const [store, t] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.services"),
  ]);
  return store
    ? generateStoreMetadata(store, { title: `${t("request")} | ${store.name}`, noIndex: true })
    : {};
};

const ServiceRequestPage = async ({ params, searchParams }: ServiceRequestPageProps) => {
  const [{ slug }, { leistung }] = await Promise.all([params, searchParams]);
  const store = await getStoreBySlug(slug);
  const services = store ? await loadServices(store.id) : [];
  if (!store || services.length === 0) notFound();
  const t = await getTranslations("storefront.services");
  // One service only is the one asked for.
  const chosen =
    services.length === 1 ? services[0] : services.find((one) => one.slug === leistung);

  return (
    <StorefrontSection width="narrow" spacing="tight" contentClassName="pb-10 lg:pb-16">
      <BackLink href={chosen ? getServiceHref(chosen.slug) : SERVICES_HREF}>
        {chosen?.name ?? t("all")}
      </BackLink>
      <ServiceRequestForm
        storeSlug={store.slug}
        storeName={store.name}
        today={toStoreDate(new Date(), store.settings?.timezone)}
        services={services.map((service) => ({
          id: service.id,
          name: service.name,
          icon: resolveCategoryIcon(service),
        }))}
        chosenId={chosen?.id}
      />
    </StorefrontSection>
  );
};

export default ServiceRequestPage;
