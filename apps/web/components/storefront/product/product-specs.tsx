"use client";

import { useTranslations } from "next-intl";

import type { AssetType, ProductSpecs as Specs } from "@louez/types";
import { filledSpecs } from "@louez/utils";

import { useFormatPrice } from "@/hooks/use-format-price";

/** The technical details the store filled in; nothing when there are none. */
export const ProductSpecs = ({
  assetType,
  specs,
}: {
  assetType: AssetType | null;
  specs: Specs | null;
}) => {
  const t = useTranslations("assets");
  const formatPrice = useFormatPrice();
  const rows = filledSpecs(assetType, specs);
  const shown = ({ field, value }: (typeof rows)[number]) => {
    if (field.kind === "boolean") return t("yes");
    if (field.kind === "money") return formatPrice(Number(value.replace(",", ".")));
    return field.unit ? `${value} ${field.unit}` : value;
  };
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="product-specs">
      <h2 id="product-specs" className="text-body-l font-medium">
        {t("specsTitle")}
      </h2>
      <dl className="mt-m divide-y text-body-m">
        {rows.map((row) => (
          <div key={row.field.key} className="flex justify-between gap-l py-m">
            <dt className="text-muted-foreground">{t(`specs.${row.field.key}`)}</dt>
            <dd className="min-w-0 text-end font-medium wrap-anywhere">{shown(row)}</dd>
          </div>
        ))}
      </dl>
      {rows.some(({ field }) => field.key === "licence") ? (
        <p className="mt-s text-body-s text-muted-foreground">{t("licenceNotice")}</p>
      ) : null}
    </section>
  );
};
