"use client";
import type { ReactNode } from "react";
import { ChevronLeftIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { SeasonalRatesDisplay } from "@/components/storefront/product/seasonal-rates-display";
import { PricingTiersDisplay } from "@/components/storefront/pricing-tiers-display";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import type { ProductPageProduct } from "@/lib/storefront/product-page.loader";
import {
  buildCategoryBrowseHref,
  getCategoryToken,
} from "@/lib/utils/util.category-browse-entries";
import { ProductGallery } from "./product-gallery";

/** The product page layout, shared with local previews. */
export const ProductPageContent = ({
  product,
  bookingColumn,
  complementaryAccessories,
  relatedProducts,
  catalogHref = "/catalog",
  getNavigationHref,
  allowLightbox = true,
}: {
  product: ProductPageProduct;
  /** Placed in the grid's second column by its own classes. */
  bookingColumn: ReactNode;
  complementaryAccessories?: ReactNode;
  relatedProducts: ReactNode;
  catalogHref?: string;
  getNavigationHref?: (href: string) => string;
  allowLightbox?: boolean;
}) => {
  const t = useTranslations("storefront.catalog");
  const parent = product.category
    ? {
        href: buildCategoryBrowseHref(getCategoryToken(product.category)),
        label: product.category.name,
      }
    : { href: catalogHref, label: t("allProducts") };
  const hasRates = product.seasonalPricings.length > 0 || product.pricingTiers.length > 0;

  return (
    <StorefrontSection spacing="none" className="pb-9 lg:pt-7 lg:pb-16">
      <StorefrontLink
        href={getNavigationHref?.(parent.href) ?? parent.href}
        data-slot="back-link"
        className="-ms-xs inline-flex min-h-11 max-w-full items-center gap-m text-body-m lg:hidden"
      >
        <ChevronLeftIcon aria-hidden className="size-5.5 shrink-0" />
        <span className="truncate">{parent.label}</span>
      </StorefrontLink>

      <div className="grid min-w-0 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-x-14 lg:gap-y-9">
        <ProductGallery
          allowLightbox={allowLightbox}
          images={product.images}
          videoUrl={product.videoUrl}
          productName={product.name}
          className="lg:col-start-1 lg:row-start-1"
        />

        {bookingColumn}

        {hasRates ? (
          <div className="mt-l lg:col-start-1 lg:row-start-2 lg:mt-zero">
            {product.seasonalPricings.length > 0 ? (
              <SeasonalRatesDisplay product={product} />
            ) : (
              <PricingTiersDisplay
                basePrice={parseFloat(product.price)}
                promotion={product.promotion}
                pricingKind={product.pricingKind}
                pricingMode={product.pricingMode}
                basePeriodMinutes={product.basePeriodMinutes}
                tiers={product.pricingTiers.map((tier) => ({
                  id: tier.id,
                  minDuration: tier.minDuration,
                  discountPercent: tier.discountPercent,
                  period: tier.period,
                  price: typeof tier.price === "number" ? String(tier.price) : (tier.price ?? null),
                  displayOrder: tier.displayOrder ?? null,
                }))}
              />
            )}
          </div>
        ) : null}
      </div>
      {complementaryAccessories}
      {relatedProducts}
    </StorefrontSection>
  );
};
