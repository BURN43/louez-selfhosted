import { getEmailTranslations, type EmailLocale } from "../i18n";
import { BaseLayout } from "./base-layout";
import { EmailHeading, EmailText } from "./components";

interface DeliveryTestEmailProps {
  storeName: string;
  logoUrl?: string | null;
  storeEmail?: string | null;
  storePhone?: string | null;
  storeAddress?: string | null;
  locale?: EmailLocale;
}

export function DeliveryTestEmail({ locale = "fr", ...store }: DeliveryTestEmailProps) {
  const messages = getEmailTranslations(locale).deliveryTest;
  return (
    <BaseLayout preview={messages.body} locale={locale} {...store}>
      <EmailHeading>{messages.title}</EmailHeading>
      <EmailText>{messages.body}</EmailText>
    </BaseLayout>
  );
}
