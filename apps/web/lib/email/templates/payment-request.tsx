import { Hr, Section } from "@react-email/components";
import type { EmailCustomContent } from "@louez/types";

import { getCurrencyFormatter, getEmailTranslations, type EmailLocale } from "../i18n";
import { CtaButton, DetailRow, FooterNote, styles } from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";

interface PaymentRequestEmailProps extends EmailStoreProps {
  customerFirstName: string;
  reservationNumber: string;
  amount: number;
  /**
   * `stripe`: a payment link with an amount and description, secured notice.
   * `manual`: the store owner asks for payment by hand from a reservation —
   * no payment link exists, the CTA opens the customer's reservation page.
   */
  variant?: "stripe" | "manual";
  description?: string;
  paymentUrl: string;
  customMessage?: string | null;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
  currency?: string;
}

export function PaymentRequestEmail({
  customerFirstName,
  reservationNumber,
  amount,
  variant = "stripe",
  description,
  paymentUrl,
  customMessage,
  customContent,
  locale = "fr",
  currency = "EUR",
  ...store
}: PaymentRequestEmailProps) {
  const t = getEmailTranslations(locale);
  const messages = t.paymentRequest;
  const money = getCurrencyFormatter(locale, currency)(amount);
  const isManual = variant === "manual";

  return customerEmail({
    ...store,
    template: isManual ? "manual_payment_request" : "customer_payment_requested",
    locale,
    customContent,
    status: "paymentDue",
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName: store.storeName,
      amount: money,
    },
    blocks: {
      amount: (
        <Section style={styles.card}>
          {!isManual && description && (
            <>
              <DetailRow label={messages.description} value={description} />
              <Hr style={styles.hr} />
            </>
          )}
          <DetailRow label={messages.amountDue} value={money} emphasis="amount" />
        </Section>
      ),
      button: (
        <>
          <CtaButton
            href={paymentUrl}
            label={isManual ? t.common.viewReservation : messages.payNow.replace("{amount}", money)}
            primaryColor={store.primaryColor}
          />
          {!isManual && <FooterNote>{messages.securePayment}</FooterNote>}
        </>
      ),
    },
    note: customMessage,
  });
}

export default PaymentRequestEmail;
