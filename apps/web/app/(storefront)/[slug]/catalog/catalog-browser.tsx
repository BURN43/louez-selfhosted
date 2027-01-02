"use client";

import { useMemo } from "react";

import { hashKey, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { AlertCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";

import { Alert, AlertAction, AlertDescription, Button } from "@louez/ui";
import { cn } from "@louez/utils";

import { HomePriceList } from "@/components/storefront/home/home-price-list";
import { HomePriceListView } from "@/components/storefront/home/home-price-list-view";
import { PageTracker } from "@/components/storefront/page-tracker";
import { HeaderSearchCapsule } from "@/components/storefront/shell/header-search-capsule";
import { ProductGrid } from "@/components/storefront/product/product-grid";
import { ProductGridSkeleton } from "@/components/storefront/product/product-grid-skeleton";
import { useProductCardAvailability } from "@/components/storefront/product/use-product-card-availability";
import { SectionHeader } from "@/components/storefront/ui/section-header";
import { useStore } from "@/contexts/store-context";
import { catalogQueries } from "@/lib/queries/catalog.queries";
import { useStorefrontSearch } from "@/contexts/storefront-search-context";
import { storefrontQueries } from "@/lib/queries/storefront.queries";
import { isReservedCategoryValue } from "@/lib/storefront/catalog.constants";
import type {
  CatalogAttributeAxis,
  CatalogCategory,
  CatalogPriceBounds,
  CatalogProductsPage,
} from "@/lib/storefront/catalog.queries";
import {
  CLEAR_CATALOG_FILTERS_PATCH,
  type CatalogFilters,
  countActiveCatalogFilters,
  countAvailableByCategory,
  getCatalogTitle,
} from "@/lib/utils/util.rental-browse";
import type { RentalPeriodRules } from "@/lib/utils/util.rental-period";

import { CatalogActiveFilters } from "./catalog-active-filters";
import { CatalogEmptyState } from "./catalog-empty-state";
import { CatalogLayout } from "./catalog-layout";
import { CatalogSidebar } from "./catalog-sidebar";
import { useCatalogParams } from "./use-catalog-params";
import { useCatalogPeriod } from "./use-catalog-period";

/** Placeholder input while the query is disabled; never sent. */
const EMPTY_PERIOD = { startDate: "", endDate: "" };

interface CatalogBrowserProps {
  rules: RentalPeriodRules;
  categories: CatalogCategory[];
  uncategorizedCount: number;
  /** Active products linked to no category, to count the available ones. */
  uncategorizedProductIds: string[];
  /** Every active product of the store, for the "all" row. */
  totalCount: number;
  /** Active products without a copy, which the "available only" filter hides. */
  outOfStockProductIds: string[];
  /** The variant axes the store's units carry, for the sidebar. */
  attributeAxes: CatalogAttributeAxis[];
  /** The range the prices span for the browsed period, for the price filter. */
  priceBounds: CatalogPriceBounds;
  /** The filters the server page answers. */
  filters: CatalogFilters;
  initialPage: CatalogProductsPage;
  /** All the products of a store with only a few, listed without filters; null otherwise. */
  smallCatalog: CatalogProductsPage["products"] | null;
  initialDataUpdatedAt: number;
}

/**
 * The catalog: a filter rail on the left, the product grid on the right.
 * The URL holds the filters; the search query and the period come from the
 * header, which carries them on every route; availability is fetched once
 * dates are known; pages append under "Charger plus".
 */
export const CatalogBrowser = ({
  rules,
  categories,
  uncategorizedCount,
  uncategorizedProductIds,
  totalCount,
  outOfStockProductIds,
  attributeAxes,
  priceBounds: initialPriceBounds,
  filters: serverFilters,
  initialPage,
  smallCatalog,
  initialDataUpdatedAt,
}: CatalogBrowserProps) => {
  const t = useTranslations("storefront");
  const { filters, update } = useCatalogParams(categories);
  const { storeSlug } = useStore();
  const {
    period,
    value: periodValue,
    setPeriod,
  } = useCatalogPeriod({ filters, update, pricingMode: rules.pricingMode });
  const { clear: clearSearch } = useStorefrontSearch();
  const search = filters.search;
  const options = catalogQueries.pages(storeSlug, filters);
  const isInitialQuery =
    hashKey(options.queryKey) === hashKey(catalogQueries.pages(storeSlug, serverFilters).queryKey);
  const query = useInfiniteQuery({
    ...options,
    initialData: isInitialQuery
      ? {
          pages: [{ ...initialPage, priceBounds: initialPriceBounds }],
          pageParams: [null],
        }
      : undefined,
    initialDataUpdatedAt,
  });
  const isPending = query.isPending;
  const priceBounds = query.data?.pages[0]?.priceBounds ?? initialPriceBounds;
  const products = useMemo(() => {
    const byId = new Map<string, CatalogProductsPage["products"][number]>();
    for (const page of query.data?.pages ?? []) {
      for (const product of page.products) byId.set(product.id, product);
    }
    return [...byId.values()];
  }, [query.data]);
  const pages = {
    products,
    totalCount: query.data?.pages[0]?.totalCount ?? 0,
    hasMore: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => {
      if (!query.isFetching) void query.fetchNextPage();
    },
  };
  const availabilityByProductId = useProductCardAvailability(pages.products, period);
  // The store-wide answer, for the sidebar's per-category counts; the cards'
  // hook reads the same query, so this costs no extra request.
  const { data: storeAvailability } = useQuery({
    ...storefrontQueries.availability(period ?? EMPTY_PERIOD),
    enabled: period !== null,
  });
  const availableCounts = useMemo(
    () =>
      countAvailableByCategory(
        categories,
        uncategorizedProductIds,
        period && storeAvailability
          ? new Map(
              storeAvailability.products.map((entry) => [entry.productId, entry.availableQuantity]),
            )
          : null,
      ),
    [categories, uncategorizedProductIds, period, storeAvailability],
  );

  // The rows count what the list shows: without a copy, a product is hidden by default.
  const listed = useMemo(() => {
    const counts = filters.availableOnly
      ? countAvailableByCategory(
          categories,
          uncategorizedProductIds,
          new Map(outOfStockProductIds.map((id) => [id, 0])),
        )
      : null;
    return {
      categories: categories.map((category) => ({
        ...category,
        productCount: counts?.byCategoryId.get(category.id) ?? category.productCount,
      })),
      uncategorizedCount: counts?.uncategorized ?? uncategorizedCount,
      totalCount: counts?.total ?? totalCount,
    };
  }, [
    filters.availableOnly,
    categories,
    uncategorizedProductIds,
    outOfStockProductIds,
    uncategorizedCount,
    totalCount,
  ]);

  const handleShowAll = () => {
    clearSearch();
    update({ ...CLEAR_CATALOG_FILTERS_PATCH, search: null });
  };

  const hidesUnavailable = filters.availableOnly;
  const visibleProducts = pages.products;
  const isSmallCatalog = smallCatalog !== null;
  const otherProducts =
    smallCatalog && !isPending
      ? smallCatalog.filter((product) => !visibleProducts.some(({ id }) => id === product.id))
      : [];

  const title = getCatalogTitle(filters.category, categories, {
    catalog: t("catalog.title"),
    others: t("availability.categoryBrowse.others"),
  });
  const count = pages.totalCount;
  const trackedCategoryId =
    filters.category && !isReservedCategoryValue(filters.category) ? filters.category : undefined;
  const showCategories = categories.some(
    (category) => category.productCount > 0 && category.productCount < totalCount,
  );
  // Store-wide criteria keep the layout stable while results are filtered.
  const showSidebar = showCategories || attributeAxes.length >= 3;

  const sidebar = (
    <CatalogSidebar
      showCategories={showCategories}
      categories={listed.categories}
      uncategorizedCount={listed.uncategorizedCount}
      totalCount={listed.totalCount}
      availableCounts={availableCounts}
      attributeAxes={attributeAxes}
      priceBounds={priceBounds}
      hasPeriod={period !== null}
      filters={filters}
      update={update}
    />
  );

  return (
    <>
      <PageTracker page="catalog" categoryId={trackedCategoryId} />

      <CatalogLayout
        title={title}
        count={count}
        showControls={!isSmallCatalog}
        showSidebar={showSidebar && !isSmallCatalog}
        sidebar={sidebar}
        search={<HeaderSearchCapsule rules={rules} />}
        activeCount={countActiveCatalogFilters(filters)}
        sort={filters.sort}
        onSortChange={(sort) => update({ sort })}
        activeFilters={
          isSmallCatalog ? null : (
            <CatalogActiveFilters
              filters={filters}
              categories={categories}
              attributeAxes={attributeAxes}
              priceBounds={priceBounds}
              update={update}
            />
          )
        }
      >
        <div
          className={cn(
            "flex flex-col gap-xxl motion-safe:transition-opacity motion-safe:duration-200",
            isPending && "opacity-60",
          )}
          aria-busy={isPending || undefined}
        >
          {query.isError ? (
            <Alert variant="error">
              <AlertCircleIcon />
              <AlertDescription>{t("error.title")}</AlertDescription>
              <AlertAction>
                <Button
                  variant="outline"
                  onClick={() =>
                    void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())
                  }
                >
                  {t("error.retry")}
                </Button>
              </AlertAction>
            </Alert>
          ) : null}
          {visibleProducts.length === 0 ? (
            isPending ? (
              <ProductGridSkeleton />
            ) : query.isError ? null : (
              <CatalogEmptyState
                search={search}
                onShowAll={otherProducts.length > 0 ? undefined : handleShowAll}
                onShowUnavailable={
                  hidesUnavailable && !isSmallCatalog
                    ? () => update({ availableOnly: false })
                    : undefined
                }
                period={periodValue}
                onPeriodChange={setPeriod}
                rules={rules}
              />
            )
          ) : isSmallCatalog ? (
            <HomePriceListView
              products={visibleProducts}
              period={period}
              availabilityByProductId={availabilityByProductId}
            />
          ) : (
            <ProductGrid
              products={visibleProducts}
              period={period}
              availabilityByProductId={availabilityByProductId}
            />
          )}

          {otherProducts.length > 0 ? (
            <section aria-labelledby="other-products" className="mt-m lg:mt-xxl">
              <SectionHeader
                id="other-products"
                title={t("catalog.otherProducts")}
                className="mb-m lg:mb-xl"
              />
              <HomePriceList products={otherProducts} />
            </section>
          ) : null}

          {pages.hasMore && !isPending ? (
            <Button
              variant="outline"
              onClick={pages.loadMore}
              disabled={pages.isLoadingMore}
              className="h-12 w-full self-center lg:w-auto lg:min-w-48"
            >
              {t("catalog.loadMore")}
            </Button>
          ) : null}
        </div>
      </CatalogLayout>
    </>
  );
};
