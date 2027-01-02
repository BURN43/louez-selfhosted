import { Section } from "@react-email/components";

import type { UnitCheckKind, UnitCheckStage } from "@louez/utils";

import { BaseLayoutSimple } from "./base-layout-simple";
import { LOUEZ_BRAND_COLOR } from "./components/theme";
import { CtaButton, DetailRow, EmailHeading, EmailText, FooterNote, styles } from "./components";
import { getEmailTranslations, type EmailLocale } from "../i18n";

export interface UnitCheckReminderLine {
  /** The unit's asset number and its product. */
  label: string;
  kind: UnitCheckKind;
  stage: UnitCheckStage;
  /** The last valid day, written in the store's language. */
  until: string;
}

interface UnitCheckReminderEmailProps {
  storeName: string;
  checks: UnitCheckReminderLine[];
  dashboardUrl: string;
  locale?: EmailLocale;
}

/** To the store: the tests and inspections of its units that run out soon, or have. */
export function UnitCheckReminderEmail({
  storeName,
  checks,
  dashboardUrl,
  locale = "fr",
}: UnitCheckReminderEmailProps) {
  const messages = getEmailTranslations(locale).unitCheckReminder;

  return (
    <BaseLayoutSimple preview={messages.subject} locale={locale}>
      <EmailHeading>{messages.title}</EmailHeading>
      <EmailText>{messages.body.replace("{storeName}", storeName)}</EmailText>
      <Section style={styles.card}>
        {checks.map((check) => (
          <DetailRow
            key={`${check.label}:${check.kind}`}
            label={`${check.label} · ${messages[check.kind]}`}
            value={(check.stage === "expired" ? messages.expired : messages.validUntil).replace(
              "{date}",
              check.until,
            )}
          />
        ))}
      </Section>
      <CtaButton href={dashboardUrl} label={messages.cta} primaryColor={LOUEZ_BRAND_COLOR} />
      <FooterNote>{messages.footer}</FooterNote>
    </BaseLayoutSimple>
  );
}

export default UnitCheckReminderEmail;
