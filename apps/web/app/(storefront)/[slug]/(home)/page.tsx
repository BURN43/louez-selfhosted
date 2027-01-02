import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getLocale, getTranslations } from "next-intl/server";

import { GoogleReviewsSection } from "@/components/storefront/google-reviews-section";
import { CategoryTiles } from "@/components/storefront/home/category-tiles";
import { HomeInventory } from "@/components/storefront/home/home-inventory";
import { HomeSearch } from "@/components/storefront/home/home-search";
import { HomeSection } from "@/components/storefront/home/home-section";
import { HomeService } from "@/components/storefront/home/home-service";
import { StoreHero } from "@/components/storefront/home/store-hero";
import { StoreLocation } from "@/components/storefront/home/store-location";
import { PageTracker } from "@/components/storefront/page-tracker";
import { getEffectiveReservationMode } from "@/lib/reservation-mode";
import {
  JsonLd,
  generateLocalBusinessSchema,
  generateStoreMetadata,
  generateWebSiteSchema,
} from "@/lib/seo";
import { loadCatalogCategories } from "@/lib/storefront/catalog.queries";
import { getStoreBySlug } from "@/lib/storefront/get-store-by-slug";
import { loadHomePage } from "@/lib/storefront/home.queries";
import { sanitizeRichTextHtml } from "@/lib/util.rich-text";
import { loadServices } from "@/lib/storefront/services.queries";
import { SERVICES_HREF, buildServiceTiles } from "@/lib/storefront/util.services";
import { resolveStoreContactChannels } from "@/lib/storefront/util.store-contact";
import { buildHomeSeo, listRentableCategoryNames } from "@/lib/storefront/util.store-seo-text";
import { buildOpeningHoursSpecification } from "@/lib/utils/util.opening-hours";
import { resolveStoreHeroHeading } from "@/lib/utils/util.store-hero";
import { getStorePeriodRules } from "@/lib/utils/util.store-period-rules";

interface StorefrontPageProps {
  params: Promise<{ slug: string }>;
}

// Keep public browse pages in the router cache for five minutes.
export const unstable_dynamicStaleTime = 300;

export const generateMetadata = async ({ params }: StorefrontPageProps): Promise<Metadata> => {
  const { slug } = await params;
  const [store, t, locale] = await Promise.all([
    getStoreBySlug(slug),
    getTranslations("storefront.meta"),
    getLocale(),
  ]);

  if (!store) {
    return { title: t("storeNotFound") };
  }

  const { categories } = await loadCatalogCategories(store.id);

  return generateStoreMetadata(store, {
    ...buildHomeSeo({
      ...store,
      categoryNames: listRentableCategoryNames(categories),
      locale,
      t,
    }),
    locale,
  });
};

const StorefrontPage = async ({ params }: StorefrontPageProps) => {
  const { slug } = await params;
  const [t, tHome, tServices, locale] = await Promise.all([
    getTranslations("storefront.hero"),
    getTranslations("storefront.home"),
    getTranslations("storefront.services"),
    getLocale(),
  ]);
  const data = await loadHomePage(slug);

  if (!data) {
    notFound();
  }

  const { store, settings, theme, heroImages, tagline, categoryTiles, products, place, sections } =
    data;
  const services = await loadServices(store.id);
  const rules = getStorePeriodRules(settings);
  const heading = resolveStoreHeroHeading({
    heroHeading: theme.heroHeading,
    storeName: store.name,
    categoryNames: categoryTiles.map((tile) => tile.name),
  });

  return (
    <>
      <PageTracker page="home" />
      <JsonLd
        data={[
          generateLocalBusinessSchema(store, {
            openingHoursSpecification: buildOpeningHoursSpecification(settings.businessHours),
            mapUrl: place.details?.mapsUrl,
          }),
          generateWebSiteSchema(store, locale),
        ]}
      />

      <StoreHero
        heading={heading.kind === "custom" ? heading.text : t(heading.kind, heading.values)}
        tagline={tagline ? sanitizeRichTextHtml(tagline) : null}
        images={heroImages}
      >
        <HomeSearch rules={rules} />
      </StoreHero>

      {categoryTiles.length > 0 ? (
        <HomeSection title={tHome("categoriesLabel")}>
          <CategoryTiles tiles={categoryTiles} />
        </HomeSection>
      ) : null}

      <HomeInventory products={products} />

      {services.length > 0 ? (
        <HomeSection title={tServices("title")} className="pt-0 pb-10 lg:pt-0 lg:pb-16">
          <CategoryTiles
            tiles={buildServiceTiles(services)}
            all={{ label: tServices("all"), href: SERVICES_HREF }}
          />
        </HomeSection>
      ) : null}

      {sections.reviews && place.showReviews && place.details ? (
        <GoogleReviewsSection details={place.details} />
      ) : null}

      {sections.map && store.address ? (
        <StoreLocation
          name={store.name}
          address={store.address}
          contact={resolveStoreContactChannels(store)}
          latitude={store.latitude}
          longitude={store.longitude}
        />
      ) : null}

      {sections.reassurance ? (
        <HomeService
          businessHours={settings.businessHours}
          timezone={settings.timezone}
          address={store.address}
          hasDelivery={Boolean(settings.delivery?.enabled)}
          isRequest={getEffectiveReservationMode(store) === "request"}
        />
      ) : null}
    </>
  );
};

export default StorefrontPage;
