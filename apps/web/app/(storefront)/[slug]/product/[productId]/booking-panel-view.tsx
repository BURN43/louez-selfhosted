"use client";
import { type ReactNode, type Ref, useRef } from "react";
import { CalendarIcon, CheckIcon, ShoppingBagIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CancellationPolicy } from "@louez/types";
import { Button } from "@louez/ui";
import {
  billedWindowMinutes,
  calculateDurationMinutes,
  isFixedPriceProduct,
  pricingModeToMinutes,
} from "@louez/utils";
import { useStoreTimezone } from "@/contexts/store-context";
import { useScrolledPast } from "@/hooks/use-scrolled-past";
import { usePricingNow } from "@/hooks/use-pricing-now";
import { usePeriodLabel } from "@/hooks/use-period-label";
import type { RentalPeriodValue } from "@/components/storefront/date-picker/core/types";
import { BookingAttributeSelects } from "@/components/storefront/product/booking-attribute-selects";
import { ExtrasList } from "@/components/storefront/product/extras-list";
import { PaymentMethodBadges } from "@/components/storefront/product/payment-method-badges";
import { ProductBottomBar } from "@/components/storefront/product/product-bottom-bar";
import { QuantityStepper } from "@/components/storefront/product/quantity-stepper";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import type { ProductPageBooking, ProductPageProduct } from "@/lib/storefront/product-page.loader";
import type { AccessoryLink } from "@/lib/storefront/storefront.types";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";
import { parseStorefrontDecimal } from "@/lib/utils/util.storefront-product-pricing";
import {
  getSeasonalCalendarPricing,
  getSeasonalDurationParts,
} from "@/lib/utils/util.storefront-seasonal-pricing";
import { BookingPeriodField } from "./booking-period-field";
import { ProductSummary, type ProductRatingSummary } from "./product-summary";
import { PriceSummary } from "./price-summary";
import type { BookingPrice } from "./use-booking-price";

export interface BookingPanelViewProps {
  product: ProductPageProduct;
  booking: ProductPageBooking;
  information: ReactNode;
  period: RentalPeriodValue | null;
  periodRules: RentalPeriodRules;
  /** The product the period picker checks the stock of; the live page only. */
  periodProductId?: string;
  periodFieldRef?: Ref<HTMLDivElement>;
  isPeriodOpen: boolean;
  setIsPeriodOpen: (open: boolean) => void;
  setPeriodOverride: (period: RentalPeriodValue) => void;
  quantity: number;
  maxQuantity: number | null;
  isSelectionUnavailable?: boolean;
  setRequestedQuantity: (quantity: number) => void;
  attributeValues: Record<string, string[]>;
  selectedAttributes: Record<string, string>;
  setSelectedAttributes: (attributes: Record<string, string>) => void;
  selectionHint?: string;
  /** Required accessories shown read-only inside the booking card. */
  accessories: AccessoryLink[];
  /** Optional accessories selected in the complementary section below. */
  selectedOptionalExtras?: AccessoryLink[];
  /** The store's extras, right above the price they change. */
  extrasPicker?: ReactNode;
  price: BookingPrice;
  isFirstCheck?: boolean;
  ctaLabel: string;
  isCtaDisabled?: boolean;
  blockedReason?: string | null;
  handleReserve: () => void;
  ratingSummary?: ProductRatingSummary | null;
  cancellationPolicy?: CancellationPolicy | null;
  /** Store-relative `/contact?...` href when quote requests are available. */
  quoteHref?: string | null;
  /** Show Visa/Mastercard/Apple Pay/Google Pay badges when online payment is active. */
  showPaymentMethods?: boolean;
}

/** Shared booking column; availability, cart writes and analytics stay in its container. */
export const BookingPanelView = ({
  product,
  booking,
  information,
  period,
  periodRules,
  periodProductId,
  periodFieldRef,
  isPeriodOpen,
  setIsPeriodOpen,
  setPeriodOverride,
  quantity,
  maxQuantity,
  isSelectionUnavailable,
  setRequestedQuantity,
  attributeValues,
  selectedAttributes,
  setSelectedAttributes,
  selectionHint,
  accessories,
  selectedOptionalExtras = [],
  extrasPicker,
  price,
  isFirstCheck,
  ctaLabel,
  isCtaDisabled,
  blockedReason,
  handleReserve,
  ratingSummary,
  cancellationPolicy,
  quoteHref,
  showPaymentMethods = false,
}: BookingPanelViewProps) => {
  const t = useTranslations();
  const formatPeriodLabel = usePeriodLabel();
  const promotionTimezone = useStoreTimezone();
  const promotionNow = usePricingNow();
  const actionRef = useRef<HTMLDivElement>(null);
  const isActionPast = useScrolledPast(actionRef);
  const hasAxes = booking.attributeAxes.length > 0;
  const isFixed = isFixedPriceProduct(product);
  const basePeriodMinutes =
    product.basePeriodMinutes && product.basePeriodMinutes > 0
      ? product.basePeriodMinutes
      : pricingModeToMinutes(product.pricingMode);
  const basePer = isFixed ? null : formatPeriodLabel(basePeriodMinutes);
  const billedMinutes = period
    ? price.billedWindow
      ? billedWindowMinutes(price.billedWindow)
      : calculateDurationMinutes(period.start, period.end)
    : 0;
  const rateUnits = isFixed ? 0 : billedMinutes / basePeriodMinutes;
  // The length billed: the calendar days when the pickup day is not billed.
  const durationLabel = isFixed
    ? t("storefront.product.fixedPricingLabel")
    : period
      ? getSeasonalDurationParts(billedMinutes)
          .map((part) => formatPeriodLabel(part, { alwaysShowCount: true }))
          .join(" ")
      : null;

  const isPeriodFree =
    period !== null &&
    !isFirstCheck &&
    !isSelectionUnavailable &&
    !blockedReason &&
    (maxQuantity === null || maxQuantity > 0);
  const ActionIcon = period ? ShoppingBagIcon : CalendarIcon;

  return (
    <>
      <div className="flex min-w-0 flex-col gap-l lg:sticky lg:top-28 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ProductSummary
          product={product}
          ratingSummary={ratingSummary}
          cancellationPolicy={cancellationPolicy}
          booking={booking}
          seasonalSegments={price.seasonalSegments}
          rentalPrice={
            price.isPriced
              ? (price.promotion?.originalSubtotal ?? price.subtotal) / quantity
              : undefined
          }
          rentalMinutes={period ? calculateDurationMinutes(period.start, period.end) : undefined}
        />
        <BookingPeriodField
          seasonalPricing={getSeasonalCalendarPricing(product, {
            timezone: promotionTimezone,
            now: promotionNow,
          })}
          ref={periodFieldRef}
          value={period}
          onChange={setPeriodOverride}
          open={isPeriodOpen}
          onOpenChange={setIsPeriodOpen}
          rules={periodRules}
          productId={periodProductId}
        />

        {period ? (
          <p role="status" className="flex min-h-6 items-center gap-m text-body-m">
            {isFirstCheck ? (
              <span className="text-muted-foreground">
                {t("storefront.product.booking.checking")}
              </span>
            ) : isPeriodFree ? (
              <span className="flex items-center gap-m font-heavy text-success-ink">
                <CheckIcon aria-hidden className="size-5" />
                {t("storefront.product.booking.freeForPeriod")}
              </span>
            ) : (
              <span className="text-destructive-ink">
                {blockedReason ?? t("storefront.dateSelection.availabilityUnavailable")}
              </span>
            )}
          </p>
        ) : null}

        {hasAxes ? (
          <BookingAttributeSelects
            axes={booking.attributeAxes}
            values={attributeValues}
            selected={selectedAttributes}
            onChange={setSelectedAttributes}
            hint={selectionHint}
          />
        ) : null}

        {/* One unit to rent: nothing to choose. */}
        {maxQuantity === 1 ? null : (
          <QuantityStepper
            value={quantity}
            max={maxQuantity}
            onChange={setRequestedQuantity}
            disabled={isSelectionUnavailable}
            hint={
              isFirstCheck
                ? t("storefront.product.booking.checking")
                : period && maxQuantity !== null
                  ? t("storefront.product.booking.availableForDates", {
                      count: maxQuantity,
                    })
                  : undefined
            }
          />
        )}

        <ExtrasList accessories={accessories} quantity={quantity} />

        {selectedOptionalExtras.length > 0 ? (
          <div className="flex items-center justify-between gap-m edge-y-s py-m text-body-m">
            <span className="flex min-w-0 items-center gap-s font-medium">
              <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">
                {t("storefront.product.complementaryAccessories.selectedCount", {
                  count: selectedOptionalExtras.length,
                })}
              </span>
            </span>
            <a
              href="#complementary-accessories"
              className="inline-flex min-h-11 shrink-0 items-center font-medium underline underline-offset-4"
            >
              {t("storefront.product.complementaryAccessories.edit")}
            </a>
          </div>
        ) : null}

        {extrasPicker}

        <PriceSummary
          price={price}
          seasons={product.seasonalPricings}
          durationLabel={durationLabel}
          rate={{ amount: parseStorefrontDecimal(product.price) ?? 0, quantity, units: rateUnits }}
          baseDeposit={(parseStorefrontDecimal(product.deposit) ?? 0) * quantity}
        />

        <div ref={actionRef} className="flex flex-col gap-m">
          <Button
            data-demo-target="product-reserve"
            size="xl"
            className="h-14 w-full gap-l text-body-l"
            onClick={handleReserve}
            disabled={isCtaDisabled}
          >
            <ActionIcon aria-hidden className="size-5.5" />
            {ctaLabel}
          </Button>
          {blockedReason && !period ? (
            <p className="text-body-s text-muted-foreground">{blockedReason}</p>
          ) : null}
          {quoteHref ? (
            <Button
              variant="outline"
              size="xl"
              className="h-13 w-full"
              render={<StorefrontLink href={quoteHref} />}
            >
              {t("storefront.product.askForQuote")}
            </Button>
          ) : null}
          {showPaymentMethods ? <PaymentMethodBadges className="pt-xs" /> : null}
        </div>
        {information ? <div className="mt-l flex flex-col gap-xl">{information}</div> : null}
      </div>

      <ProductBottomBar
        isVisible={isActionPast}
        amount={price.isPriced ? price.total : (parseStorefrontDecimal(product.price) ?? 0)}
        label={
          isFixed
            ? t("storefront.product.fixedPricingLabel")
            : price.isPriced
              ? durationLabel
              : basePer
                ? t("storefront.product.perUnit", { period: basePer })
                : null
        }
        blockedReason={blockedReason}
      >
        <Button
          size="xl"
          className="min-w-0 flex-1 gap-m"
          onClick={handleReserve}
          disabled={isCtaDisabled}
        >
          <ActionIcon aria-hidden className="size-5" />
          <span className="truncate">{ctaLabel}</span>
        </Button>
      </ProductBottomBar>
    </>
  );
};
