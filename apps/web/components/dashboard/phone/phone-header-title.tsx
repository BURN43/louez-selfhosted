"use client";

import { useNow, useTranslations } from "next-intl";

import { useDashboardPathname } from "@/components/dashboard/dashboard-local-navigation";
import { useStore } from "@/contexts/store-context";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { formatStoreDate } from "@/lib/utils/store-date";

const TITLES: Partial<Record<string, "reservations" | "customers" | "products">> = {
  "/dashboard/reservations": "reservations",
  "/dashboard/customers": "customers",
  "/dashboard/products": "products",
};

/**
 * On a phone, the places the tab bar leads to say their name in the header,
 * in the monogram and breadcrumb's stead; the home says what day it is.
 * Nothing on any other page, whose trail stays (dashboard-content-frame.tsx).
 */
export const PhoneHeaderTitle = () => {
  const t = useTranslations("dashboard");
  const pathname = useDashboardPathname();
  const { timezone } = useStore();
  const { intl } = useFormatLocale();
  const now = useNow();
  const place = TITLES[pathname];
  if (!place && pathname !== "/dashboard") return null;
  return (
    <p
      data-phone-header-title
      data-phone-title
      // The server's day, for a page opened across midnight.
      suppressHydrationWarning
      className="min-w-0 truncate ps-m text-body-xl md:hidden"
    >
      {place
        ? t(`navigation.${place}`)
        : t("home.phone.today", { date: formatStoreDate(now, timezone, "WEEKDAY_DATE", intl) })}
    </p>
  );
};
