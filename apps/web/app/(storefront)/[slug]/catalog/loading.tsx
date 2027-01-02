"use client";

import { useSearchParams } from "next/navigation";

import { Skeleton } from "@louez/ui";
import { cn } from "@louez/utils";

import { ProductGridSkeleton } from "@/components/storefront/product/product-grid-skeleton";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import { countActiveCatalogFilters, readCatalogFilters } from "@/lib/utils/util.rental-browse";

const CATEGORY_WIDTHS = ["w-28", "w-24", "w-20", "w-32", "w-16", "w-36", "w-20"];

const CatalogLoading = () => {
  const searchParams = useSearchParams();
  const activeCount = countActiveCatalogFilters(readCatalogFilters(searchParams));

  return (
    <StorefrontSection spacing="tight" className="pb-9 lg:pb-16">
      <Skeleton className="mb-xl h-13 w-full corner-s lg:hidden" />
      <div className="flex flex-col gap-xxl lg:flex-row lg:gap-12" aria-hidden="true">
        <div className="hidden w-60 shrink-0 flex-col gap-xxl lg:flex">
          <div>
            <div className="flex h-8 items-center justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="size-3" />
            </div>
            <div className="flex flex-col gap-xxs pb-m pt-xs">
              {CATEGORY_WIDTHS.map((width, index) => (
                <div key={index} className="flex h-9 items-center justify-between px-l">
                  <Skeleton className={cn("h-4", width)} />
                  <Skeleton className="h-3 w-4" />
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="flex h-8 items-center">
              <Skeleton className="h-3 w-24" />
            </div>
            <div className="flex flex-col gap-l pb-m pt-xs">
              <div className="flex h-5 items-center gap-m">
                <Skeleton className="size-4" />
                <Skeleton className="h-4 w-28" />
              </div>
              <div className="flex flex-col gap-m">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-9 w-32 corner-m" />
              </div>
            </div>
          </div>
          {[0, 1].map((section) => (
            <div key={section}>
              <div className="flex h-8 items-center">
                <Skeleton className="h-3 w-20" />
              </div>
              <div className="flex flex-col gap-m pb-m pt-xs">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="flex h-7 items-center gap-m">
                    <Skeleton className="size-4" />
                    <Skeleton className={row % 2 === 0 ? "h-4 w-20" : "h-4 w-12"} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-xl lg:gap-xxl">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-x-l gap-y-m">
              <Skeleton className="h-7.5 w-40 lg:h-11 lg:w-48" />
              <div className="flex shrink-0 items-center gap-m">
                <Skeleton className="h-11 w-24 corner-s lg:hidden" />
                <Skeleton className="h-11 w-11 corner-s sm:w-40" />
              </div>
            </div>
            <Skeleton className="mt-xs h-5 w-24 sm:h-6" />
          </div>
          {activeCount > 0 ? (
            <div className="flex flex-wrap items-center gap-m">
              {Array.from({ length: activeCount }, (_, index) => (
                <Skeleton key={index} className="h-11 w-28 corner-s" />
              ))}
            </div>
          ) : null}
          <ProductGridSkeleton count={12} />
        </div>
      </div>
    </StorefrontSection>
  );
};

export default CatalogLoading;
