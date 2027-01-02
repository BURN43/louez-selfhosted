"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Phone } from "lucide-react";

import { Button } from "@louez/ui";
import { cn } from "@louez/utils";

import {
  PHONE_BUTTON_SHAPE,
  PHONE_OUTLINE_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { useStore } from "@/contexts/store-context";
import { getOverdueListHref } from "@/lib/dashboard/util.home-links";
import { getReservationDetailHref } from "@/lib/product-analytics/reservation-analytics";
import { normalizePhoneNumber } from "@/lib/sms/phone";

import { HomePhoneSection } from "./home-phone-section";
import type { OverdueHomeReservation } from "./home-types";
import { ProductPhoto } from "./product-photo";
import { useDayAndTime } from "./use-day-and-time";
import { firstPhoto, fullName, productNames } from "./util.home-phone";

/** What previous days left behind, first thing on the page: who, since when, and a call away. */
export const HomePhoneOverdue = ({
  rows,
  total,
  now,
}: {
  /** The oldest ones, returns first. */
  rows: OverdueHomeReservation[];
  total: number;
  now: Date;
}) => {
  const t = useTranslations("dashboard.home");
  const tContact = useTranslations("dashboard.phoneContact");
  const { country } = useStore();
  const dayAndTime = useDayAndTime(now);
  if (total === 0) return null;
  return (
    <HomePhoneSection title={t("activity.overdue")} late>
      <ul className="flex flex-col gap-l">
        {rows.map((row) => {
          const phone = row.customer.phone
            ? (normalizePhoneNumber(row.customer.phone, country) ?? row.customer.phone)
            : null;
          const isReturn = row.overdueKind === "return";
          return (
            <li key={row.id} className="flex items-center gap-l">
              <Link
                href={getReservationDetailHref(row.id, isReturn ? "home_return" : "home_departure")}
                className="flex min-w-0 flex-1 items-center gap-l outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ProductPhoto
                  src={firstPhoto(row.items)}
                  sizes="80px"
                  className="h-14 w-auto shrink-0 corner-xs"
                />
                <span className="min-w-0">
                  <span className="block truncate text-body-l font-semibold">
                    {fullName(row.customer)}
                  </span>
                  <span className="block truncate text-body-m">{productNames(row.items)}</span>
                  <span className="block text-body-m font-semibold text-pretty text-destructive">
                    {t(isReturn ? "phone.returnWas" : "phone.pickupWas", {
                      when: dayAndTime(row.dueAt),
                    })}
                  </span>
                </span>
              </Link>
              {phone ? (
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={`${tContact("call")}: ${fullName(row.customer)}`}
                  className={cn(
                    PHONE_BUTTON_SHAPE,
                    PHONE_OUTLINE_TONE,
                    "size-12 shrink-0 pointer-coarse:size-12 in-[.theme-lagon]:size-12",
                  )}
                  data-attr="home.phone-overdue-call"
                  render={<a href={`tel:${phone}`} />}
                >
                  <Phone />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {total > rows.length ? (
        <Link
          href={getOverdueListHref()}
          className="mt-m flex min-h-11 items-center text-body-l font-semibold underline underline-offset-4"
        >
          {t("phone.showAll", { count: total })}
        </Link>
      ) : null}
    </HomePhoneSection>
  );
};
