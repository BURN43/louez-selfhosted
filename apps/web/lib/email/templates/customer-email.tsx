import { Heading, Img, Link, Section, Text } from "@react-email/components";
import { createElement, Fragment, type ReactElement, type ReactNode } from "react";

import type {
  EmailBlockId,
  EmailCustomContent,
  EmailDesign,
  EmailDocument,
  EmailInline,
  EmailMark,
  EmailValues,
} from "@louez/types";

import {
  standardEmailDocument,
  standardEmailSubject,
  type StandardEmailKey,
} from "../editor/standard-emails";
import { fillEmailText } from "../editor/text";
import { getEmailTranslations, type EmailLocale } from "../i18n";
import { BaseLayout } from "./base-layout";
import { EmailText, InfoCard, StoreNote, emailTheme, styles } from "./components";
import { StatusBadge, type EmailStatus } from "./components/status-badge";
import { logoStyle } from "./components/store-logo";
import { shell } from "./components/theme";

/** The store, as every customer e-mail takes it. */
export interface EmailStoreProps {
  storeName: string;
  logoUrl?: string | null;
  primaryColor?: string;
  storeAddress?: string | null;
  storeEmail?: string | null;
  storePhone?: string | null;
  /** The look the store chose for its e-mails. */
  design?: EmailDesign | null;
  locale?: EmailLocale;
}

export interface CustomerEmailProps extends EmailStoreProps {
  template: StandardEmailKey;
  locale: EmailLocale;
  /** The store's own version, or what its older settings replace of the standard one. */
  customContent?: EmailCustomContent;
  /** What the placeholders read; `name`, `number` and `storeName` always. */
  values: EmailValues;
  /** Shorter readings for the subject line. */
  subjectValues?: EmailValues;
  /** Where the reservation stands, over the title. */
  status?: EmailStatus;
  /** The e-mail's own blocks; one absent has nothing to say this time. */
  blocks: Partial<Record<EmailBlockId, ReactNode>>;
  /** What the store typed for this one send. */
  note?: string | null;
}

/** An e-mail whose text the store edits, and whose blocks Louez draws. */
export const customerEmail = (props: CustomerEmailProps): ReactElement<CustomerEmailProps> =>
  createElement(CustomerEmail, props);

/** The subject line of a {@link customerEmail}: the store's own, else the standard one. */
export const customerEmailSubject = ({
  props: { template, locale, customContent, values, subjectValues },
}: ReactElement<CustomerEmailProps>): string =>
  fillEmailText(customContent?.subject || standardEmailSubject(template, locale), {
    ...values,
    ...subjectValues,
  }).replace(/\s+/g, " ");

/** Every block of the e-mail, with those all e-mails share. */
export const customerEmailBlocks = ({
  locale,
  status,
  blocks,
  values,
  storeName,
  logoUrl,
  storeAddress,
  storeEmail,
  storePhone,
}: CustomerEmailProps): CustomerEmailProps["blocks"] => {
  const tc = getEmailTranslations(locale).common;
  const contact = [storeAddress, storeEmail, storePhone].filter(Boolean);
  return {
    logo: (
      <Section style={{ padding: "0 0 22px" }}>
        {logoUrl ? (
          <Img src={logoUrl} alt={storeName} height={32} style={logoStyle} />
        ) : (
          <Text style={shell.wordmark}>{storeName}</Text>
        )}
      </Section>
    ),
    status: (
      <Section style={{ margin: "0 0 12px 0" }}>
        {status && <StatusBadge status={status} locale={locale} />}
        <Text style={{ ...styles.subtitle, margin: "0" }}>
          {tc.reservationNumber.replace("{number}", values.number ?? "")}
        </Text>
      </Section>
    ),
    contact: contact.length > 0 && (
      <InfoCard
        label={tc.contactUs}
        value={contact.map((line, index) => (
          <Fragment key={index}>
            {index > 0 && <br />}
            {line}
          </Fragment>
        ))}
      />
    ),
    ...blocks,
  };
};

const marked = (text: string, marks: EmailMark[]): ReactNode =>
  marks.reduce<ReactNode>((inner, mark) => {
    if (mark.type === "bold") return <strong>{inner}</strong>;
    if (mark.type === "italic") return <em>{inner}</em>;
    return (
      <Link href={mark.attrs.href} style={link}>
        {inner}
      </Link>
    );
  }, text);

const inline = (content: EmailInline[] | undefined, values: EmailValues): ReactNode => {
  if (!content?.length) return "\u00a0";
  // Plain words and placeholders join into one text: React would part them with comments.
  const parts: ReactNode[] = [];
  const write = (text: string) => {
    const last = parts.at(-1);
    if (typeof last === "string") parts[parts.length - 1] = last + text;
    else parts.push(text);
  };
  content.forEach((part, index) => {
    if (part.type === "hardBreak") parts.push(<br key={index} />);
    else if (part.type === "placeholder") write(values[part.attrs.id] ?? "");
    else if (!part.marks?.length) write(part.text);
    else parts.push(<Fragment key={index}>{marked(part.text, part.marks)}</Fragment>);
  });
  return parts;
};

interface EmailBodyProps {
  document: EmailDocument;
  values: EmailValues;
  blocks: CustomerEmailProps["blocks"];
  note?: ReactNode;
}

/** The document as the customer reads it. */
const EmailBody = ({ document, values, blocks, note }: EmailBodyProps) => {
  // What was typed for this send comes after the opening words, before the facts.
  const noteAt = document.content.findIndex(
    (node) => node.type === "block" && node.attrs.id !== "logo" && node.attrs.id !== "status",
  );
  return (
    <>
      {document.content.map((node, index) => (
        <Fragment key={index}>
          {index === noteAt && note}
          {node.type === "block" ? (
            !node.attrs.hidden && blocks[node.attrs.id]
          ) : node.type === "heading" ? (
            <Heading style={styles.title}>{inline(node.content, values)}</Heading>
          ) : (
            <EmailText>{inline(node.content, values)}</EmailText>
          )}
        </Fragment>
      ))}
      {noteAt === -1 && note}
    </>
  );
};

const CustomerEmail = (props: CustomerEmailProps) => {
  const { template, locale, customContent, values, note, ...store } = props;
  const document =
    customContent?.document ?? standardEmailDocument(template, locale, customContent);

  return (
    <BaseLayout
      preview={customerEmailSubject(customerEmail(props))}
      logoInBody
      locale={locale}
      storeName={store.storeName}
      storeEmail={store.storeEmail}
      storePhone={store.storePhone}
      storeAddress={store.storeAddress}
      design={store.design}
    >
      <EmailBody
        document={document}
        values={values}
        blocks={customerEmailBlocks(props)}
        note={<StoreNote message={note} primaryColor={store.primaryColor} />}
      />
    </BaseLayout>
  );
};

const link = { color: emailTheme.colors.ink, textDecoration: "underline" };
