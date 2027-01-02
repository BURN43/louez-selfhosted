import type { EmailCustomContent } from "@louez/types";

import type { EmailLocale } from "../i18n";
import { ReservationPeriod } from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { periodValues } from "./email-date";

interface RequestReceivedEmailProps extends EmailStoreProps {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  startDate: Date;
  endDate: Date;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
}

export function RequestReceivedEmail({
  storeTimezone,
  storeCountry,
  customerFirstName,
  reservationNumber,
  startDate,
  endDate,
  customContent,
  locale = "fr",
  ...store
}: RequestReceivedEmailProps) {
  const clock = { locale, storeTimezone, storeCountry };
  const period = periodValues({ startDate, endDate }, clock);

  return customerEmail({
    ...store,
    template: "customer_request_received",
    locale,
    customContent,
    status: "pending",
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName: store.storeName,
      ...period.values,
    },
    subjectValues: period.subjectValues,
    blocks: { booking: <ReservationPeriod startDate={startDate} endDate={endDate} {...clock} /> },
  });
}

export default RequestReceivedEmail;
