"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { Button } from "@louez/ui";
import { cn } from "@louez/utils";

import {
  ReservationConfirmDialogs,
  useReservationActions,
} from "@/app/(dashboard)/dashboard/reservations/reservations-actions";
import {
  PHONE_BUTTON_SHAPE,
  PHONE_MAIN_BUTTON,
  PHONE_OUTLINE_TONE,
  STORE_ACCENT_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { useStore } from "@/contexts/store-context";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { useFormatMoney } from "@/hooks/use-format-money";
import { getReservationDetailHref } from "@/lib/product-analytics/reservation-analytics";
import { formatStoreDate } from "@/lib/utils/store-date";

import { HomePhoneSection } from "./home-phone-section";
import type { PendingHomeReservation } from "./home-types";
import { ProductPhoto } from "./product-photo";
import { firstPhoto, fullName, productNames } from "./util.home-phone";

const SHOWN = 3;
const PENDING_HREF = "/dashboard/reservations?status=pending&source=home_pending";
const PAST_PENDING_HREF =
  "/dashboard/reservations?status=pending&sort=startDate&sortDirection=asc&source=home_pending";

/** The requests to answer, answered where they are read: the list's own actions and dialogs. */
export const HomePhoneRequests = ({
  pending,
  count,
  pastCount,
  canWrite,
  isNext,
}: {
  pending: PendingHomeReservation[];
  /** Every request still to answer, the rows are the first of them. */
  count: number;
  /** Requests whose start has already passed: one line, never rows. */
  pastCount: number;
  canWrite: boolean;
  /** Nothing else is left today: accepting is the next thing to do. */
  isNext: boolean;
}) => {
  const t = useTranslations("dashboard.home");
  const tReservations = useTranslations("dashboard.reservations");
  const formatMoney = useFormatMoney();
  const router = useRouter();
  const { intl } = useFormatLocale();
  const { timezone, currency } = useStore();
  const { loadingAction, handleStatusChange, openRejectDialog, confirmDialogsProps } =
    useReservationActions({ onChanged: () => router.refresh() });
  const day = (date: Date) => formatStoreDate(date, timezone, "WEEKDAY_DATE", intl);
  if (count <= 0 && pastCount <= 0) return null;

  return (
    <HomePhoneSection title={count > 0 ? t("phone.requests", { count }) : t("pending.title")}>
      <ul className="flex flex-col gap-xl">
        {pending.slice(0, SHOWN).map((request, index) => {
          const reservation = { ...request, currency: request.currency ?? currency };
          const button = cn(PHONE_BUTTON_SHAPE, PHONE_MAIN_BUTTON, "min-w-0 flex-1");
          const disabled = !canWrite || loadingAction !== null;
          return (
            <li key={request.id}>
              <Link
                href={getReservationDetailHref(request.id, "home_pending")}
                className="flex items-center gap-l outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ProductPhoto
                  src={firstPhoto(request.items)}
                  sizes="80px"
                  className="h-14 w-auto shrink-0 corner-xs"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-l font-semibold">
                    {fullName(request.customer)}
                  </span>
                  <span className="block truncate text-body-m text-muted-foreground">
                    {productNames(request.items)}
                  </span>
                  <span className="block text-body-m">
                    {t("phone.range", {
                      start: day(request.startDate),
                      end: day(request.endDate),
                    })}
                  </span>
                  {request.urgency && request.urgency.kind !== "soon" ? (
                    <span className="block text-body-m font-semibold text-destructive">
                      {t(`pending.urgency.${request.urgency.kind}`)}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-body-l font-semibold tabular-nums">
                  {formatMoney(Number.parseFloat(request.totalAmount), {
                    currency: reservation.currency,
                  })}
                </span>
              </Link>
              <div className="mt-m flex gap-m">
                <Button
                  variant="outline"
                  className={cn(button, PHONE_OUTLINE_TONE)}
                  disabled={disabled}
                  data-attr="home.phone-reject"
                  onClick={(event) => openRejectDialog(event, reservation)}
                >
                  {tReservations("counter.action.decline")}
                </Button>
                <Button
                  className={cn(button, isNext && index === 0 && STORE_ACCENT_TONE)}
                  disabled={disabled}
                  isPending={loadingAction === `${request.id}-confirmed`}
                  data-attr="home.phone-accept"
                  onClick={(event) => void handleStatusChange(event, reservation, "confirmed")}
                >
                  {tReservations("phone.accept")}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {count > Math.min(pending.length, SHOWN) ? (
        <Link
          href={PENDING_HREF}
          className="mt-m flex min-h-11 items-center text-body-l font-semibold underline underline-offset-4"
        >
          {t("phone.showAll", { count })}
        </Link>
      ) : null}
      {pastCount > 0 ? (
        <Link
          href={PAST_PENDING_HREF}
          className="mt-m flex min-h-11 items-center text-body-m text-muted-foreground"
        >
          {t.rich("pending.past", {
            count: pastCount,
            strong: (chunks) => <b className="me-xs font-semibold text-foreground">{chunks}</b>,
          })}
        </Link>
      ) : null}
      <ReservationConfirmDialogs {...confirmDialogsProps} />
    </HomePhoneSection>
  );
};
