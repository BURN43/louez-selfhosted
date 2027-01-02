import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { CheckIcon } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@louez/ui";

import { CategoryIcon } from "@/components/categories/category-icon";
import { CategoryTiles } from "@/components/storefront/home/category-tiles";
import { HomeSection } from "@/components/storefront/home/home-section";
import { ServiceArea } from "@/components/storefront/services/service-area";
import { BackLink } from "@/components/storefront/ui/back-link";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import {
  JsonLd,
  generateBreadcrumbSchema,
  generateServiceSchema,
  generateStoreMetadata,
  getCanonicalUrl,
} from "@/lib/seo";
import { getStorefrontUrl } from "@/lib/storefront-url";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import { loadServices } from "@/lib/storefront/services.queries";
import {
  SERVICES_HREF,
  buildServiceTiles,
  getServiceHref,
  getServiceRequestHref,
} from "@/lib/storefront/util.services";
import { resolveCategoryIcon } from "@/lib/utils/util.category-icon";

import { ProductGallery } from "../../product/[productId]/product-gallery";

interface ServicePageProps {
  /** `service` is the slug, or the id on a link made from the dashboard. */
  params: Promise<{ slug: string; service: string }>;
}

export const unstable_dynamicStaleTime = 300;

const loadServicePage = async ({ params }: ServicePageProps) => {
  const { slug, service: token } = await params;
  const store = await getStoreBySlug(slug);
  if (!store) return null;
  const services = await loadServices(store.id);
  const service =
    services.find((one) => one.slug === token) ?? services.find((one) => one.id === token);
  return service ? { store, service, services, token } : null;
};

export const generateMetadata = async (props: ServicePageProps): Promise<Metadata> => {
  const [page, t, locale] = await Promise.all([
    loadServicePage(props),
    getTranslations("storefront.services"),
    getLocale(),
  ]);
  if (!page) return {};
  const { store, service } = page;
  const [image] = service.images;

  return generateStoreMetadata(store, {
    title: `${service.name} | ${store.name}`,
    description:
      service.description ?? t("metaDescription", { store: store.name, services: service.name }),
    path: getServiceHref(service.slug),
    image: image ? { url: image, alt: service.name } : null,
    locale,
  });
};

const ServicePage = async (props: ServicePageProps) => {
  const [page, t] = await Promise.all([
    loadServicePage(props),
    getTranslations("storefront.services"),
  ]);
  if (!page) notFound();
  const { store, service, services, token } = page;
  const href = getServiceHref(service.slug);
  if (token !== service.slug) permanentRedirect(getStorefrontUrl(store.slug, href));

  const others = services.filter(({ id }) => id !== service.id);
  const request = (
    <Button
      size="xl"
      className="w-full"
      render={<StorefrontLink href={getServiceRequestHref(service.slug)} />}
    >
      {t("request")}
    </Button>
  );

  return (
    <>
      <JsonLd
        data={[
          generateServiceSchema(store, { ...service, path: href }),
          generateBreadcrumbSchema(store, [
            { name: store.name, url: getCanonicalUrl(store.slug) },
            { name: t("title"), url: getCanonicalUrl(store.slug, SERVICES_HREF) },
            { name: service.name },
          ]),
        ]}
      />
      <StorefrontSection spacing="tight" contentClassName="pb-8 lg:pb-12">
        <BackLink href={SERVICES_HREF}>{t("all")}</BackLink>
        <div className="mt-m grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
          <div className="min-w-0">
            <CategoryIcon icon={resolveCategoryIcon(service)} className="size-16 lg:size-20" />
            <h1 className="storefront-heading mt-l text-body-xxl text-balance hyphens-auto lg:text-display-m">
              {service.name}
            </h1>
            {service.description ? (
              <p className="mt-m max-w-prose text-body-l whitespace-pre-line text-muted-foreground">
                {service.description}
              </p>
            ) : null}
            {/* Phones: the button before the details, as on a product's page. */}
            <div className="mt-xl lg:hidden">{request}</div>
            {service.points.length > 0 ? (
              <section aria-labelledby="service-includes" className="mt-8 lg:mt-10">
                <h2 id="service-includes" className="text-body-xl font-heavy">
                  {t("includes")}
                </h2>
                <ul className="mt-m max-w-prose">
                  {service.points.map((point) => (
                    <li
                      key={point}
                      className="flex gap-m edge-b-s py-m text-body-l last:border-b-0"
                    >
                      <CheckIcon aria-hidden className="mt-1 size-5 shrink-0" />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{point}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {service.images.length > 0 ? (
              <ProductGallery
                images={service.images}
                videoUrl={null}
                productName={service.name}
                className="mt-8 lg:mt-10"
              />
            ) : null}
            <ServiceArea area={store.settings?.serviceArea} className="mt-8 lg:hidden" />
          </div>
          <aside className="max-lg:hidden">
            <div className="sticky top-28 flex flex-col gap-l corner-m border border-border p-xl">
              <p className="text-body-l font-heavy">{t("request")}</p>
              <p className="text-body-m text-muted-foreground">{t("requestHint")}</p>
              <ServiceArea area={store.settings?.serviceArea} />
              {request}
            </div>
          </aside>
        </div>
      </StorefrontSection>
      {others.length > 0 ? (
        <HomeSection title={t("more")} className="pt-0 pb-10 lg:pt-0 lg:pb-16">
          <CategoryTiles
            tiles={buildServiceTiles(others)}
            all={{ label: t("all"), href: SERVICES_HREF }}
          />
        </HomeSection>
      ) : null}
    </>
  );
};

export default ServicePage;
