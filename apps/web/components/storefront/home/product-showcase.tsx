"use client";

import { useRef } from "react";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Badge, Button } from "@louez/ui";

import { ProductImage } from "@/components/product/product-image";
import { AvailabilityBadge } from "@/components/storefront/availability-badge";
import type { RentalPeriodValue } from "@/components/storefront/date-picker/core/types";
import { RentalPeriodPicker } from "@/components/storefront/date-picker/rental-period-picker";
import { ProductBottomBar } from "@/components/storefront/product/product-bottom-bar";
import { ProductDeliveryBadge } from "@/components/storefront/product/product-delivery-badge";
import { ProductFacts } from "@/components/storefront/product/product-facts";
import { useProductCardPricing } from "@/components/storefront/product/use-product-card-pricing";
import {
  buildProductHref,
  getStockAvailability,
} from "@/components/storefront/product/util.product-card";
import { Price } from "@/components/storefront/ui/price";
import { RichTextHtml } from "@/components/storefront/ui/rich-text-html";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import { useCartActions, useCartState } from "@/contexts/cart-context";
import { useStorefrontBasePath } from "@/contexts/store-context";
import { useScrolledPast } from "@/hooks/use-scrolled-past";
import type { HomeShowcaseProduct } from "@/lib/storefront/home.queries";
import { resolveStorefrontHref } from "@/lib/util.storefront-href";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";
import { parseStorefrontDecimal } from "@/lib/utils/util.storefront-product-pricing";

interface ProductShowcaseProps {
  /** `description` is sanitised editor HTML. */
  product: HomeShowcaseProduct;
  rules: RentalPeriodRules;
  /** The one product of the page: its price and action follow the visitor on a phone. */
  hasBottomBar: boolean;
}

/**
 * One product in full on the home page of a small store: photos to swipe,
 * price, deposit, description and the period button, which leads to the
 * product page on those dates.
 */
export const ProductShowcase = ({ product, rules, hasBottomBar }: ProductShowcaseProps) => {
  const t = useTranslations("storefront.product");
  const router = useRouter();
  const basePath = useStorefrontBasePath() ?? "";
  const { period, isEmpty } = useCartState();
  const { setPeriod } = useCartActions();
  const pricing = useProductCardPricing(product, period);
  const availability = getStockAvailability(product);
  const actionRef = useRef<HTMLDivElement>(null);
  const isActionPast = useScrolledPast(actionRef);
  const href = buildProductHref(product, period);
  const deposit = parseStorefrontDecimal(product.deposit) ?? 0;
  const images = product.images ?? [];
  const priceLabel =
    pricing.label ??
    (pricing.per ? (period ? `/ ${pricing.per}` : t("perUnit", { period: pricing.per })) : null);

  const choosePeriod = ({ start, end }: RentalPeriodValue) => {
    const next = { startDate: start.toISOString(), endDate: end.toISOString() };
    // Lines already in the cart keep their dates; the product page opens on these.
    if (isEmpty) setPeriod(next.startDate, next.endDate);
    router.push(resolveStorefrontHref(basePath, buildProductHref(product, next)));
  };

  // Dates known, or nothing to book: the product page says the rest.
  const action =
    period || availability ? (
      <Button
        size="xl"
        className="h-14 w-full text-body-l lg:h-16"
        render={<StorefrontLink href={href} />}
      >
        {t("viewDetails")}
      </Button>
    ) : (
      <RentalPeriodPicker
        layout="button"
        value={null}
        onChange={choosePeriod}
        rules={rules}
        productId={product.id}
      />
    );

  return (
    <article className="lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-x-14">
      {images.length > 0 ? (
        <ul
          aria-label={t("gallery.label", { name: product.name })}
          tabIndex={images.length > 1 ? 0 : undefined}
          className="-mx-xl flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-xl [scrollbar-width:none] lg:mx-zero lg:scroll-px-0 lg:px-zero [&::-webkit-scrollbar]:hidden"
        >
          {images.map((src, index) => (
            <li
              key={`${src}-${index}`}
              className={
                images.length > 1 ? "w-[86%] shrink-0 snap-start lg:w-full" : "w-full shrink-0"
              }
            >
              <ProductImage
                src={src}
                alt={
                  images.length > 1
                    ? t("gallery.imageAlt", { name: product.name, index: index + 1 })
                    : product.name
                }
                sizes="(min-width: 1440px) 760px, (min-width: 1024px) 55vw, 100vw"
                inset={false}
                containerClassName="aspect-3/2 w-full rounded-none"
              />
            </li>
          ))}
        </ul>
      ) : null}

      <div className={images.length > 0 ? "mt-l lg:mt-zero" : undefined}>
        <h2 className="storefront-heading text-body-xxl lg:text-display-m">
          <StorefrontLink
            href={href}
            className="relative before:absolute before:-inset-y-2 before:inset-x-0"
          >
            {product.name}
          </StorefrontLink>
        </h2>
        <div className="mt-m flex flex-wrap items-center gap-x-m gap-y-s">
          <Price
            amount={pricing.amount}
            compareAt={pricing.compareAt}
            label={priceLabel}
            size="xl"
            showFreeBadge
          />
          {pricing.promoPercent > 0 ? (
            <Badge variant="promo">-{pricing.promoPercent}%</Badge>
          ) : null}
          {availability ? <AvailabilityBadge status={availability.status} /> : null}
          <ProductDeliveryBadge deliveryMode={product.deliveryMode} />
        </div>
        <ProductFacts
          className="mt-m"
          facts={
            deposit > 0
              ? [{ label: t("deposit"), value: <Price amount={deposit} size="sm" /> }]
              : []
          }
        />
        <div ref={actionRef} className="mt-xl">
          {action}
        </div>
        <RichTextHtml safeHtml={product.description} className="mt-xl" />
      </div>

      {hasBottomBar ? (
        <ProductBottomBar isVisible={isActionPast} amount={pricing.amount} label={priceLabel}>
          <div className="min-w-0 flex-1">{action}</div>
        </ProductBottomBar>
      ) : null}
    </article>
  );
};
