import type { EmailCustomContent } from "@louez/types";

import { getStoreTimezoneLabel } from "../date-time";
import { getEmailTranslations, type EmailLocale } from "../i18n";
import {
  InfoCard,
  ReservationPlaces,
  getReservationLegPlaces,
  type ReservationEmailPlacesSource,
} from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { emailDate, periodValues } from "./email-date";

interface ReminderReturnEmailProps extends EmailStoreProps, ReservationEmailPlacesSource {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  endDate: Date;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  /** Free text the store owner added when sending this reminder by hand. */
  additionalMessage?: string | null;
  locale?: EmailLocale;
}

export function ReminderReturnEmail({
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
  endDate,
  customContent,
  additionalMessage,
  locale = "fr",
  ...reservation
}: ReminderReturnEmailProps) {
  const t = getEmailTranslations(locale);
  const messages = t.reminderReturn;
  const tc = t.common;
  const clock = { locale, storeTimezone, storeCountry };
  const period = periodValues({ endDate }, clock);
  const places = getReservationLegPlaces(
    reservation,
    { name: storeName, address: storeAddress ?? null },
    "return",
  );

  return customerEmail({
    storeName,
    logoUrl,
    primaryColor,
    storeAddress,
    storeEmail,
    storePhone,
    design,
    template: "customer_reminder_return",
    locale,
    customContent,
    status: "ongoing",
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
          label={places[0]?.kind === "collection" ? tc.legs.collection : messages.scheduledReturn}
          value={emailDate(endDate, clock)}
          footnote={tc.timezone.replace(
            "{timezone}",
            getStoreTimezoneLabel(endDate, storeTimezone, storeCountry),
          )}
        >
          <ReservationPlaces places={places} messages={tc} quiet />
        </InfoCard>
      ),
    },
    note: additionalMessage,
  });
}

export default ReminderReturnEmail;
