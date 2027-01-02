import type { ComponentType, PropsWithChildren } from "react";
import { Text as BaseText, View as BaseView } from "@react-pdf/renderer";

import type { Locale } from "@/i18n/config";

import {
  Letter,
  LetterPhotos,
  LetterSection,
  LetterSignature,
  letterStyles as styles,
  LetterTable,
  MM,
  type Letterhead,
} from "./letter";

// Cast react-pdf components to React types for TS/React 19 compatibility.
type PdfComponent = ComponentType<PropsWithChildren<Record<string, unknown>>>;
const Text = BaseText as unknown as PdfComponent;
const View = BaseView as unknown as PdfComponent;

export interface IncidentReportRow {
  label: string;
  /** Null where there is still something to add. */
  value: string | null;
}

interface IncidentReportProps {
  locale: Locale;
  letterhead: Letterhead;
  title: string;
  recipient: string[];
  facts: Array<{ label: string; value: string }>;
  sections: Array<{ title: string; rows: IncidentReportRow[] }>;
  photos: Array<{ src: string; caption: string }>;
  pageLabel: (page: number, total: number) => string;
  texts: {
    empty: string;
    note: string;
    photos: string;
    landlord: string;
    customer: string;
    signHere: string;
  };
}

/** A problem with a rented item on paper, every text already in its language. */
export const IncidentReportDocument = ({
  locale,
  letterhead,
  title,
  recipient,
  facts,
  sections,
  photos,
  pageLabel,
  texts,
}: IncidentReportProps) => (
  <Letter
    letterhead={letterhead}
    locale={locale}
    title={title}
    recipient={recipient}
    facts={facts}
    pageLabel={pageLabel}
  >
    {sections.map((section) => (
      <LetterSection key={section.title} title={section.title}>
        <LetterTable
          rows={section.rows.map(({ label, value }) => ({ cells: [label, value || texts.empty] }))}
        />
      </LetterSection>
    ))}
    {photos.length > 0 ? (
      <LetterSection title={texts.photos}>
        <LetterPhotos photos={photos} width={80 * MM} height={60 * MM} />
      </LetterSection>
    ) : null}
    <View style={styles.section} wrap={false}>
      <Text>{texts.note}</Text>
      <View style={[styles.columns, styles.section]}>
        {[texts.landlord, texts.customer].map((signer) => (
          <LetterSignature key={signer} label={signer} lines={[texts.signHere]} />
        ))}
      </View>
    </View>
  </Letter>
);
