"use client";

import type { MouseEventHandler } from "react";
import { Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button, InputQuantity } from "@louez/ui";
import { FieldError } from "@louez/ui/components/field";
import { cn, isFixedPriceProduct, type StockQuantityLimit } from "@louez/utils";

import { ProductImage } from "@/components/product/product-image";
import { SeasonalPriceBreakdown } from "@/components/storefront/product/seasonal-price-breakdown";
import { BillingDetail } from "@/components/storefront/product/billing-detail";
import { MileageAllowanceLine } from "@/components/storefront/product/mileage-allowance-line";
import { ProductDeliveryBadge } from "@/components/storefront/product/product-delivery-badge";
import { getStorefrontBillingDetail } from "@/lib/utils/util.storefront-product-pricing";
import { Price } from "@/components/storefront/ui/price";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { type CartItem } from "@/contexts/cart-context";
import { useFormatPrice } from "@/hooks/use-format-price";
import { calculateCartItemPrice } from "@/lib/utils/cart-pricing";
import { getRequiredAccessoryLineMinimumQuantity } from "@/lib/utils/cart-required-accessories";

interface CartLineItemProps {
  item: CartItem;
  productHref?: string;
  onNavigate?: MouseEventHandler<HTMLAnchorElement>;
  /** What the line can reach once sibling lines took their share of stock. */
  maximumQuantity: StockQuantityLimit;
  /** Set when the line is a required accessory owned by a parent line. */
  parent?: { name: string; quantity: number };
  onQuantityChange: (lineId: string, quantity: number) => void;
  onRemove: (lineId: string) => void;
  /** Unused: the store currency is read from context. Kept for old callers. */
  currency?: string;
  globalStartDate?: string | null;
  globalEndDate?: string | null;
}

const formatAttributes = (attributes: Record<string, string> | undefined): string | null => {
  const entries = Object.entries(attributes ?? {});
  return entries.length > 0 ? entries.map(([, value]) => value).join(" · ") : null;
};

/**
 * One cart line: image, name, variant, then the quantity stepper with the
 * line total on its right. A required accessory cannot be removed or go below its minimum.
 */
export const CartLineItem = ({
  item,
  productHref = `/product/${item.productSlug ?? item.productId}`,
  onNavigate,
  maximumQuantity,
  parent,
  onQuantityChange,
  onRemove,
  globalStartDate = null,
  globalEndDate = null,
}: CartLineItemProps) => {
  const t = useTranslations("storefront.cart");
  const formatPrice = useFormatPrice();

  const priceResult = calculateCartItemPrice(item, globalStartDate, globalEndDate);
  const { subtotal, seasonalSegments } = priceResult;
  const unitPrice = subtotal / Math.max(1, item.quantity);
  const isRequiredLine = Boolean(parent);
  const minimumQuantity = parent
    ? getRequiredAccessoryLineMinimumQuantity(item, parent.quantity)
    : 1;
  const attributes = formatAttributes(item.selectedAttributes);
  const isUnavailable = Boolean(item.unavailableReason);
  const stepperMax =
    maximumQuantity === null ? undefined : Math.max(minimumQuantity, maximumQuantity);

  const amountDetail = [
    item.quantity > 1 && subtotal > 0 ? `${item.quantity} × ${formatPrice(unitPrice)}` : null,
    isFixedPriceProduct(item) ? t("fixedPrice") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={cn("flex gap-l py-xl", isUnavailable && "opacity-70")}
      data-slot="cart-line-item"
      data-line-id={item.lineId}
    >
      {/* An extra has no page of its own, nor a photo. */}
      {item.extra ? null : (
        <StorefrontLink
          href={productHref}
          onClick={onNavigate}
          className="shrink-0 self-start corner-m focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <ProductImage
            src={item.productImage}
            alt={item.productName}
            sizes="104px"
            inset={false}
            containerClassName={cn(
              "aspect-square shrink-0 rounded-none",
              isRequiredLine ? "size-14" : "size-26",
            )}
          />
        </StorefrontLink>
      )}

      <div className="flex min-w-0 flex-1 flex-col gap-m">
        <div className="flex items-start justify-between gap-l">
          <div className="min-w-0">
            {item.extra ? (
              <p className="text-body-l font-heavy hyphens-auto [overflow-wrap:anywhere]">
                {item.productName}
              </p>
            ) : (
              <StorefrontLink
                href={productHref}
                onClick={onNavigate}
                className="relative block text-body-l font-heavy underline-offset-4 hyphens-auto [overflow-wrap:anywhere] before:absolute before:inset-x-0 before:-inset-y-2.5 hover:underline"
              >
                {item.productName}
              </StorefrontLink>
            )}
            {attributes ? (
              <p className="truncate text-body-s text-muted-foreground">{attributes}</p>
            ) : null}
            {parent ? (
              <p className="truncate text-body-s text-muted-foreground">
                {t("requiredWith", { name: parent.name })}
              </p>
            ) : null}
            {amountDetail ? (
              <p className="text-body-s text-muted-foreground">{amountDetail}</p>
            ) : null}
            <MileageAllowanceLine allowance={item.mileageAllowance} />
            {item.extra ? null : (
              <ProductDeliveryBadge deliveryMode={item.deliveryMode} className="mt-xs" />
            )}
          </div>
          {!isRequiredLine ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="-me-m -mt-m size-11 shrink-0 text-muted-foreground"
              aria-label={t("removeItem", { name: item.productName })}
              onClick={() => onRemove(item.lineId)}
            >
              <Trash2Icon aria-hidden className="size-4" />
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-m">
          {/* Its rules give an extra's quantity. */}
          {item.extra ? (
            <span />
          ) : (
            <InputQuantity
              value={item.quantity}
              onChange={(quantity) => onQuantityChange(item.lineId, quantity)}
              min={minimumQuantity}
              max={stepperMax}
              ariaLabel={t("quantityOf", { name: item.productName })}
              touch
            />
          )}
          <Price
            amount={subtotal}
            size="sm"
            showFreeBadge
            freeLabel={isRequiredLine ? t("included") : undefined}
            className="shrink-0"
          />
        </div>

        {item.extra ? null : (
          <BillingDetail
            detail={getStorefrontBillingDetail(item, priceResult, globalStartDate, globalEndDate)}
          />
        )}
        <SeasonalPriceBreakdown segments={seasonalSegments} seasons={item.seasonalPricings} />

        {item.unavailableReason ? (
          <FieldError className="text-body-s">
            {t(`unavailable.${item.unavailableReason}`)}
          </FieldError>
        ) : maximumQuantity !== null && maximumQuantity > 1 && item.quantity >= maximumQuantity ? (
          <p className="text-body-s text-muted-foreground">{t("maxReached")}</p>
        ) : null}
      </div>
    </div>
  );
};
