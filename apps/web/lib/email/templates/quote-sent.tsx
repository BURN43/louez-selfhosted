import type { EmailCustomContent } from "@louez/types";

import { getCurrencyFormatter, getEmailTranslations, type EmailLocale } from "../i18n";
import {
  CtaButton,
  type EmailItem,
  type ReservationEmailAmounts,
  type ReservationEmailPlacesSource,
} from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { periodValues } from "./email-date";
import { BookingBlock } from "./reservation-email-blocks";

interface QuoteSentEmailProps
  extends EmailStoreProps, ReservationEmailAmounts, ReservationEmailPlacesSource {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  startDate: Date;
  endDate: Date;
  items: EmailItem[];
  reservationUrl: string;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
  currency?: string;
}

export function QuoteSentEmail({
  storeName,
  logoUrl,
  primaryColor,
  storeAddress,
  storeEmail,
  storePhone,
  design,
  storeTimezone,
  storeCountry,
  customerFirstName,
  reservationNumber,
  startDate,
  endDate,
  items,
  reservationUrl,
  customContent,
  locale = "fr",
  currency = "EUR",
  ...reservation
}: QuoteSentEmailProps) {
  const t = getEmailTranslations(locale);
  const money = getCurrencyFormatter(locale, currency);
  const clock = { locale, storeTimezone, storeCountry };
  const period = periodValues({ startDate, endDate }, clock);

  return customerEmail({
    storeName,
    logoUrl,
    primaryColor,
    storeAddress,
    storeEmail,
    storePhone,
    design,
    template: "customer_quote_sent",
    locale,
    customContent,
    status: "quote",
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName,
      ...period.values,
      total: money(reservation.total),
      deposit: money(reservation.deposit ?? 0),
    },
    subjectValues: period.subjectValues,
    blocks: {
      booking: (
        <BookingBlock
          {...reservation}
          {...clock}
          storeName={storeName}
          storeAddress={storeAddress}
          startDate={startDate}
          endDate={endDate}
          items={items}
          currency={currency}
        />
      ),
      button: (
        <CtaButton
          href={reservationUrl}
          label={t.quoteSent.viewQuote}
          primaryColor={primaryColor}
        />
      ),
    },
  });
}

export default QuoteSentEmail;
