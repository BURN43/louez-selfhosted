import { Section } from "@react-email/components";
import type { EmailCustomContent } from "@louez/types";

import { getCurrencyFormatter, getEmailTranslations, type EmailLocale } from "../i18n";
import { CtaButton, DetailRow, EmailText, FooterNote, styles } from "./components";
import { customerEmail, type EmailStoreProps } from "./customer-email";

interface DepositAuthorizationRequestEmailProps extends EmailStoreProps {
  customerFirstName: string;
  reservationNumber: string;
  depositAmount: number;
  authorizationUrl: string;
  customMessage?: string;
  /** The store's own version of the e-mail, or its older settings. */
  customContent?: EmailCustomContent;
  locale?: EmailLocale;
  currency?: string;
}

export function DepositAuthorizationRequestEmail({
  customerFirstName,
  reservationNumber,
  depositAmount,
  authorizationUrl,
  customMessage,
  customContent,
  locale = "fr",
  currency = "EUR",
  ...store
}: DepositAuthorizationRequestEmailProps) {
  const t = getEmailTranslations(locale);
  const messages = t.depositAuthorizationRequest;
  const money = getCurrencyFormatter(locale, currency)(depositAmount);

  return customerEmail({
    ...store,
    template: "customer_deposit_authorization_requested",
    locale,
    customContent,
    values: {
      name: customerFirstName,
      number: reservationNumber,
      storeName: store.storeName,
      amount: money,
    },
    blocks: {
      amount: (
        <Section style={styles.card}>
          <DetailRow label={t.common.deposit} value={money} emphasis="amount" />
        </Section>
      ),
      button: (
        <>
          <CtaButton
            href={authorizationUrl}
            label={messages.authorizeNow}
            primaryColor={store.primaryColor}
          />
          <EmailText small>{messages.linkFallback}</EmailText>
          <EmailText small style={{ wordBreak: "break-all" }}>
            {authorizationUrl}
          </EmailText>
          <FooterNote>{messages.securePayment}</FooterNote>
        </>
      ),
    },
    note: customMessage,
  });
}

export default DepositAuthorizationRequestEmail;
