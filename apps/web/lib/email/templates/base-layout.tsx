import { Fragment } from "react";

import {
  Body,
  Container,
  Head,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { EMAIL_FONTS, type EmailDesign } from "@louez/types";

import { isBillingEnabled } from "@/lib/billing/mode";
import { getEmailTranslations, type EmailLocale } from "../i18n";
import { logoStyle } from "./components/store-logo";
import { DEFAULT_PRIMARY_COLOR, shell } from "./components/theme";

interface BaseLayoutProps {
  preview: string;
  storeName: string;
  logoUrl?: string | null;
  primaryColor?: string;
  storeEmail?: string | null;
  storePhone?: string | null;
  storeAddress?: string | null;
  /** The look the store chose for its e-mails: its typeface and its own footer lines. */
  design?: EmailDesign | null;
  /** The message places the logo itself. */
  logoInBody?: boolean;
  locale?: EmailLocale;
  children: React.ReactNode;
}

/**
 * The shared shell of every store-branded email, laid out like the
 * storefront's pages: the store logo (or its name as a wordmark) on the left
 * over a narrow white column, the message, and, under a hairline, the store's
 * name, address and contact plus the Louez mention, as the Louez emails end.
 * The store's primary color is reserved for the CTA, so the shell stays
 * neutral whatever the palette.
 */
export function BaseLayout({
  preview,
  storeName,
  logoUrl,
  primaryColor: _primaryColor = DEFAULT_PRIMARY_COLOR,
  storeEmail,
  storePhone,
  storeAddress,
  design,
  logoInBody = false,
  locale = "fr",
  children,
}: BaseLayoutProps) {
  const font = EMAIL_FONTS[design?.font ?? "system"];

  return (
    <Html lang={locale}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <Preview>{preview}</Preview>
      <Body style={font ? { ...shell.body, fontFamily: font } : shell.body}>
        <Section style={shell.page}>
          <Container style={shell.container}>
            {!logoInBody && (
              <Section style={shell.header}>
                {logoUrl ? (
                  <Img src={logoUrl} alt={storeName} height={32} style={logoStyle} />
                ) : (
                  <Text style={shell.wordmark}>{storeName}</Text>
                )}
              </Section>
            )}
            <Section style={shell.content}>{children}</Section>

            <EmailFooter
              storeName={storeName}
              storeEmail={storeEmail}
              storePhone={storePhone}
              storeAddress={storeAddress}
              lines={design?.footer}
              locale={locale}
            />
          </Container>
        </Section>
      </Body>
    </Html>
  );
}

interface EmailFooterProps extends Pick<
  BaseLayoutProps,
  "storeName" | "storeEmail" | "storePhone" | "storeAddress"
> {
  /** What the store adds: register number, tax number, opening hours. */
  lines?: string | null;
  locale: EmailLocale;
}

/** Who sent the e-mail: every one ends with it, whatever the store changes above. */
export const EmailFooter = ({
  storeName,
  storeEmail,
  storePhone,
  storeAddress,
  lines,
  locale,
}: EmailFooterProps) => {
  const { baseLayout } = getEmailTranslations(locale);
  const contactParts = [
    storeEmail && (
      <Link key="email" href={`mailto:${storeEmail}`} style={contactLink}>
        {storeEmail}
      </Link>
    ),
    storePhone && (
      <Link key="phone" href={`tel:${storePhone}`} style={contactLink}>
        {storePhone}
      </Link>
    ),
  ].filter(Boolean);

  return (
    <Section style={shell.footer}>
      <Text style={shell.footerName}>{storeName}</Text>
      {storeAddress && <Text style={shell.footerContact}>{storeAddress}</Text>}
      {contactParts.length > 0 && (
        <Text style={shell.footerContact}>
          {contactParts.map((part, index) => (
            <span key={index}>
              {index > 0 && " · "}
              {part}
            </span>
          ))}
        </Text>
      )}
      {lines && (
        <Text style={shell.footerContact}>
          {lines.split("\n").map((line, index) => (
            <Fragment key={index}>
              {index > 0 && <br />}
              {line}
            </Fragment>
          ))}
        </Text>
      )}
      <Text style={shell.footerText}>
        {baseLayout.sentBy.replace("{storeName}", storeName)}. {baseLayout.ignoreIfNotYou}
      </Text>
      {isBillingEnabled() && (
        <Text style={shell.footerLegal}>
          {baseLayout.poweredBy}{" "}
          <Link href="https://louez.io" style={shell.footerLink}>
            Louez.io
          </Link>
        </Text>
      )}
    </Section>
  );
};

/** The store's own contacts read as text, in the line's grey. */
const contactLink = { color: shell.footerContact.color, textDecoration: "none" };
