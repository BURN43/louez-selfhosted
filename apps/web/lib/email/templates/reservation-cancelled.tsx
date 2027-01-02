import type { EmailCustomContent } from "@louez/types";

import { getEmailTranslations, type EmailLocale } from "../i18n";
import { InfoCardItem, ReservationPeriod } from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { periodValues } from "./email-date";
import { NamedItems, ShopBlock } from "./reservation-email-blocks";

interface ReservationCancelledEmailProps extends EmailStoreProps {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  startDate: Date;
  endDate: Date;
  items: Array<{ name: string; quantity: number }>;
  storefrontUrl?: string;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
}

/**
 * The store cancelled the reservation: its number, dates and items, and how
 * to reach the store. It says nothing of a refund: a cancellation refunds
 * nothing by itself, and a refund is its own step.
 */
export function ReservationCancelledEmail({
  storeTimezone,
  storeCountry,
  customerFirstName,
  reservationNumber,
  startDate,
  endDate,
  items,
  storefrontUrl,
  customContent,
  locale = "fr",
  ...store
}: ReservationCancelledEmailProps) {
  const messages = getEmailTranslations(locale).reservationCancelled;
  const clock = { locale, storeTimezone, storeCountry };
  const period = periodValues({ startDate, endDate }, clock);

  return customerEmail({
    ...store,
    template: "customer_reservation_cancelled",
    locale,
    customContent,
    status: "cancelled",
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName: store.storeName,
      ...period.values,
    },
    subjectValues: period.subjectValues,
    blocks: {
      booking: (
        <ReservationPeriod startDate={startDate} endDate={endDate} {...clock}>
          {items.length > 0 && (
            <InfoCardItem label={messages.itemsLabel} quiet value={<NamedItems items={items} />} />
          )}
        </ReservationPeriod>
      ),
      shop: storefrontUrl && <ShopBlock href={storefrontUrl} label={messages.browseEquipment} />,
    },
  });
}

export default ReservationCancelledEmail;
