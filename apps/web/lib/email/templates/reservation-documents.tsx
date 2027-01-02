import type { EmailCustomContent, SentReservationDocument } from "@louez/types";

import { getEmailTranslations, type EmailLocale } from "../i18n";
import { CtaButton, EmailText } from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";

interface ReservationDocumentsEmailProps extends EmailStoreProps {
  customerFirstName: string;
  reservationNumber: string;
  reservationUrl: string;
  documents: SentReservationDocument[];
  /** What the member typed for this send. */
  message?: string;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
}

export function ReservationDocumentsEmail({
  customerFirstName,
  reservationNumber,
  reservationUrl,
  documents,
  message,
  customContent,
  locale = "fr",
  ...store
}: ReservationDocumentsEmailProps) {
  const t = getEmailTranslations(locale);

  return customerEmail({
    ...store,
    template: "documents",
    locale,
    customContent,
    values: { name: customerFirstName, number: reservationNumber, storeName: store.storeName },
    blocks: {
      documents: documents.map(({ key, name, number }) => (
        <EmailText key={key} bold style={{ margin: "0 0 8px 0" }}>
          {[t.documents.types[name], number].filter(Boolean).join(" ")}
        </EmailText>
      )),
      button: (
        <CtaButton
          href={reservationUrl}
          label={t.common.viewReservation}
          primaryColor={store.primaryColor}
        />
      ),
    },
    note: message,
  });
}
