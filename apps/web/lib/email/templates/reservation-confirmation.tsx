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
import { BookingBlock, ContractBlock } from "./reservation-email-blocks";

interface ReservationConfirmationEmailProps
  extends EmailStoreProps, ReservationEmailAmounts, ReservationEmailPlacesSource {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  startDate: Date;
  endDate: Date;
  items: EmailItem[];
  reservationUrl: string;
  contractSignatureUrl?: string;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
  currency?: string;
}

export function ReservationConfirmationEmail({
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
  contractSignatureUrl,
  customContent,
  locale = "fr",
  currency = "EUR",
  ...reservation
}: ReservationConfirmationEmailProps) {
  const t = getEmailTranslations(locale);
  const messages = t.confirmReservation;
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
    template: "customer_reservation_confirmed",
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
          href={reservationUrl}
          label={t.common.viewReservation}
          primaryColor={primaryColor}
        />
      ),
      contract: contractSignatureUrl && (
        <ContractBlock
          href={contractSignatureUrl}
          text={messages.contractSignature}
          label={messages.signContract}
        />
      ),
    },
  });
}

export default ReservationConfirmationEmail;
