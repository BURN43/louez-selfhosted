import type { EmailCustomContent } from "@louez/types";

import { getStoreTimezoneLabel } from "../date-time";
import { getEmailTranslations, type EmailLocale } from "../i18n";
import {
  CtaButton,
  InfoCard,
  ReservationPlaces,
  getReservationLegPlaces,
  type ReservationEmailPlacesSource,
} from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { emailDate, periodValues } from "./email-date";
import { ContractBlock } from "./reservation-email-blocks";

interface ReminderPickupEmailProps extends EmailStoreProps, ReservationEmailPlacesSource {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  startDate: Date;
  reservationUrl: string;
  /** Set while the customer has not signed the contract: the reminder asks them to. */
  contractSignatureUrl?: string;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  /** Free text the store owner added when sending this reminder by hand. */
  additionalMessage?: string | null;
  locale?: EmailLocale;
}

export function ReminderPickupEmail({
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
  reservationUrl,
  contractSignatureUrl,
  customContent,
  additionalMessage,
  locale = "fr",
  ...reservation
}: ReminderPickupEmailProps) {
  const t = getEmailTranslations(locale);
  const messages = t.reminderPickup;
  const tc = t.common;
  const clock = { locale, storeTimezone, storeCountry };
  const period = periodValues({ startDate }, clock);
  const places = getReservationLegPlaces(
    reservation,
    { name: storeName, address: storeAddress ?? null },
    "pickup",
  );

  return customerEmail({
    storeName,
    logoUrl,
    primaryColor,
    storeAddress,
    storeEmail,
    storePhone,
    design,
    template: "customer_reminder_pickup",
    locale,
    customContent,
    status: "confirmed",
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName,
      ...period.values,
    },
    subjectValues: period.subjectValues,
    blocks: {
      booking: (
        <InfoCard
          label={places[0]?.kind === "delivery" ? tc.legs.delivery : messages.scheduledPickup}
          value={emailDate(startDate, clock)}
          footnote={tc.timezone.replace(
            "{timezone}",
            getStoreTimezoneLabel(startDate, storeTimezone, storeCountry),
          )}
        >
          <ReservationPlaces places={places} messages={tc} quiet />
        </InfoCard>
      ),
      button: (
        <CtaButton href={reservationUrl} label={tc.viewReservation} primaryColor={primaryColor} />
      ),
      contract: contractSignatureUrl && (
        <ContractBlock
          href={contractSignatureUrl}
          text={messages.contractSignature}
          label={messages.signContract}
        />
      ),
    },
    note: additionalMessage,
  });
}

export default ReminderPickupEmail;
