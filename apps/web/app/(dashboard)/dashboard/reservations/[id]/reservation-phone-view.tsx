"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  EllipsisVertical,
  MessageCircle,
  Phone,
} from "lucide-react";

import { Badge, Button } from "@louez/ui";
import { cn } from "@louez/utils";

import { PhoneActionBar } from "@/components/dashboard/phone/phone-action-bar";
import { PhonePageHeader } from "@/components/dashboard/phone/phone-page-header";
import {
  PHONE_BUTTON_SHAPE,
  PHONE_INK_TONE,
  PHONE_MAIN_BUTTON,
  PHONE_OUTLINE_TONE,
  PHONE_ROW_BUTTON,
  STORE_ACCENT_TONE,
} from "@/components/dashboard/phone/util.phone-tones";
import { PhoneContactPopover } from "@/components/dashboard/phone-contact-popover";
import { TestBadge } from "@/components/dashboard/test-reservation/test-badge";
import { ProductImage } from "@/components/product/product-image";
import { useStore } from "@/contexts/store-context";
import { useFormatLocale } from "@/hooks/use-format-locale";
import { normalizePhoneNumber } from "@/lib/sms/phone";
import { formatStoreDate } from "@/lib/utils/store-date";

import { PrimaryTransition } from "./reservation-counter-panel";
import { ReservationActionsMenu, type ReservationMenuGroup } from "./reservation-header";
import { useReservationPage } from "./reservation-page-context";
import { SplitAction } from "./split-action";
import { lineName } from "./util.partial-returns";
import { READ_ONLY_COUNTER_ACTIONS, type CounterPoint } from "./util.reservation-counter";
import { phonePoints, phoneTotal } from "./util.reservation-phone";

const ROW_ACTION = cn(PHONE_ROW_BUTTON, PHONE_OUTLINE_TONE);

const customerNameOf = (reservation: any) => {
  const customer = reservation.customer;
  return customer ? `${customer.firstName ?? ""} ${customer.lastName ?? ""}`.trim() : "";
};

/** A block of the page, edge to edge, a hairline above it. */
const Block = ({ children, className }: { children: ReactNode; className?: string }) => (
  <section
    className={cn(
      "-mx-(--dashboard-gutter) edge-t-s border-border px-(--dashboard-gutter) py-xl first:edge-t-none",
      className,
    )}
  >
    {children}
  </section>
);

/** Who, in which state, and every other action: the phone's header of a booking. */
export const ReservationPhoneHeader = ({
  backHref,
  onBack,
  menuGroups,
  menuOpen,
  onMenuOpenChange,
}: {
  backHref: string;
  onBack?: () => void;
  menuGroups: ReservationMenuGroup[];
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
}) => {
  const t = useTranslations("dashboard.reservations");
  const { reservation, model, format } = useReservationPage();
  const start = new Date(reservation.startDate);
  const end = new Date(reservation.endDate);
  const delivers = reservation.outboundMethod === "address";
  const when = (key: string, date: Date) =>
    t(key, { day: format.day(date), time: format.time(date) });
  const detail = (() => {
    switch (model.phase) {
      case "pending":
      case "pending-payment":
        return t("phone.received", { when: format.relative(new Date(reservation.createdAt)) });
      case "confirmed-ahead":
      case "confirmed-today":
        return when(delivers ? "phone.deliveryAt" : "phone.pickupAt", start);
      case "ongoing":
        return when("phone.returnAt", end);
      default:
        return model.title;
    }
  })();

  return (
    <PhonePageHeader
      back={
        <Button
          variant="ghost"
          size="icon"
          touch
          aria-label={t("counter.queue.back")}
          className="-ms-m shrink-0"
          data-attr="reservation-detail.phone-back"
          {...(onBack ? { onClick: onBack } : { render: <Link href={backHref} /> })}
        >
          <ArrowLeft />
        </Button>
      }
      title={customerNameOf(reservation) || t("counter.noCustomer")}
      subtitle={
        <span className={cn(model.late && "text-destructive")}>
          {t("phone.subtitle", {
            status:
              reservation.status === "pending"
                ? t("phone.request")
                : t(`status.${reservation.status}`),
            detail,
          })}
        </span>
      }
      action={
        <ReservationActionsMenu
          groups={menuGroups}
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          trigger={
            <Button
              variant="ghost"
              touch
              className="-me-m shrink-0 px-m in-[.theme-lagon]:px-m in-[.theme-lagon]:font-semibold"
              data-attr="reservation-detail.phone-more"
            >
              {t("phone.more")}
              <EllipsisVertical data-slot="icon" />
            </Button>
          }
        />
      }
    />
  );
};

/** What goes out: the photo is how the team knows the machine. */
const Items = ({
  note,
  onAssignUnits,
}: {
  note: ReactNode;
  onAssignUnits?: (itemId: string) => void;
}) => {
  const t = useTranslations("dashboard.reservations");
  const { reservation } = useReservationPage();
  const items = (Array.isArray(reservation.items) ? reservation.items : []) as any[];
  const single = items.length === 1;
  return (
    <>
      <ul className={cn("grid gap-l", !single && "grid-cols-2")}>
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0 items-center gap-m">
            <ProductImage
              src={item.productSnapshot?.images?.[0] ?? item.product?.images?.[0] ?? null}
              alt=""
              inset={false}
              sizes={single ? "136px" : "64px"}
              containerClassName={cn("shrink-0 corner-xs", single ? "w-34" : "w-16")}
            />
            <div className="min-w-0">
              <p
                className={cn(
                  "font-semibold text-pretty hyphens-auto wrap-anywhere",
                  single ? "text-body-l" : "text-body-m",
                )}
              >
                {lineName(item as never)}
              </p>
              {single || item.quantity > 1 ? (
                <p className="text-body-m text-muted-foreground">
                  {t("phone.pieces", { count: item.quantity })}
                </p>
              ) : null}
              {item.assignedUnits?.length ? (
                <p className="text-body-m text-muted-foreground">
                  {item.assignedUnits
                    .map((unit: { identifierSnapshot?: string | null }) => unit.identifierSnapshot)
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : onAssignUnits && item.product?.trackUnits ? (
                <Button
                  variant="link"
                  className="h-11 px-0 text-left text-body-m whitespace-normal"
                  onClick={() => onAssignUnits(item.id)}
                >
                  {t("unitAssignment.assignUnits")}
                </Button>
              ) : null}
              {single ? note : null}
            </div>
          </li>
        ))}
      </ul>
      {single ? null : note}
    </>
  );
};

const Period = ({ onChangeReturn }: { onChangeReturn?: () => void }) => {
  const t = useTranslations("dashboard.reservations");
  const { intl: locale } = useFormatLocale();
  const { reservation, format, timezone } = useReservationPage();
  const end = (label: string, value: string | Date) => {
    const date = new Date(value);
    return (
      <div className="min-w-0 px-l py-m">
        <p className="text-body-m text-muted-foreground">{label}</p>
        <time
          dateTime={date.toISOString()}
          title={format.fullDateTime(date)}
          className="text-body-l tabular-nums"
        >
          <strong className="font-semibold whitespace-nowrap">
            {formatStoreDate(date, timezone, "WEEKDAY_DATE", locale)}
          </strong>{" "}
          {format.time(date)}
        </time>
      </div>
    );
  };
  return (
    <div className="corner-s border border-muted-foreground/70">
      <div className="grid grid-cols-2 divide-x divide-muted-foreground/70">
        {end(
          t(reservation.outboundMethod === "address" ? "phone.delivery" : "phone.pickup"),
          reservation.startDate,
        )}
        {end(
          t(reservation.returnMethod === "address" ? "phone.collection" : "phone.return"),
          reservation.endDate,
        )}
      </div>
      {onChangeReturn ? (
        <button
          type="button"
          data-attr="reservation-detail.phone-change-return"
          onClick={onChangeReturn}
          className="flex min-h-12 w-full items-center gap-m border-t border-muted-foreground/70 px-l text-start text-body-l font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CalendarDays aria-hidden className="size-5 shrink-0" />
          <span className="flex-1">{t("phone.changeReturnDate")}</span>
          <ChevronRight aria-hidden className="size-5 shrink-0" />
        </button>
      ) : null}
    </div>
  );
};

/** Calling and writing, one tap each; the number itself opens SMS and copy. */
const Contact = () => {
  const t = useTranslations("dashboard.reservations");
  const tContact = useTranslations("dashboard.phoneContact");
  const { country } = useStore();
  const { reservation } = useReservationPage();
  const phone: string | null = reservation.customer?.phone || null;
  if (!phone) return null;
  const dialled = normalizePhoneNumber(phone, country) ?? phone;
  const digits = dialled.replace(/\D/g, "");
  const button = cn(PHONE_BUTTON_SHAPE, ROW_ACTION, "h-12 in-[.theme-lagon]:h-12 flex-1");
  return (
    <div>
      <div className="flex gap-m">
        <Button
          variant="outline"
          className={button}
          data-attr="reservation-detail.phone-call"
          render={<a href={`tel:${dialled}`} />}
        >
          <Phone data-slot="icon" />
          {tContact("call")}
        </Button>
        {digits ? (
          <Button
            variant="outline"
            className={button}
            data-attr="reservation-detail.phone-whatsapp"
            render={<a href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" />}
          >
            <MessageCircle data-slot="icon" />
            {tContact("whatsapp")}
          </Button>
        ) : null}
      </div>
      <p className="mt-xs flex items-center gap-s text-body-m text-muted-foreground">
        {t("phone.phoneLabel")}
        <PhoneContactPopover phone={phone} />
      </p>
    </div>
  );
};

const AmountRow = ({
  label,
  amount,
  strong,
}: {
  label: string;
  amount: string;
  strong?: boolean;
}) => (
  <div
    className={cn(
      "flex items-baseline justify-between gap-l py-s",
      strong && "mt-s edge-t-s border-border pt-l",
    )}
  >
    <dt className={strong ? "text-body-xl font-semibold" : "text-body-l"}>{label}</dt>
    <dd className={cn("font-semibold tabular-nums", strong ? "text-body-xl" : "text-body-l")}>
      {amount}
    </dd>
  </div>
);

/** What a request is worth, and what is paid at the counter. */
const Amounts = ({ length }: { length: string }) => {
  const t = useTranslations("dashboard.reservations");
  const { figures, format, reservation, stripeConfigured } = useReservationPage();
  const total = phoneTotal(figures, {
    paidOnline: stripeConfigured || figures.hasOnlinePaymentPending || figures.rentalPaid > 0,
    delivers: reservation.outboundMethod === "address",
  });
  return (
    <dl>
      <AmountRow
        label={t("phone.rentalFor", { length })}
        amount={format.money(figures.rentalTotal)}
      />
      {figures.deposit.amount > 0 ? (
        <AmountRow
          label={t("phone.depositRefunded")}
          amount={format.money(figures.deposit.amount)}
        />
      ) : null}
      {figures.rentalPaid > 0 ? (
        <AmountRow label={t("payment.paid")} amount={format.money(figures.rentalPaid)} />
      ) : null}
      {total ? (
        <AmountRow label={t(total.label)} amount={format.money(total.amount)} strong />
      ) : null}
    </dl>
  );
};

/** One step: a check once done, and the next one to do stands out. */
const PointRow = ({ point, next }: { point: CounterPoint; next: boolean }) => {
  const t = useTranslations("dashboard.reservations");
  const { run, canWrite, readOnly } = useReservationPage();
  const writable = (canWrite && !readOnly) || READ_ONLY_COUNTER_ACTIONS.has(point.action);
  // No hover on a phone: why a button is off is said on the row itself.
  const reason = point.disabledReason ?? (writable ? undefined : t("counter.disabled.readOnly"));
  return (
    <li className="flex items-center gap-m edge-t-s border-border py-m">
      {point.done ? (
        <Check aria-label={t("phone.done")} className="size-5 shrink-0 text-success" />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className={cn("text-body-l font-semibold text-pretty", point.warning && "text-warning")}>
          {point.label}
        </p>
        {point.detail ? (
          <p className="text-body-m text-pretty text-muted-foreground">{point.detail}</p>
        ) : null}
        {reason ? <p className="text-body-m text-pretty text-muted-foreground">{reason}</p> : null}
      </div>
      <SplitAction
        dataAttr={`phone-point-${point.id}`}
        variant="outline"
        shape={PHONE_BUTTON_SHAPE}
        className={cn(
          PHONE_ROW_BUTTON,
          point.done
            ? "border-transparent bg-transparent shadow-none in-[.theme-lagon]:border-transparent in-[.theme-lagon]:bg-transparent"
            : next
              ? PHONE_INK_TONE
              : PHONE_OUTLINE_TONE,
        )}
        groupClassName="min-w-31 shrink-0"
        mainClassName="flex-1"
        onMain={() => run(point.action)}
        more={
          reason
            ? undefined
            : point.more?.map((choice) => ({ ...choice, onSelect: () => run(choice.id) }))
        }
        moreLabel={t("counter.primary.moreFor", { action: point.actionLabel })}
        disabled={Boolean(reason)}
      >
        {point.actionLabel}
      </SplitAction>
    </li>
  );
};

/** A row that leads on: the payments' ledger, the rest of the booking. */
const LinkRow = ({
  label,
  detail,
  dataAttr,
  expanded,
  onClick,
}: {
  label: string;
  detail?: string;
  dataAttr: string;
  /** Given, the row opens what follows it instead of a panel. */
  expanded?: boolean;
  onClick: () => void;
}) => {
  const Icon = expanded === undefined ? ChevronRight : ChevronDown;
  return (
    <button
      type="button"
      data-attr={`reservation-detail.${dataAttr}`}
      aria-expanded={expanded}
      onClick={onClick}
      className="flex min-h-13 w-full items-center gap-m edge-t-s border-border py-s text-start text-body-l outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="min-w-0 flex-1">{label}</span>
      {detail ? (
        <span className="text-body-m text-muted-foreground tabular-nums">{detail}</span>
      ) : null}
      <Icon aria-hidden className={cn("size-5 shrink-0", expanded && "rotate-180")} />
    </button>
  );
};

/**
 * A booking on a phone: what goes out and when, how to reach the customer,
 * then the money of a request or the points left before the next step. The
 * desktop's sections follow behind one row (`detailsOpen`), none is lost.
 */
export const ReservationPhoneView = ({
  onChangeReturn,
  onAssignUnits,
  detailsOpen,
  onDetailsOpenChange,
}: {
  /** The booking can still be edited: its return date is one tap away. */
  onChangeReturn?: () => void;
  /** Opens the line whose units are still to pick. */
  onAssignUnits?: (itemId: string) => void;
  detailsOpen: boolean;
  onDetailsOpenChange: (open: boolean) => void;
}) => {
  const t = useTranslations("dashboard.reservations");
  const { reservation, model, figures, format, settled, openLedger, collectBoth } =
    useReservationPage();
  const status: string = reservation.status;
  const unanswered = status === "pending" || status === "quote";
  const points = phonePoints({ status, model, figures, format, settled });
  const next = status === "confirmed" ? points.find((point) => !point.done) : undefined;
  // Closed with nothing left to do: the line that says so stays, above what was done.
  const closed = status === "completed" && points.every((point) => point.done);
  const length = format.length(new Date(reservation.startDate), new Date(reservation.endDate));
  const delivers = reservation.outboundMethod === "address";
  const address = [reservation.deliveryAddress, reservation.deliveryCity]
    .filter(Boolean)
    .join(", ");
  const heading =
    status === "confirmed" && points.length > 0
      ? t("phone.beforePickup")
      : status === "ongoing" && points.length > 0
        ? t("phone.beforeReturn")
        : model.pointsHeading;
  const quiet =
    !unanswered && (heading || model.quietNote) ? (
      <p className="flex items-center gap-s pb-l text-body-l font-semibold">
        <Check aria-hidden className="size-5 shrink-0" />
        {heading || model.quietNote}
      </p>
    ) : null;

  return (
    <div className="md:hidden">
      <Block className="flex flex-col gap-l">
        {reservation.source === "phone" ? (
          <Badge variant="submitted" className="self-start">
            <Phone />
            {t("sourcePhone")}
          </Badge>
        ) : null}
        <TestBadge reservationId={reservation.id} />
        <Items
          onAssignUnits={status === "confirmed" ? onAssignUnits : undefined}
          note={
            unanswered && model.quietNote ? (
              <p className="mt-xs flex items-center gap-s text-body-m font-semibold">
                {model.quietDone ? <Check aria-hidden className="size-4 shrink-0" /> : null}
                {model.quietNote}
              </p>
            ) : null
          }
        />
        <div>
          <Period onChangeReturn={unanswered ? undefined : onChangeReturn} />
          {unanswered || delivers ? (
            <p className="mt-m text-body-m text-muted-foreground">
              {t("phone.stay", {
                length,
                mode: delivers
                  ? address
                    ? t("phone.toAddress", { address })
                    : t("phone.delivery")
                  : t("phone.inStore"),
              })}
            </p>
          ) : null}
        </div>
        {unanswered ? null : <Contact />}
      </Block>
      {unanswered ? (
        <Block className="flex flex-col gap-l">
          <Contact />
        </Block>
      ) : null}
      {reservation.customerNotes?.trim() ? (
        <Block className={cn(unanswered && "-mt-l edge-t-none pt-zero")}>
          <p className="text-body-m text-muted-foreground">{t("phone.message")}</p>
          <p className="mt-xxs text-body-l whitespace-pre-wrap text-pretty">
            {reservation.customerNotes}
          </p>
        </Block>
      ) : null}
      <Block className="pb-zero">
        {unanswered ? <Amounts length={length} /> : null}
        {points.length > 0 ? (
          <>
            {closed ? (
              quiet
            ) : heading ? (
              <h2 data-phone-title className={cn("mb-m text-body-xl", unanswered && "mt-l")}>
                {heading}
              </h2>
            ) : null}
            {collectBoth ? (
              <Button
                className={cn("mb-l w-full tabular-nums", PHONE_BUTTON_SHAPE, PHONE_MAIN_BUTTON)}
                data-attr="reservation-detail.phone-collect"
                onClick={collectBoth.open}
              >
                {t("payment.collect.title", { amount: format.money(collectBoth.amount) })}
              </Button>
            ) : null}
            <ul>
              {points.map((point) => (
                <PointRow key={point.id} point={point} next={point === next} />
              ))}
            </ul>
          </>
        ) : (
          quiet
        )}
        {unanswered ? null : (
          <LinkRow
            label={t("payments")}
            detail={t("counter.ledgerPaid", {
              paid: format.money(figures.rentalPaid),
              total: format.money(figures.rentalTotal),
            })}
            dataAttr="phone-payments"
            onClick={() => openLedger("payments")}
          />
        )}
        <LinkRow
          label={t("phone.details")}
          dataAttr="phone-details"
          expanded={detailsOpen}
          onClick={() => onDetailsOpenChange(!detailsOpen)}
        />
      </Block>
    </div>
  );
};

/** The next step under the thumb; a request is turned down right beside being accepted. */
export const ReservationPhoneBar = ({
  onReject,
  onBeforePrimary,
}: {
  onReject?: () => void;
  onBeforePrimary: () => void;
}) => {
  const t = useTranslations("dashboard.reservations");
  const { model, runSecondary, primaryPending } = useReservationPage();
  const kind = model.primary?.kind;
  const label =
    kind === "accept" && !model.primary?.warning
      ? t("phone.accept")
      : kind === "pickup"
        ? t("counter.primary.handOver")
        : undefined;
  return (
    <PhoneActionBar>
      {onReject ? (
        <Button
          variant="outline"
          className={cn(PHONE_BUTTON_SHAPE, PHONE_MAIN_BUTTON, PHONE_OUTLINE_TONE, "flex-2 px-m")}
          data-attr="reservation-detail.phone-reject"
          onClick={onReject}
        >
          {t("counter.action.decline")}
        </Button>
      ) : null}
      {model.primary ? (
        <div className="min-w-0 flex-3">
          <PrimaryTransition
            phone={{
              label,
              shape: PHONE_BUTTON_SHAPE,
              tone: cn(PHONE_MAIN_BUTTON, !model.primary.warning && STORE_ACCENT_TONE),
            }}
            onBeforeMain={onBeforePrimary}
          />
        </div>
      ) : model.secondary ? (
        <Button
          variant="outline"
          className={cn(PHONE_BUTTON_SHAPE, PHONE_MAIN_BUTTON, PHONE_OUTLINE_TONE, "flex-1")}
          data-attr="reservation-detail.phone-hand-over-now"
          isPending={primaryPending}
          onClick={runSecondary}
        >
          {model.secondary.label}
        </Button>
      ) : null}
    </PhoneActionBar>
  );
};
