"use client";

import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Button } from "@louez/ui";
import { cn } from "@louez/utils";

import {
  PHONE_BUTTON_SHAPE,
  PHONE_OUTLINE_TONE,
  PHONE_ROW_BUTTON,
  STORE_ACCENT_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { useStore } from "@/contexts/store-context";
import type { AgendaEntry } from "@/lib/dashboard/util.day-agenda";
import { resolveStoreTimezone } from "@/lib/dashboard/util.store-day";
import { clockTimeOptions } from "@/lib/i18n/clock-time";
import { getReservationDetailHref } from "@/lib/product-analytics/reservation-analytics";

import { HomePhoneSection } from "./home-phone-section";
import type { HomeNextActivity, HomeReservation } from "./home-types";
import { getAgendaPlace } from "./util.agenda-place";
import { fullName, productNames } from "./util.home-phone";

/**
 * Today's hand-overs and returns by the clock, each with its one button. The
 * first one is the next thing to do: it wears the store's colour. The booking
 * itself opens, where the steps before it are.
 */
export const HomePhoneAgenda = ({
  entries,
  hasHandledToday,
  nextActivity,
  showPlaces,
  showPreparation,
}: {
  entries: AgendaEntry<HomeReservation>[];
  hasHandledToday: boolean;
  nextActivity: HomeNextActivity | null;
  showPlaces: boolean;
  showPreparation: boolean;
}) => {
  const t = useTranslations("dashboard.home");
  const tReservations = useTranslations("dashboard.reservations");
  const format = useFormatter();
  const locale = useLocale();
  const { storeName, timezone } = useStore();
  const timeZone = resolveStoreTimezone(timezone);

  return (
    <HomePhoneSection title={t("phone.agenda")}>
      {entries.length === 0 ? (
        <div className="text-body-l text-muted-foreground">
          <p>{t(hasHandledToday ? "today.agenda.allDone" : "activity.noActivityDescription")}</p>
          <p>
            {nextActivity
              ? t("today.quiet.nextLine", {
                  date: format.dateTime(nextActivity.date, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    timeZone,
                  }),
                })
              : t("today.quiet.none")}
          </p>
        </div>
      ) : (
        <ul className="-my-m divide-y divide-border">
          {entries.map((entry, index) => {
            const { reservation, kind } = entry;
            const isDeparture = kind === "departure";
            const href = getReservationDetailHref(
              reservation.id,
              isDeparture ? "home_departure" : "home_return",
            );
            const place = showPlaces ? getAgendaPlace(entry, storeName) : null;
            const facts = [
              place?.kind === "address"
                ? t(`today.agenda.${isDeparture ? "deliveredTo" : "collectedFrom"}`, {
                    city: place.city,
                  })
                : place?.name,
              showPreparation && isDeparture
                ? t(reservation.preparedAt ? "activity.prepared" : "activity.notPrepared")
                : null,
            ].filter(Boolean);
            return (
              <li key={`${kind}-${reservation.id}`} className="flex items-center gap-m py-l">
                <Link
                  href={href}
                  className="flex min-w-0 flex-1 gap-l outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <time
                    dateTime={entry.at.toISOString()}
                    className={cn(
                      "shrink-0 text-body-l font-semibold tabular-nums",
                      reservation.isOverdue && "text-destructive",
                    )}
                  >
                    {format.dateTime(entry.at, { ...clockTimeOptions(locale), timeZone })}
                  </time>
                  <span className="min-w-0">
                    <span className="block text-body-m">
                      {t(`today.agenda.${isDeparture ? "departure" : "return"}`)}
                    </span>
                    <span className="block text-body-l font-semibold wrap-anywhere">
                      {fullName(reservation.customer)}
                    </span>
                    <span className="block text-body-m text-pretty text-muted-foreground">
                      {productNames(reservation.items)}
                    </span>
                    {facts.length > 0 ? (
                      <span className="block text-body-m text-muted-foreground">
                        {facts.join(" · ")}
                      </span>
                    ) : null}
                  </span>
                </Link>
                <Button
                  variant={index === 0 ? "default" : "outline"}
                  className={cn(
                    PHONE_BUTTON_SHAPE,
                    PHONE_ROW_BUTTON,
                    index === 0 ? STORE_ACCENT_TONE : PHONE_OUTLINE_TONE,
                    "min-w-32 shrink-0 px-m in-[.theme-lagon]:px-m",
                  )}
                  data-attr={`home.phone-${kind}`}
                  render={<Link href={href} />}
                >
                  {isDeparture ? tReservations("counter.primary.handOver") : t("phone.takeBack")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </HomePhoneSection>
  );
};
