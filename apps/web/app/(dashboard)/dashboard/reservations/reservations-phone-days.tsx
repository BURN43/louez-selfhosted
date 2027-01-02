"use client";

import { type ReactNode, useEffect, useMemo } from "react";

import Link from "next/link";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useNow, useTranslations } from "next-intl";

import { Button, Skeleton } from "@louez/ui";
import { cn, toStoreDate } from "@louez/utils";

import {
  PHONE_BUTTON_SHAPE,
  PHONE_MAIN_BUTTON,
  PHONE_OUTLINE_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { productNames } from "@/components/dashboard/home/util.home-phone";
import { QueryErrorState } from "@/components/dashboard/shared/query-error-state";
import { useStore } from "@/contexts/store-context";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { useFormatMoney } from "@/hooks/use-format-money";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { AgendaEntry } from "@/lib/dashboard/util.day-agenda";
import { getStoreDay, resolveStoreTimezone } from "@/lib/dashboard/util.store-day";
import { getReservationDetailHref } from "@/lib/product-analytics/reservation-analytics";
import { formatStoreDate } from "@/lib/utils/store-date";

import { useCounterFormat } from "./[id]/use-counter-format";
import type { Reservation } from "./reservations-types";
import { getPaymentStatus } from "./reservations-utils";
import {
  overdueReservationsQueryOptions,
  upcomingReservationsQueryOptions,
} from "./use-reservation-list";
import { getNextEntry, getUpcomingEntries, groupByDay } from "./util.phone-days";

/** One pickup or one return: when, who, what, and the money or the answer still open. */
const PhoneDayRow = ({
  entry: { kind, at, reservation },
  isLate,
  returnTo,
}: {
  entry: AgendaEntry<Reservation>;
  isLate: boolean;
  returnTo: string | null;
}) => {
  const t = useTranslations("dashboard.reservations");
  const { timezone } = useStore();
  const { intl } = useFormatLocale();
  const formatMoney = useFormatMoney();
  const { totalDue, rentalPaid } = getPaymentStatus(reservation);
  const status = reservation.status ?? "pending";
  const isClosed = status === "cancelled" || status === "rejected" || status === "declined";

  const note = (() => {
    if (status === "pending") return t("days.stillRequest");
    if (status === "quote") return t("days.stillQuote");
    // A return ahead of its pickup says nothing of the money: the pickup does.
    if (isLate || isClosed || totalDue <= 0 || (kind === "return" && status === "confirmed")) {
      return null;
    }
    return totalDue > rentalPaid
      ? t("days.open", {
          amount: formatMoney(totalDue - rentalPaid, { currency: reservation.currency }),
        })
      : t("days.paid");
  })();

  return (
    <li>
      <Link
        href={getReservationDetailHref(reservation.id, "reservations_list", returnTo)}
        className="flex items-center gap-l py-l outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <time
          dateTime={at.toISOString()}
          className={cn(
            "min-w-12 shrink-0 text-body-l font-semibold tabular-nums",
            isLate && "text-destructive",
          )}
        >
          {formatStoreDate(at, timezone, "TIME_ONLY", intl)}
        </time>
        <span className="min-w-0 flex-1">
          <span className="block text-body-l font-semibold wrap-anywhere">
            {reservation.customer
              ? `${reservation.customer.firstName} ${reservation.customer.lastName}`.trim()
              : reservation.number}
          </span>
          <span className="block text-body-m text-pretty text-muted-foreground">
            {productNames(reservation.items)}
          </span>
        </span>
        <span className="max-w-[40%] shrink-0 text-end text-body-m">
          <span className={cn("block font-semibold", isLate && "text-destructive")}>
            {isClosed
              ? t(`status.${status}`)
              : t(kind === "departure" ? "phone.pickup" : "phone.return")}
          </span>
          {note ? <span className="block text-muted-foreground">{note}</span> : null}
        </span>
      </Link>
    </li>
  );
};

const DayHeading = ({
  children,
  late = false,
  action,
}: {
  children: ReactNode;
  late?: boolean;
  action?: ReactNode;
}) => (
  <div className="-mx-(--dashboard-gutter) flex min-h-10 items-center justify-between gap-m bg-muted px-(--dashboard-gutter)">
    <h2 className={cn("text-body-l font-semibold", late && "text-destructive")}>{children}</h2>
    {action}
  </div>
);

const useDayTitle = (now: Date) => {
  const t = useTranslations("dashboard");
  const { timezone, currency } = useStore();
  const format = useCounterFormat({ now, timezone, currency });
  const { intl } = useFormatLocale();
  return ({ at, isLate }: { at: Date; isLate: boolean }) => {
    if (isLate) return t("reservations.days.overdueSince", { day: format.day(at) });
    const date = formatStoreDate(
      at,
      timezone,
      at.getFullYear() === now.getFullYear() ? "WEEKDAY_DATE" : "WEEKDAY_DATE_WITH_YEAR",
      intl,
    );
    return format.isToday(at) ? t("home.phone.today", { date }) : date;
  };
};

const useStoreToday = () => {
  const now = useNow();
  const { timezone } = useStore();
  return useMemo(
    () => ({
      now,
      timezone: resolveStoreTimezone(timezone),
      day: getStoreDay(now, timezone),
    }),
    [now, timezone],
  );
};

/** A filtered list on a phone: each booking once, under the day it waits for. */
export const ReservationsPhoneList = ({
  reservations,
  returnTo,
}: {
  reservations: Reservation[];
  returnTo: string | null;
}) => {
  const { now, timezone, day } = useStoreToday();
  const title = useDayTitle(now);
  const days = groupByDay(reservations.map(getNextEntry), { todayStart: day.todayStart, timezone });
  return days.map((group) => (
    <section key={`${group.key}-${group.entries[0]?.reservation.id}`}>
      <DayHeading late={group.isLate}>{title(group)}</DayHeading>
      <ul className="divide-y divide-border">
        {group.entries.map((entry) => (
          <PhoneDayRow
            key={entry.reservation.id}
            entry={entry}
            isLate={group.isLate}
            returnTo={returnTo}
          />
        ))}
      </ul>
    </section>
  ));
};

/**
 * The phone's bookings as they come: what is late, then every pickup and every
 * return on its day, from today on. What is behind is one tap away.
 */
export const ReservationsPhoneDays = ({
  returnTo,
  onShowEarlier,
}: {
  returnTo: string | null;
  onShowEarlier: () => void;
}) => {
  const t = useTranslations("dashboard.reservations.days");
  const isPhone = useMediaQuery("(max-width: 767px)");
  const { now, timezone, day } = useStoreToday();
  const title = useDayTitle(now);
  const overdue = useQuery({ ...overdueReservationsQueryOptions(), enabled: isPhone });
  const upcoming = useInfiniteQuery({ ...upcomingReservationsQueryOptions(), enabled: isPhone });
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = upcoming;

  const rows = upcoming.data?.pages.flatMap((page) => page.items) ?? [];
  const horizon = hasNextPage ? (rows.at(-1)?.startDate ?? null) : null;
  const entries = getUpcomingEntries(rows, { todayStart: day.todayStart, horizon });
  const days = groupByDay(entries, { todayStart: day.todayStart, timezone });
  const today = days[0]?.key === toStoreDate(now, timezone) ? days[0] : undefined;

  // Many rentals already out fill the first page: read on until today is whole.
  const isTodayPartial = horizon !== null && horizon < day.tomorrowStart;
  useEffect(() => {
    if (isTodayPartial && !isFetchingNextPage) void fetchNextPage();
  }, [isTodayPartial, isFetchingNextPage, fetchNextPage]);

  if (overdue.isError || upcoming.isError) {
    return (
      <QueryErrorState
        onRetry={() => void Promise.all([overdue.refetch(), upcoming.refetch()])}
        isRetrying={overdue.isRefetching || upcoming.isRefetching}
      />
    );
  }
  if (!overdue.data || !upcoming.data) {
    return (
      <div aria-busy className="space-y-l">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  return (
    <div>
      <ReservationsPhoneList reservations={overdue.data.items} returnTo={returnTo} />
      <section>
        <DayHeading
          action={
            <button
              type="button"
              onClick={onShowEarlier}
              data-attr="reservations.phone-earlier"
              className="touch-target relative text-body-m font-semibold underline underline-offset-4"
            >
              {t("earlier")}
            </button>
          }
        >
          {title({ at: now, isLate: false })}
        </DayHeading>
        {today ? null : (
          <p className="py-l text-body-l text-muted-foreground">
            {t(days.length > 0 || hasNextPage ? "nothingToday" : "nothingAhead")}
          </p>
        )}
      </section>
      {days.map((group) => (
        <section key={group.key}>
          {group === today ? null : <DayHeading>{title(group)}</DayHeading>}
          <ul className="divide-y divide-border">
            {group.entries.map((entry) => (
              <PhoneDayRow
                key={`${entry.kind}-${entry.reservation.id}`}
                entry={entry}
                isLate={false}
                returnTo={returnTo}
              />
            ))}
          </ul>
        </section>
      ))}
      {hasNextPage ? (
        <Button
          variant="outline"
          className={cn(PHONE_BUTTON_SHAPE, PHONE_MAIN_BUTTON, PHONE_OUTLINE_TONE, "mt-l w-full")}
          isPending={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {t("later")}
        </Button>
      ) : null}
    </div>
  );
};
