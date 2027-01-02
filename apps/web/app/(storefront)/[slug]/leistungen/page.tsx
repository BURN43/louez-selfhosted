import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArrowRightIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@louez/ui";

import { CategoryIcon } from "@/components/categories/category-icon";
import { ServiceArea } from "@/components/storefront/services/service-area";
import { BackLink } from "@/components/storefront/ui/back-link";
import { SectionHeader } from "@/components/storefront/ui/section-header";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import {
  JsonLd,
  generateBreadcrumbSchema,
  generateStoreMetadata,
  getCanonicalUrl,
} from "@/lib/seo";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import { loadServices } from "@/lib/storefront/services.queries";
import {
  SERVICES_HREF,
  getServiceHref,
  getServiceRequestHref,
} from "@/lib/storefront/util.services";
import { resolveCategoryIcon } from "@/lib/utils/util.category-icon";

interface ServicesPageProps {
  params: Promise<{ slug: string }>;
}

export const unstable_dynamicStaleTime = 300;

export const generateMetadata = async ({ params }: ServicesPageProps): Promise<Metadata> => {
  const { slug } = await params;
  const [store, t, locale] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.services"),
    getLocale(),
  ]);
  if (!store) return {};
  const services = await loadServices(store.id);

  return generateStoreMetadata(store, {
    title: `${t("title")} | ${store.name}`,
    description: t("metaDescription", {
      store: store.name,
      services: services.map(({ name }) => name).join(", "),
    }),
    path: SERVICES_HREF,
    locale,
  });
};

/** Everything the store offers besides its rentals. */
const ServicesPage = async ({ params }: ServicesPageProps) => {
  const { slug } = await params;
  const [store, t] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.services"),
  ]);
  const services = store ? await loadServices(store.id) : [];
  if (!store || services.length === 0) notFound();

  return (
    <StorefrontSection spacing="tight" contentClassName="pb-10 lg:pb-16">
      <JsonLd
        data={generateBreadcrumbSchema(store, [
          { name: store.name, url: getCanonicalUrl(store.slug) },
          { name: t("title") },
        ])}
      />
      <BackLink href="/" />
      <SectionHeader
        level="h1"
        title={t("title")}
        description={t("intro", { name: store.name })}
        action={
          <Button
            size="xl"
            className="max-lg:hidden"
            render={<StorefrontLink href={getServiceRequestHref()} />}
          >
            {t("request")}
          </Button>
        }
        className="mt-m"
      />
      <ul className="grid gap-2 md:grid-cols-2 lg:gap-3">
        {services.map((service) => (
          <li key={service.id} className="flex min-w-0">
            <StorefrontLink
              href={getServiceHref(service.slug)}
              className="storefront-press group flex w-full items-center gap-l rounded-[6px] border border-border p-4 hover:border-foreground hover:inset-ring hover:inset-ring-foreground lg:p-5"
            >
              <CategoryIcon
                icon={resolveCategoryIcon(service)}
                className="storefront-nudge size-13.5 shrink-0 lg:size-16"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-body-l font-semibold hyphens-auto [overflow-wrap:anywhere]">
                  {service.name}
                </span>
                {service.description ? (
                  <span className="mt-xs line-clamp-2 text-body-m text-muted-foreground">
                    {service.description}
                  </span>
                ) : null}
              </span>
              <ArrowRightIcon aria-hidden className="size-5 shrink-0" />
            </StorefrontLink>
          </li>
        ))}
      </ul>
      <ServiceArea area={store.settings?.serviceArea} className="mt-xxl" />
      <Button
        size="xl"
        className="mt-xxl w-full lg:hidden"
        render={<StorefrontLink href={getServiceRequestHref()} />}
      >
        {t("request")}
      </Button>
    </StorefrontSection>
  );
};

export default ServicesPage;
