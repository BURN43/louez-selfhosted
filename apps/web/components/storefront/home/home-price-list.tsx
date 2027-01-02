"use client";

import { HomePriceListView } from "@/components/storefront/home/home-price-list-view";
import { useProductCardAvailability } from "@/components/storefront/product/use-product-card-availability";
import { useCartState } from "@/contexts/cart-context";
import type { StorefrontCatalogProduct } from "@/lib/storefront/storefront.types";

interface HomePriceListProps {
  products: StorefrontCatalogProduct[];
}

/** The home's products, priced and checked on the period the visitor picked, if any. */
export const HomePriceList = ({ products }: HomePriceListProps) => {
  const { period } = useCartState();
  const availabilityByProductId = useProductCardAvailability(products, period);

  return (
    <HomePriceListView
      products={products}
      period={period}
      availabilityByProductId={availabilityByProductId}
    />
  );
};
