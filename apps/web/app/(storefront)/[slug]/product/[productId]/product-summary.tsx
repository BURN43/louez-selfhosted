"use client";

import { useTranslations } from "next-intl";

import type { CancellationPolicy } from "@louez/types";
import { Badge } from "@louez/ui";
import {
  applyProductPromotion,
  getProductDeliveryBadge,
  isFixedPriceProduct,
  pricingModeToMinutes,
  type PricingSegment,
} from "@louez/utils";

import { GoogleRatingPill } from "@/components/storefront/home/google-rating-pill";
import { ProductDeliveryBadge } from "@/components/storefront/product/product-delivery-badge";
import { CancellationPolicyNotice } from "@/components/storefront/ui/cancellation-policy-notice";
import { Price } from "@/components/storefront/ui/price";

import type { ProductPageBooking, ProductPageProduct } from "@/lib/storefront/product-page.loader";
import { getSeasonalHeadline } from "@/lib/utils/util.storefront-seasonal-pricing";
import { usePricingNow } from "@/hooks/use-pricing-now";
import {
  useDiscountVisibility,
  useStoreDeliveryAvailability,
  useStoreTimezone,
} from "@/contexts/store-context";

import { usePeriodLabel } from "@/hooks/use-period-label";

export interface ProductRatingSummary {
  rating: number;
  reviewCount: number | null;
  href: string | null;
}

interface ProductSummaryProps {
  product: ProductPageProduct;
  ratingSummary?: ProductRatingSummary | null;
  cancellationPolicy?: CancellationPolicy | null;
  seasonalSegments?: PricingSegment[];
  rentalPrice?: number;
  /** Length of the selected period, to average a rate across seasons. */
  rentalMinutes?: number;
  booking: Pick<ProductPageBooking, "isAvailable" | "unavailableReason" | "maxQuantity">;
}

/** Title, base rate, stock: what a visitor reads first. */
export const ProductSummary = ({
  product,
  ratingSummary,
  cancellationPolicy,
  booking,
  seasonalSegments,
  rentalPrice,
  rentalMinutes,
}: ProductSummaryProps) => {
  const t = useTranslations("storefront.product");
  const formatPeriodLabel = usePeriodLabel();
  const ts = useTranslations("storefront.seasonalPricing");
  const timezone = useStoreTimezone();
  const now = usePricingNow();
  const isDiscountVisible = useDiscountVisibility();
  const deliveryAvailability = useStoreDeliveryAvailability();
  const headline = getSeasonalHeadline(product, seasonalSegments, rentalPrice, {
    timezone,
    rentalMinutes,
  });
  const offer = applyProductPromotion(headline.amount, product.promotion, timezone, now);
  const showsOffer = offer.promotion && isDiscountVisible(offer.promotion.percentage);
  const isFixed = isFixedPriceProduct(product);
  const per = isFixed
    ? null
    : formatPeriodLabel(
        product.basePeriodMinutes && product.basePeriodMinutes > 0
          ? product.basePeriodMinutes
          : pricingModeToMinutes(product.pricingMode),
      );

  const suffix = isFixed ? t("fixedPricingLabel") : per ? t("perUnit", { period: per }) : null;
  const deliveryBadge = getProductDeliveryBadge(product.deliveryMode, deliveryAvailability);

  return (
    <div className="flex flex-col gap-s">
      <h1 className="storefront-heading text-body-xxl text-balance lg:text-display-m">
        {product.name}
      </h1>
      <div className="flex flex-wrap items-baseline gap-x-m gap-y-xs">
        {headline.mode === "from" ? (
          <span className="text-body-m text-muted-foreground">{ts("from")}</span>
        ) : null}
        <Price
          amount={offer.subtotal}
          compareAt={showsOffer ? headline.amount : null}
          label={suffix}
          size="xl"
          showFreeBadge
        />
        {showsOffer && <Badge variant="promo">−{offer.promotion?.percentage}%</Badge>}
      </div>
      {headline.mode === "season" ? (
        <p className="text-body-m text-muted-foreground">
          {headline.seasonName ?? ts("baseSeason")}
        </p>
      ) : headline.mode === "period" ? (
        <p className="text-body-m text-muted-foreground">{ts("averageRate")}</p>
      ) : null}
      {ratingSummary || deliveryBadge || !booking.isAvailable ? (
        <div className="flex flex-wrap items-center gap-m">
          {ratingSummary ? (
            <GoogleRatingPill
              rating={ratingSummary.rating}
              reviewCount={ratingSummary.reviewCount}
              href={ratingSummary.href}
            />
          ) : null}
          <ProductDeliveryBadge deliveryMode={product.deliveryMode} />
          {!booking.isAvailable ? (
            <Badge variant="failed">
              {t(`unavailableReason.${booking.unavailableReason ?? "unavailable"}`)}
            </Badge>
          ) : null}
        </div>
      ) : null}
      <CancellationPolicyNotice policy={cancellationPolicy} variant="badge" className="w-fit" />
    </div>
  );
};
