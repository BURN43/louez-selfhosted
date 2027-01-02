"use client";
import type { ReactNode } from "react";
import { cn } from "@louez/utils";
import { StorefrontSection } from "@/components/storefront/ui/storefront-section";
import type { CatalogSort } from "@/lib/storefront/catalog.constants";
import { CatalogHeader } from "./catalog-header";
import { CatalogFiltersDrawer } from "./catalog-filters-drawer";
import { CatalogSortSelect } from "./catalog-sort-select";

export const CatalogLayout = ({
  title,
  count,
  showControls,
  showSidebar,
  sidebar,
  search,
  activeCount,
  sort,
  onSortChange,
  activeFilters,
  children,
}: {
  title: string;
  count: number;
  /** Filter and sort; off where there is nothing to narrow down. */
  showControls: boolean;
  showSidebar: boolean;
  sidebar: ReactNode;
  /** The search and the period, above the list on phones. */
  search?: ReactNode;
  activeCount: number;
  sort: CatalogSort;
  onSortChange: (sort: CatalogSort) => void;
  activeFilters: ReactNode;
  children: ReactNode;
}) => (
  <StorefrontSection spacing="tight" className="pb-9 lg:pb-16">
    {/* Phones have no search in the header row: the page carries it. */}
    <div className="mb-xl lg:hidden">{search}</div>
    <div className="flex flex-col gap-xxl lg:flex-row lg:gap-12">
      {showSidebar ? (
        <aside className="hidden w-60 shrink-0 lg:sticky lg:top-28 lg:block lg:max-h-[calc(100dvh-8rem)] lg:self-start lg:overflow-y-auto">
          {sidebar}
        </aside>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-xl lg:gap-xxl">
        <CatalogHeader
          title={title}
          count={count}
          actions={
            showControls ? (
              <>
                <CatalogFiltersDrawer
                  activeCount={activeCount}
                  resultCount={count}
                  className={cn("h-11 shrink-0 gap-s px-l", showSidebar && "lg:hidden")}
                >
                  {sidebar}
                </CatalogFiltersDrawer>
                <CatalogSortSelect value={sort} onChange={onSortChange} />
              </>
            ) : null
          }
        />
        {activeFilters}
        {children}
      </div>
    </div>
  </StorefrontSection>
);
