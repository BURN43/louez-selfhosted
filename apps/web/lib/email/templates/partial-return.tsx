import type { EmailCustomContent } from "@louez/types";

import { getStoreTimezoneLabel } from "../date-time";
import { standardEmailSubject } from "../editor/standard-emails";
import { fillEmailText } from "../editor/text";
import { getEmailTranslations, type EmailLocale } from "../i18n";
import { EmailText, InfoCard, InfoCardItem } from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";
import { emailDate, periodValues } from "./email-date";
import { NamedItems } from "./reservation-email-blocks";

/** A line of the receipt: the product, how many, and its tracked units by identifier. */
export interface PartialReturnEmailLine {
  name: string;
  quantity: number;
  units?: string[];
}

interface PartialReturnEmailProps extends EmailStoreProps {
  storeTimezone?: string | null;
  storeCountry?: string | null;
  customerFirstName: string;
  reservationNumber: string;
  /** When the items came back. */
  returnedAt: Date;
  /** What came back with this return. */
  returned: PartialReturnEmailLine[];
  /** What is still out after it. */
  stillOut: PartialReturnEmailLine[];
  /** When what is still out is due back. */
  endDate: Date;
  /** A deposit is held until everything is back. */
  depositHeld: boolean;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
}

/**
 * The customer's receipt of a partial return: what came back and when, what
 * is still out and until when, in the store's time zone. The rental's amount
 * does not change, and a deposit stays held until everything is back.
 */
export function PartialReturnEmail({
  storeTimezone,
  storeCountry,
  customerFirstName,
  reservationNumber,
  returnedAt,
  returned,
  stillOut,
  endDate,
  depositHeld,
  customContent,
  locale = "fr",
  ...store
}: PartialReturnEmailProps) {
  const t = getEmailTranslations(locale);
  const messages = t.partialReturn;
  const clock = { locale, storeTimezone, storeCountry };
  const period = periodValues({ endDate }, clock);

  return customerEmail({
    ...store,
    template: "customer_partial_return",
    locale,
    customContent,
    status: "ongoing",
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName: store.storeName,
      ...period.values,
    },
    subjectValues: period.subjectValues,
    blocks: {
      returned: (
        <>
          <InfoCard label={messages.returnedNowLabel} value={<NamedItems items={returned} />}>
            <InfoCardItem label={messages.returnedAtLabel} value={emailDate(returnedAt, clock)} />
          </InfoCard>
          {stillOut.length > 0 ? (
            <InfoCard
              label={messages.stillOutLabel}
              value={<NamedItems items={stillOut} />}
              footnote={t.common.timezone.replace(
                "{timezone}",
                getStoreTimezoneLabel(returnedAt, storeTimezone, storeCountry),
              )}
            >
              <InfoCardItem label={messages.dueBackLabel} value={emailDate(endDate, clock)} />
            </InfoCard>
          ) : (
            <EmailText>{messages.nothingStillOut}</EmailText>
          )}
          {depositHeld && <EmailText>{messages.depositHeld}</EmailText>}
        </>
      ),
    },
  });
}

/** The receipt's subject, in the customer's language. */
export const getPartialReturnEmailSubject = (
  locale: EmailLocale,
  reservationNumber: string,
  storeName: string,
): string =>
  fillEmailText(standardEmailSubject("customer_partial_return", locale), {
    number: reservationNumber,
    storeName,
  });

export default PartialReturnEmail;
