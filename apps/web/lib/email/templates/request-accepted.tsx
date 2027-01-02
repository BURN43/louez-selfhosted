import { Link } from "@react-email/components";
import type { EmailCustomContent } from "@louez/types";

import { getCurrencyFormatter, getEmailTranslations, type EmailLocale } from "../i18n";
import {
  CtaButton,
  FooterNote,
  type EmailItem,
  type ReservationEmailAmounts,
  type ReservationEmailPlacesSource,
} from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { periodValues } from "./email-date";
import { BookingBlock, quietLink } from "./reservation-email-blocks";

interface RequestAcceptedEmailProps
  extends EmailStoreProps, ReservationEmailAmounts, ReservationEmailPlacesSource {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  startDate: Date;
  endDate: Date;
  items: EmailItem[];
  reservationUrl: string;
  contractUrl: string;
  termsUrl?: string | null;
  paymentUrl?: string | null;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
  currency?: string;
}

export function RequestAcceptedEmail({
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
  contractUrl,
  termsUrl,
  paymentUrl,
  customContent,
  locale = "fr",
  currency = "EUR",
  ...reservation
}: RequestAcceptedEmailProps) {
  const t = getEmailTranslations(locale);
  const messages = t.requestAccepted;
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
    template: "customer_request_accepted",
    locale,
    customContent,
    status: "confirmed",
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
          href={paymentUrl || reservationUrl}
          label={paymentUrl ? messages.proceedPayment : t.common.viewReservation}
          primaryColor={primaryColor}
        />
      ),
      legal: (
        <FooterNote>
          {termsUrl ? messages.legalAcceptance : messages.contractAvailable}
          <br />
          <Link href={contractUrl} style={quietLink}>
            {messages.viewContract}
          </Link>
          {termsUrl && (
            <>
              {" · "}
              <Link href={termsUrl} style={quietLink}>
                {messages.viewTerms}
              </Link>
            </>
          )}
        </FooterNote>
      ),
    },
  });
}

export default RequestAcceptedEmail;
