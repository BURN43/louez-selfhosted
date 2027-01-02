import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getLocale, getTranslations } from "next-intl/server";

import { GoogleReviewsSection } from "@/components/storefront/google-reviews-section";
import { GoogleRatingPill } from "@/components/storefront/home/google-rating-pill";
import { CategoryTiles } from "@/components/storefront/home/category-tiles";
import { HomeInventory } from "@/components/storefront/home/home-inventory";
import { HomePeriodSearch } from "@/components/storefront/home/home-period-search";
import { StoreHero } from "@/components/storefront/home/store-hero";
import { StoreLocation } from "@/components/storefront/home/store-location";
import { StorePracticalInfo } from "@/components/storefront/home/store-practical-info";
import { StoreReassurance } from "@/components/storefront/home/store-reassurance";
import { PageTracker } from "@/components/storefront/page-tracker";
import { StoreStatusBadge } from "@/components/storefront/store-status-badge";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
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
  const [t, locale] = await Promise.all([getTranslations("storefront.hero"), getLocale()]);
  const data = await loadHomePage(slug);

  if (!data) {
    notFound();
  }

  const {
    store,
    settings,
    theme,
    heroImages,
    tagline,
    status,
    categoryTiles,
    inventory,
    reassurance,
    place,
    sections,
  } = data;
  const ratingHref = place.showReviews ? "#reviews" : (place.details?.mapsUrl ?? null);
  const rules = getStorePeriodRules(settings);
  const heading = resolveStoreHeroHeading({
    heroHeading: theme.heroHeading,
    storeName: store.name,
    categoryNames: categoryTiles.map((tile) => tile.name),
  });
  const showsRating = sections.reviews && place.rating !== null;
  const showsReassurance = sections.reassurance && reassurance.length > 0;
  const practicalInfo =
    status || showsRating || showsReassurance ? (
      <StorePracticalInfo
        badges={
          status || showsRating ? (
            <>
              <StoreStatusBadge
                businessHours={settings.businessHours}
                timezone={settings.timezone}
                initialStatus={status}
              />
              {sections.reviews && place.rating !== null ? (
                <GoogleRatingPill
                  rating={place.rating}
                  reviewCount={place.reviewCount}
                  href={ratingHref}
                />
              ) : null}
            </>
          ) : undefined
        }
        reassurance={showsReassurance ? <StoreReassurance items={reassurance} /> : undefined}
      />
    ) : undefined;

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
        defaultLine={t(
          getEffectiveReservationMode(store) === "payment" ? "linePayment" : "lineRequest",
        )}
        images={heroImages}
      >
        <HomePeriodSearch rules={rules} />
      </StoreHero>

      {/* A single category leads where the products below already are. */}
      {categoryTiles.length > 1 ? (
        <StorefrontSection spacing="none" className="pt-5 lg:pt-4">
          <CategoryTiles tiles={categoryTiles} />
        </StorefrontSection>
      ) : null}

      <HomeInventory inventory={inventory} rules={rules} />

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
          practicalInfo={practicalInfo}
        />
      ) : practicalInfo ? (
        <StorefrontSection>{practicalInfo}</StorefrontSection>
      ) : null}
    </>
  );
};

export default StorefrontPage;
