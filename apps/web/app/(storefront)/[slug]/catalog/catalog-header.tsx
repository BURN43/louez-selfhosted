"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";

interface CatalogHeaderProps {
  title: string;
  /** Products matching the filters; "N produits", never "disponibles" without dates. */
  count: number;
  /** Filter and sort, on the title's line; below it when a long name takes the row. */
  actions: ReactNode;
}

/** Title row of the catalog: the category name or "Catalogue", its controls and the product count. */
export const CatalogHeader = ({ title, count, actions }: CatalogHeaderProps) => {
  const t = useTranslations("storefront.availability");

  return (
    <div data-slot="section-header">
      <div className="flex flex-wrap items-center justify-between gap-x-l gap-y-m">
        <h1 className="storefront-heading min-w-0 text-body-xxl text-balance lg:text-display-m">
          {title}
        </h1>
        {actions ? <div className="flex shrink-0 items-center gap-m">{actions}</div> : null}
      </div>
      <p className="mt-xs text-body-m text-muted-foreground sm:text-body-l">
        {t("productCountPlural", { count })}
      </p>
    </div>
  );
};
