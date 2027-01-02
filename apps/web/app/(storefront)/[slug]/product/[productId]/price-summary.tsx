"use client";

import { HelpTip } from "@/components/storefront/ui/help-tip";
import {
  DescriptionDetails,
  DescriptionItem,
  DescriptionList,
  DescriptionTerm,
} from "@louez/ui/components/description-list";
import type { SeasonalPricingConfig } from "@louez/utils";

import { useTranslations } from "next-intl";

import { useStore, useStorePickupDayUnbilledRule } from "@/contexts/store-context";
import { Price } from "@/components/storefront/ui/price";
import { ProductFacts } from "@/components/storefront/product/product-facts";
import { BillingDetail } from "@/components/storefront/product/billing-detail";
import { SeasonSwatch } from "@/components/storefront/ui/season-swatch";
import {
  getSeasonToneMap,
  getSeasonalPriceShares,
} from "@/lib/utils/util.storefront-seasonal-pricing";

import type { BookingPrice } from "./use-booking-price";

interface PriceSummaryProps {
  price: BookingPrice;
  /** The product's seasons, so the price split matches the calendar colours. */
  seasons?: SeasonalPricingConfig[];
  /** Rented duration ("3 jours") or "Forfait", shown next to the subtotal. */
  durationLabel: string | null;
  /** What the subtotal multiplies: shown as "2 jours × 40 €" when it does. */
  rate: { amount: number; quantity: number; units: number };
  /** The product's own deposit, shown before there is anything to price. */
  baseDeposit: number;
}

/**
 * What the cart will show for this selection: subtotal, the discount that
 * applied, each extra, the total — and the deposit on its own line, since
 * it is a hold on the card and never part of the total.
 */
export const PriceSummary = ({
  price,
  seasons,
  durationLabel,
  rate,
  baseDeposit,
}: PriceSummaryProps) => {
  const t = useTranslations("storefront.product");
  const ts = useTranslations("storefront.seasonalPricing");
  const tCart = useTranslations("storefront.cart");
  const { onlinePaymentEnabled = true } = useStore();
  const pickupDayUnbilledRule = useStorePickupDayUnbilledRule();

  if (!price.isPriced) {
    return (
      <ProductFacts
        facts={
          baseDeposit > 0
            ? [{ label: t("deposit"), value: <Price amount={baseDeposit} size="sm" /> }]
            : []
        }
      />
    );
  }

  // Several seasons split the subtotal: they read as its detail lines rather
  // than as a block of their own, so the card keeps one column of amounts.
  const shares = getSeasonalPriceShares(price.seasonalSegments ?? [], getSeasonToneMap(seasons));

  // Tiers, seasons and prorated rates do not multiply out: they keep the plain duration.
  const isPlainRate =
    rate.units > 0 &&
    Math.abs(rate.units * rate.amount * rate.quantity - price.subtotal) < 0.005 &&
    price.discountPercent === null;
  // The subtotal is the total while nothing else joins it.
  const hasTotal = price.extras.length > 0 || price.discountPercent !== null || shares.length > 1;

  return (
    <div className="flex flex-col gap-l">
      <DescriptionList className="[&>*]:edge-b-s [&>*]:py-3 gap-zero">
        <DescriptionItem>
          <DescriptionTerm>
            {durationLabel ?? t("subtotal")}
            {isPlainRate ? (
              <>
                {" × "}
                <Price
                  amount={rate.amount}
                  size="sm"
                  className="text-inherit [&>data]:font-regular"
                />
                {rate.quantity > 1 ? ` × ${rate.quantity}` : null}
              </>
            ) : null}
            <BillingDetail detail={price.billingDetail} className="mt-xs" />
            {price.billedWindow && pickupDayUnbilledRule ? (
              <span
                className="mt-xs block text-body-s text-muted-foreground"
                data-slot="pickup-day-unbilled"
              >
                {t("booking.pickupDayUnbilled", { time: pickupDayUnbilledRule.cutoffTime })}
              </span>
            ) : null}
          </DescriptionTerm>
          <DescriptionDetails>
            <Price
              amount={price.subtotal}
              compareAt={price.discountPercent !== null ? price.originalSubtotal : null}
              size="sm"
            />
          </DescriptionDetails>
        </DescriptionItem>
        {shares.length > 1
          ? shares.map((share) => (
              <DescriptionItem key={share.id}>
                <DescriptionTerm className="flex min-w-0 items-center gap-m text-body-s">
                  <SeasonSwatch toneIndex={share.toneIndex} />
                  <span className="truncate">{share.name ?? ts("baseSeason")}</span>
                </DescriptionTerm>
                <DescriptionDetails className="text-body-s">
                  <Price amount={share.subtotal} size="sm" className="text-muted-foreground" />
                </DescriptionDetails>
              </DescriptionItem>
            ))
          : null}
        {price.discountPercent !== null ? (
          <DescriptionItem>
            <DescriptionTerm className="text-success">
              {t("tieredPricing.discountApplied", { percent: price.discountPercent })}
            </DescriptionTerm>
            <DescriptionDetails className="inline-flex items-baseline gap-xxs text-success">
              −
              <Price
                amount={price.originalSubtotal - price.subtotal}
                size="sm"
                className="text-success"
              />
            </DescriptionDetails>
          </DescriptionItem>
        ) : null}
        {price.extras.map((extra) => (
          <DescriptionItem key={extra.id}>
            <DescriptionTerm className="min-w-0 truncate">
              {extra.name}
              {extra.quantity > 1 ? ` ×${extra.quantity}` : null}
            </DescriptionTerm>
            <DescriptionDetails>
              <Price amount={extra.amount} size="sm" showFreeBadge />
            </DescriptionDetails>
          </DescriptionItem>
        ))}
        {hasTotal ? (
          <DescriptionItem emphasis="total">
            <DescriptionTerm className="text-body-l">{t("total")}</DescriptionTerm>
            <DescriptionDetails>
              <Price amount={price.total} size="lg" />
            </DescriptionDetails>
          </DescriptionItem>
        ) : null}
        {price.deposit > 0 ? (
          <DescriptionItem>
            <DescriptionTerm className="inline-flex items-center gap-xs">
              {t("booking.depositHold")}
              <HelpTip label={t("booking.depositHold")}>
                {onlinePaymentEnabled ? t("booking.depositNotCharged") : tCart("depositNote")}
              </HelpTip>
            </DescriptionTerm>
            <DescriptionDetails>
              <Price amount={price.deposit} size="sm" />
            </DescriptionDetails>
          </DescriptionItem>
        ) : null}
      </DescriptionList>
    </div>
  );
};
