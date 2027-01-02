"use client";

import { useLocale } from "next-intl";

import { cn } from "@louez/utils";

import { formatPeriodDay } from "@/components/storefront/date-picker/util.period-day";
import { formatStoreDate } from "@/lib/utils/store-date";

interface DateTimeFieldProps {
  label: string;
  /** Instant of the committed period; the field shows its store-timezone day and time. */
  value?: Date;
  placeholder: string;
  timezone?: string;
  className?: string;
}

/**
 * One half of the joined period fields ("Retrait" / "Retour"): label, day,
 * then the time. Presentational: the parent decides what a tap opens.
 */
export const DateTimeField = ({
  label,
  value,
  placeholder,
  timezone,
  className,
}: DateTimeFieldProps) => {
  const locale = useLocale();

  return (
    <span className={cn("flex min-w-0 flex-col", className)}>
      <span className="text-body-s text-muted-foreground">{label}</span>
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-s text-body-m font-heavy">
        {value ? (
          <>
            <span>{formatPeriodDay(value, locale, timezone)}</span>
            <span className="text-body-s font-regular text-muted-foreground tabular-nums">
              {formatStoreDate(value, timezone, "TIME_ONLY", locale)}
            </span>
          </>
        ) : (
          placeholder
        )}
      </span>
    </span>
  );
};
