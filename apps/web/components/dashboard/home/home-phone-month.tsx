"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";

import { useStore } from "@/contexts/store-context";
import { useFormatMoney } from "@/hooks/use-format-money";
import { resolveStoreTimezone } from "@/lib/dashboard/util.store-day";

import type { StoreMetrics } from "./home-types";

/** The month's figures in one line, at the page's end: they open the analytics. */
export const HomePhoneMonth = ({ metrics, now }: { metrics: StoreMetrics; now: Date }) => {
  const t = useTranslations("dashboard.home.phone");
  const format = useFormatter();
  const formatMoney = useFormatMoney();
  const timeZone = resolveStoreTimezone(useStore().timezone);
  return (
    <Link
      href="/dashboard/analytics/sales"
      data-attr="home.phone-month"
      className="flex items-center gap-m py-xl outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-body-l font-semibold">
          {t("month", { month: format.dateTime(now, { month: "long", timeZone }) })}
        </span>
        <span className="block text-body-m text-pretty text-muted-foreground">
          {t("monthFigures", {
            revenue: formatMoney(metrics.monthlyRevenue),
            reservations: metrics.reservationsThisMonth,
            customers: metrics.newCustomersThisMonth,
          })}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0" />
    </Link>
  );
};
