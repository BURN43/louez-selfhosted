"use client";

import { useId, type ReactNode } from "react";

import { useTranslations } from "next-intl";

import { Checkbox, Radio, RadioGroup } from "@louez/ui";
import { cn, isFixedPriceProduct } from "@louez/utils";
import type { StorefrontExtra } from "@louez/validations";

import type { RentalPeriodValue } from "@/components/storefront/date-picker/core/types";
import { Price } from "@/components/storefront/ui/price";
import {
  useStoreDurationRounding,
  useStorePickupDayUnbilled,
  useStoreTimezone,
} from "@/contexts/store-context";
import { useFormatPrice } from "@/hooks/use-format-price";
import { usePeriodLabel } from "@/hooks/use-period-label";
import { groupExtras, toExtraProduct } from "@/lib/storefront/util.extras";
import {
  getStorefrontProductPrice,
  parseStorefrontDecimal,
} from "@/lib/utils/util.storefront-product-pricing";

const NO_CHOICE = "none";
const MINUTES_PER_DAY = 1440;

interface ExtrasPickerProps {
  extras: readonly StorefrontExtra[];
  selectedIds: ReadonlySet<string>;
  /** Prices the extras for these dates; without them, the price of a day shows. */
  period: RentalPeriodValue | null;
  onSelect: (extra: StorefrontExtra) => void;
  onRemove: (extra: StorefrontExtra) => void;
  className?: string;
}

const OptionRow = ({
  control,
  title,
  details = [],
  price,
}: {
  control: ReactNode;
  title: string;
  details?: string[];
  price?: ReactNode;
}) => (
  <label
    className={cn(
      "flex min-h-13 cursor-pointer items-start gap-l corner-l bg-card p-l text-body-m ring-1 ring-border",
      "transition-shadow duration-200 hover:ring-foreground/16 has-data-checked:ring-2 has-data-checked:ring-primary",
    )}
  >
    <span className="flex h-lh items-center">{control}</span>
    <span className="flex min-w-0 flex-1 flex-col gap-xxs">
      <span className="font-medium [overflow-wrap:anywhere]">{title}</span>
      {details.map((detail) => (
        <span
          key={detail}
          className="text-body-s whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]"
        >
          {detail}
        </span>
      ))}
    </span>
    {price ? <span className="shrink-0 text-right">{price}</span> : null}
  </label>
);

/**
 * The extras a customer adds to a rental: one tap each, or one choice out of a
 * group (kilometre packages), whose first option takes none.
 */
export const ExtrasPicker = ({
  extras,
  selectedIds,
  period,
  onSelect,
  onRemove,
  className,
}: ExtrasPickerProps) => {
  const t = useTranslations("storefront.extras");
  const id = useId();
  const formatPrice = useFormatPrice();
  const formatPeriodLabel = usePeriodLabel();
  const timezone = useStoreTimezone();
  const durationRounding = useStoreDurationRounding();
  const pickupDayUnbilled = useStorePickupDayUnbilled(period?.start, period?.end);

  if (extras.length === 0) return null;

  const unitPrice = (extra: StorefrontExtra) => parseStorefrontDecimal(extra.price) ?? 0;

  const detailsOf = (extra: StorefrontExtra): string[] => {
    const rate = isFixedPriceProduct(extra)
      ? null
      : t("perDay", { price: formatPrice(unitPrice(extra)) });
    const perItem =
      extra.chargePer === "item"
        ? extra.quantity > 1
          ? t("perItemCount", { count: extra.quantity })
          : t("perItem")
        : null;
    const mileage = extra.mileage
      ? [
          extra.mileage.includedKm === null
            ? t("unlimitedKm")
            : t("includedKm", { km: extra.mileage.includedKm }),
          extra.mileage.extraKmPrice === null
            ? null
            : t("extraKm", { price: formatPrice(Number(extra.mileage.extraKmPrice)) }),
        ]
      : [];
    return [
      extra.description,
      mileage.filter(Boolean).join(" · "),
      // Without dates the price itself is the rate.
      [period && unitPrice(extra) > 0 ? rate : null, perItem].filter(Boolean).join(" · "),
    ].filter((detail): detail is string => Boolean(detail));
  };

  const priceOf = (extra: StorefrontExtra) => {
    const isFixed = isFixedPriceProduct(extra);
    if (!period && !isFixed) {
      return (
        <Price
          amount={unitPrice(extra)}
          size="sm"
          showFreeBadge
          per={formatPeriodLabel(extra.basePeriodMinutes ?? MINUTES_PER_DAY)}
        />
      );
    }
    const { subtotal } = getStorefrontProductPrice({
      product: toExtraProduct(extra),
      startDate: period?.start,
      endDate: period?.end,
      quantity: extra.quantity,
      timezone,
      durationRounding,
      pickupDayUnbilled,
    });
    return <Price amount={subtotal} size="sm" showFreeBadge />;
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      data-slot="extras-picker"
      className={cn("flex flex-col gap-l", className)}
    >
      <h2 id={`${id}-title`} className="text-body-l font-heavy">
        {t("title")}
      </h2>
      {groupExtras(extras).map((group, index) => {
        if (group.name === null) {
          const [extra] = group.extras;
          return (
            <OptionRow
              key={extra.id}
              title={extra.name}
              details={detailsOf(extra)}
              price={priceOf(extra)}
              control={
                <Checkbox
                  checked={selectedIds.has(extra.id)}
                  onCheckedChange={(checked) => (checked ? onSelect(extra) : onRemove(extra))}
                />
              }
            />
          );
        }
        const selected = group.extras.find((extra) => selectedIds.has(extra.id));
        return (
          <div key={group.extras[0].id} className="flex flex-col gap-s">
            <p id={`${id}-group-${index}`} className="text-body-m font-medium">
              {group.name}
            </p>
            <RadioGroup
              aria-labelledby={`${id}-group-${index}`}
              className="gap-s"
              value={selected?.id ?? NO_CHOICE}
              onValueChange={(value) => {
                const next = group.extras.find((extra) => extra.id === value);
                if (next) onSelect(next);
                else if (selected) onRemove(selected);
              }}
            >
              <OptionRow title={t("none")} control={<Radio value={NO_CHOICE} />} />
              {group.extras.map((extra) => (
                <OptionRow
                  key={extra.id}
                  title={extra.name}
                  details={detailsOf(extra)}
                  price={priceOf(extra)}
                  control={<Radio value={extra.id} />}
                />
              ))}
            </RadioGroup>
          </div>
        );
      })}
    </section>
  );
};
