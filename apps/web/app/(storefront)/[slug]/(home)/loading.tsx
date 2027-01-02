import { Skeleton } from "@louez/ui";

import { STOREFRONT_CONTAINER_CLASS_NAME } from "@/components/storefront/ui/storefront-container.constants";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import { cn } from "@louez/utils";

/** Same bands as the page: title, photo and button, category tiles, one product. */
const StoreLoading = () => (
  <div aria-busy="true" aria-hidden="true">
    <div
      className={cn(
        STOREFRONT_CONTAINER_CLASS_NAME,
        "flex flex-col lg:grid lg:h-145 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-6",
      )}
    >
      <div className="flex flex-col gap-s pt-m lg:row-start-2 lg:gap-m lg:pt-zero">
        <Skeleton className="h-8 w-full lg:h-16" />
        <Skeleton className="h-8 w-1/2 lg:h-16" />
        <Skeleton className="mt-l hidden h-6 w-2/3 lg:block" />
      </div>
      <Skeleton className="-mx-xl mt-m h-[min(54vw,15rem)] lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:-me-12 lg:ms-zero lg:mt-zero lg:h-full" />
      <Skeleton className="mt-s h-14 corner-s lg:row-start-3 lg:mt-7 lg:h-16" />
    </div>

    <StorefrontSection
      spacing="none"
      className="pt-5 lg:pt-4"
      contentClassName="grid grid-cols-2 gap-2.5 lg:gap-4"
    >
      {[0, 1].map((tile) => (
        <Skeleton key={tile} className="h-46 lg:h-118" />
      ))}
    </StorefrontSection>

    <StorefrontSection contentClassName="grid gap-l lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-x-14">
      <Skeleton className="aspect-3/2 w-full" />
      <div className="flex flex-col gap-l">
        <Skeleton className="h-8 w-3/4 lg:h-11" />
        <Skeleton className="h-8 w-1/3 lg:h-11" />
        <Skeleton className="h-14 w-full corner-s lg:h-16" />
      </div>
    </StorefrontSection>
  </div>
);

export default StoreLoading;
