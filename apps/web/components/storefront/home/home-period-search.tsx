"use client";

import { useRouter } from "next/navigation";

import { HomePeriodSearchView } from "@/components/storefront/home/home-period-search-view";

import type { RentalPeriodValue } from "@/components/storefront/date-picker/core/types";
import { useCartActions, useCartState } from "@/contexts/cart-context";
import { useStorefrontBasePath } from "@/contexts/store-context";
import { resolveStorefrontHref } from "@/lib/util.storefront-href";
import { parseRentalPeriod, type RentalPeriodRules } from "@/lib/utils/util.rental-period";

interface HomePeriodSearchProps {
  rules: RentalPeriodRules;
}

/**
 * The hero's period button. The period becomes the cart's, then the visitor
 * lands on the catalog filtered on those dates.
 */
export const HomePeriodSearch = ({ rules }: HomePeriodSearchProps) => {
  const router = useRouter();
  const basePath = useStorefrontBasePath() ?? "";
  const { period } = useCartState();
  const { setPeriod } = useCartActions();

  const search = (next: RentalPeriodValue) => {
    const startDate = next.start.toISOString();
    const endDate = next.end.toISOString();
    setPeriod(startDate, endDate);
    const params = new URLSearchParams({ startDate, endDate });
    router.push(resolveStorefrontHref(basePath, `/catalog?${params.toString()}`));
  };

  return (
    <HomePeriodSearchView
      rules={rules}
      value={period ? parseRentalPeriod(period.startDate, period.endDate) : null}
      onChange={search}
    />
  );
};
