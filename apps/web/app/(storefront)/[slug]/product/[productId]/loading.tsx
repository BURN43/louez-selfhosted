import { Skeleton } from "@louez/ui";

import { ProductGridSkeleton } from "@/components/storefront/product/product-grid-skeleton";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";

/** Same grid as the page: back link, gallery and thumbnails, booking column, related. */
export default function ProductLoading() {
  return (
    <StorefrontSection spacing="none" className="pb-9 lg:pt-7 lg:pb-16">
      <div aria-hidden="true">
        <div className="flex h-11 items-center lg:hidden">
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="grid gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-x-14">
          <div className="flex min-w-0 flex-col gap-1.5 lg:gap-2">
            <Skeleton className="-mx-xl aspect-3/2 lg:mx-zero" />
            <div className="grid grid-cols-5 gap-1.5 lg:gap-2">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="aspect-square w-full" />
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-l">
            <Skeleton className="h-8 w-3/4 lg:h-11" />
            <Skeleton className="h-8 w-1/3 lg:h-11" />
            <Skeleton className="h-16 w-full corner-s" />
            <Skeleton className="h-14 w-full corner-s" />
            <Skeleton className="mt-l h-5 w-full" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        </div>
        <Skeleton className="mt-12 mb-xl h-8 w-48 lg:mt-16" />
        <ProductGridSkeleton count={4} />
      </div>
    </StorefrontSection>
  );
}
