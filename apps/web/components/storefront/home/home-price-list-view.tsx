"use client";

import { useTranslations } from "next-intl";

import { Badge } from "@louez/ui";
import { cn } from "@louez/utils";

import { ProductImage } from "@/components/product/product-image";
import { AvailabilityBadge } from "@/components/storefront/availability-badge";
import { useProductCardPricing } from "@/components/storefront/product/use-product-card-pricing";
import {
  type ProductCardAvailability,
  type ProductCardPeriod,
  buildProductHref,
  getStockAvailability,
  isNoteworthyAvailability,
} from "@/components/storefront/product/util.product-card";
import { Price } from "@/components/storefront/ui/price";
import { StorefrontLink } from "@/components/storefront/ui/storefront-link";
import type { StorefrontCatalogProduct } from "@/lib/storefront/storefront.types";

interface HomePriceListViewProps {
  products: StorefrontCatalogProduct[];
  period: ProductCardPeriod | null;
  availabilityByProductId?: ReadonlyMap<string, ProductCardAvailability>;
  getProductHref?: (product: StorefrontCatalogProduct) => string;
}

interface PriceRowProps {
  product: StorefrontCatalogProduct;
  href: string;
  period: ProductCardPeriod | null;
  availability: ProductCardAvailability | null;
  priority: boolean;
  /** The only row of the list: wide on desktop too, its photo beside its price. */
  isAlone: boolean;
}

const PriceRow = ({ product, href, period, availability, priority, isAlone }: PriceRowProps) => {
  const t = useTranslations("storefront");
  const pricing = useProductCardPricing(product, period);
  const current = availability ?? getStockAvailability(product);

  return (
    <StorefrontLink
      href={href}
      data-demo-target="product-link"
      className={cn(
        "group grid w-full grid-cols-[7.25rem_minmax(0,1fr)] items-center gap-4 py-3.5 sm:grid-cols-[11.25rem_minmax(0,1fr)] sm:gap-6 lg:py-zero",
        isAlone
          ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-12"
          : "lg:flex lg:flex-col lg:items-stretch lg:gap-4",
      )}
    >
      <span
        className={cn(
          "relative block h-26 overflow-hidden rounded-[6px] bg-muted sm:h-32.5",
          isAlone ? "lg:h-96" : "lg:h-70",
        )}
      >
        {/* Cut-outs on white take the grey of the box, so every product stands on the same ground. */}
        <ProductImage
          src={product.images?.[0]}
          alt=""
          sizes={`(max-width: 639px) 116px, (max-width: 1023px) 180px, ${isAlone ? "66vw" : "33vw"}`}
          priority={priority}
          inset={false}
          containerClassName="absolute inset-0 aspect-auto rounded-none"
          className="storefront-zoom object-contain mix-blend-multiply dark:mix-blend-normal"
        />
        {pricing.promoPercent > 0 ? (
          <Badge variant="promo" className="absolute start-2 top-2">
            -{pricing.promoPercent}%
          </Badge>
        ) : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body-l font-semibold hyphens-auto [overflow-wrap:anywhere] lg:text-body-xl">
          {product.name}
        </span>
        {isNoteworthyAvailability(current) && current ? (
          <AvailabilityBadge
            status={current.status}
            availableQuantity={current.availableQuantity}
            className="mt-xs self-start"
          />
        ) : null}
        <span className="mt-2 flex items-center justify-between gap-2 lg:mt-auto lg:pt-1">
          <Price
            amount={pricing.amount}
            compareAt={pricing.compareAt}
            per={pricing.per}
            label={pricing.label}
            size="lg"
            showFreeBadge
          />
          <span className="storefront-press flex min-h-11 shrink-0 items-center rounded-[6px] bg-primary px-4 text-body-m font-heavy text-primary-foreground group-hover:bg-primary/85 lg:min-h-12 lg:px-6">
            {t("home.rent")}
          </span>
        </span>
      </span>
    </StorefrontLink>
  );
};

/** Products as a price list: rows on phones, three columns on desktop, one button each. */
export const HomePriceListView = ({
  products,
  period,
  availabilityByProductId,
  getProductHref,
}: HomePriceListViewProps) => (
  <ul
    data-slot="home-price-list"
    className={cn(
      "max-lg:divide-y max-lg:divide-border max-lg:border-b max-lg:border-border",
      products.length > 1 && "lg:grid lg:grid-cols-3 lg:gap-x-6 lg:gap-y-12",
    )}
  >
    {products.map((product, index) => (
      <li key={product.id} className="flex" data-product-id={product.id}>
        <PriceRow
          product={product}
          href={getProductHref ? getProductHref(product) : buildProductHref(product, period)}
          period={period}
          availability={availabilityByProductId?.get(product.id) ?? null}
          priority={index < 3}
          isAlone={products.length === 1}
        />
      </li>
    ))}
  </ul>
);
