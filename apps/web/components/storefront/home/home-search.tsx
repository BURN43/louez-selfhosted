"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import { HomeSearchView } from "@/components/storefront/home/home-search-view";
import { useCartActions, useCartState } from "@/contexts/cart-context";
import { useStorefrontBasePath } from "@/contexts/store-context";
import { resolveStorefrontHref } from "@/lib/util.storefront-href";
import { buildCatalogHref } from "@/lib/utils/util.rental-browse";
import { parseRentalPeriod, type RentalPeriodRules } from "@/lib/utils/util.rental-period";

interface HomeSearchProps {
  rules: RentalPeriodRules;
}

/** The home's search: the period becomes the cart's, the rest goes to the catalog's address. */
export const HomeSearch = ({ rules }: HomeSearchProps) => {
  const router = useRouter();
  const basePath = useStorefrontBasePath() ?? "";
  const { period } = useCartState();
  const { setPeriod } = useCartActions();
  const [query, setQuery] = useState("");

  const search = () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (period) {
      params.set("startDate", period.startDate);
      params.set("endDate", period.endDate);
    }
    router.push(resolveStorefrontHref(basePath, buildCatalogHref(params)));
  };

  return (
    <HomeSearchView
      rules={rules}
      query={query}
      period={period ? parseRentalPeriod(period.startDate, period.endDate) : null}
      onQueryChange={setQuery}
      onPeriodChange={({ start, end }) => setPeriod(start.toISOString(), end.toISOString())}
      onSubmit={search}
    />
  );
};
