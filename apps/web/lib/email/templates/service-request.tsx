import { BaseLayoutSimple } from "./base-layout-simple";
import { LOUEZ_BRAND_COLOR } from "./components/theme";
import { CtaButton, EmailHeading, EmailText } from "./components";
import { getEmailTranslations, type EmailLocale } from "../i18n";

interface ServiceRequestEmailProps {
  text: string;
  dashboardUrl: string;
  locale?: EmailLocale;
}

/** To the store: a customer asks for an offer. */
export function ServiceRequestEmail({
  text,
  dashboardUrl,
  locale = "fr",
}: ServiceRequestEmailProps) {
  const messages = getEmailTranslations(locale).serviceRequest;

  return (
    <BaseLayoutSimple preview={text} locale={locale}>
      <EmailHeading>{messages.subject}</EmailHeading>
      <EmailText>{text}</EmailText>
      <CtaButton href={dashboardUrl} label={messages.cta} primaryColor={LOUEZ_BRAND_COLOR} />
    </BaseLayoutSimple>
  );
}

export default ServiceRequestEmail;
