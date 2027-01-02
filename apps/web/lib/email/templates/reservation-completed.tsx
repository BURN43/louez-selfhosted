import type { EmailCustomContent } from "@louez/types";

import { getEmailTranslations, type EmailLocale } from "../i18n";
import { ReservationPeriod } from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { periodValues } from "./email-date";
import { ShopBlock } from "./reservation-email-blocks";

interface ReservationCompletedEmailProps extends EmailStoreProps {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  startDate: Date;
  endDate: Date;
  storefrontUrl?: string;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
}

/**
 * Everything is back: the store's thanks. It says nothing of the deposit,
 * whose return is its own step.
 */
export function ReservationCompletedEmail({
  storeTimezone,
  storeCountry,
  customerFirstName,
  reservationNumber,
  startDate,
  endDate,
  storefrontUrl,
  customContent,
  locale = "fr",
  ...store
}: ReservationCompletedEmailProps) {
  const messages = getEmailTranslations(locale).reservationCompleted;
  const clock = { locale, storeTimezone, storeCountry };
  const period = periodValues({ startDate, endDate }, clock);

  return customerEmail({
    ...store,
    template: "customer_reservation_completed",
    locale,
    customContent,
    status: "completed",
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName: store.storeName,
      ...period.values,
    },
    subjectValues: period.subjectValues,
    blocks: {
      booking: <ReservationPeriod startDate={startDate} endDate={endDate} {...clock} />,
      shop: storefrontUrl && <ShopBlock href={storefrontUrl} label={messages.rentAgain} />,
    },
  });
}

export default ReservationCompletedEmail;
