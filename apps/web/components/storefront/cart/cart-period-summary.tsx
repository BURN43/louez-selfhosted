"use client";

import { useTranslations } from "next-intl";

import { cn } from "@louez/utils";

import { DateTimeField } from "@/components/storefront/date-picker/date-time-field";
import type { CartPeriod } from "@/contexts/cart-context";
import { useStoreTimezone } from "@/contexts/store-context";
import { formatDetailedDuration } from "@/lib/utils/duration";

interface CartPeriodSummaryProps {
  period: CartPeriod | null;
  /** The calendar days billed when the store's rule leaves the pickup day unbilled. */
  billedDays?: number | null;
  className?: string;
}

const toPeriodValue = (period: CartPeriod): { start: Date; end: Date } | null => {
  const start = new Date(period.startDate);
  const end = new Date(period.endDate);
  return Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) ? null : { start, end };
};

/**
 * The cart's rental period, stated rather than offered: the two dates as the
 * period fields show them, how long they add up to under them. The period is picked in the
 * catalogue and on the product page, so a control here would be a third
 * entry point for something the cart only reports. Nothing is rendered
 * without a period. When the pickup day is not billed, the length is the
 * days billed; the dates stay the real ones.
 */
export const CartPeriodSummary = ({ period, billedDays, className }: CartPeriodSummaryProps) => {
  const t = useTranslations("storefront.dateSelection");
  const tCommon = useTranslations("common");
  const timezone = useStoreTimezone();
  const value = period ? toPeriodValue(period) : null;

  if (!value) {
    return null;
  }

  const duration = billedDays
    ? t("billedDaysPickupDayUnbilled", { days: billedDays })
    : formatDetailedDuration(value.start, value.end, {
        days: (count) => tCommon("days", { count }),
        hours: (count) => tCommon("hours", { count }),
        and: t("and"),
      });

  return (
    <div className={cn("flex flex-col gap-m", className)} data-slot="cart-period-summary">
      <div className="grid grid-cols-2 divide-x divide-input corner-m edge-s border-input">
        {(["start", "end"] as const).map((field) => (
          <DateTimeField
            key={field}
            label={t(field === "start" ? "startLabel" : "endLabel")}
            value={value[field]}
            placeholder=""
            timezone={timezone}
            className="px-l py-m"
          />
        ))}
      </div>
      <p className="text-body-m text-muted-foreground">{duration}</p>
    </div>
  );
};
