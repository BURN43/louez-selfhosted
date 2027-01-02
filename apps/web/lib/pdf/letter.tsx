import type { ComponentType, PropsWithChildren, ReactNode } from "react";
import {
  Document as BaseDocument,
  Image as BaseImage,
  Page as BasePage,
  StyleSheet,
  Text as BaseText,
  View as BaseView,
} from "@react-pdf/renderer";

import type { Locale } from "@/i18n/config";

import { getPdfFonts, PDF_BRAND_FONT_FAMILY } from "./fonts";
import { PageNumber } from "./page-number";

// Cast react-pdf components to React types for TS/React 19 compatibility.
type PdfComponent = ComponentType<PropsWithChildren<Record<string, unknown>>>;
const Document = BaseDocument as unknown as PdfComponent;
const Image = BaseImage as unknown as PdfComponent;
const Page = BasePage as unknown as PdfComponent;
export const Text = BaseText as unknown as PdfComponent;
export const View = BaseView as unknown as PdfComponent;

export const MM = 72 / 25.4;
const LEFT = 25 * MM;
const RIGHT = 20 * MM;
const INK = "#111111";
const MUTED = "#6b6b6b";
const HAIRLINE = "#dcdcdc";

// The look of the German invoice: a letter with open tables, the store's colour only ever a line.
export const letterStyles = StyleSheet.create({
  page: {
    paddingTop: 20 * MM,
    paddingBottom: 38 * MM,
    paddingLeft: LEFT,
    paddingRight: RIGHT,
    fontSize: 9.5,
    lineHeight: 1.4,
    color: INK,
  },
  bold: { fontWeight: 700 },
  muted: { color: MUTED },
  letterhead: { height: 62 * MM },
  mailedLetterhead: { height: 78 * MM },
  foldMark: {
    position: "absolute",
    left: 5 * MM,
    width: 4 * MM,
    height: 0.5,
    backgroundColor: MUTED,
  },
  logo: {
    position: "absolute",
    top: -8 * MM,
    right: 0,
    width: 75 * MM,
    height: 26 * MM,
    objectFit: "contain",
    objectPosition: "right top",
  },
  companyName: {
    position: "absolute",
    top: -4 * MM,
    right: 0,
    fontSize: 18,
    lineHeight: 1.2,
    fontWeight: 700,
  },
  window: { position: "absolute", top: 29 * MM, left: 0, width: 82 * MM },
  senderLine: { fontSize: 6.5, color: MUTED, marginBottom: 2.5 * MM },
  recipient: { fontSize: 10.5 },
  facts: {
    position: "absolute",
    top: 29 * MM,
    right: 0,
    width: 75 * MM,
    paddingLeft: 4 * MM,
    borderLeftWidth: 2.5,
    gap: 1.4 * MM,
  },
  factValue: { flex: 1, textAlign: "right", fontWeight: 700 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  title: { fontSize: 24, fontWeight: 700, lineHeight: 1.1, marginBottom: 2 * MM },
  section: { marginTop: 6 * MM },
  sectionTitle: { fontSize: 12, fontWeight: 700, lineHeight: 1.2, marginBottom: 2 * MM },
  columns: { flexDirection: "row", gap: 10 * MM },
  column: { flex: 1 },
  tableHead: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 2 * MM,
    borderBottomWidth: 1.5,
    fontSize: 8.5,
    fontWeight: 700,
  },
  line: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2 * MM,
    borderBottomWidth: 0.5,
    borderBottomColor: HAIRLINE,
  },
  small: { fontSize: 8.5, color: MUTED },
  totals: { width: 82 * MM, marginLeft: "auto", marginTop: 5 * MM, gap: 1.6 * MM },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 1.5 * MM,
    paddingTop: 3 * MM,
    marginBottom: 1.5 * MM,
    borderTopWidth: 1.5,
    fontWeight: 700,
  },
  totalLabel: { fontSize: 11, flex: 1 },
  totalValue: { fontSize: 20, lineHeight: 1 },
  signatureSpace: {
    height: 16 * MM,
    justifyContent: "flex-end",
    borderBottomWidth: 0.75,
    borderBottomColor: INK,
    marginBottom: 1.5 * MM,
  },
  signatureImage: { height: 15 * MM, objectFit: "contain", objectPosition: "left bottom" },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 3 * MM, marginTop: 3 * MM },
  watermark: {
    position: "absolute",
    top: 360,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 54,
    lineHeight: 1,
    color: "#d64545",
    opacity: 0.18,
    transform: "rotate(-30deg)",
  },
  footer: {
    position: "absolute",
    bottom: 10 * MM,
    left: LEFT,
    right: RIGHT,
    paddingTop: 3 * MM,
    borderTopWidth: 0.5,
    borderTopColor: HAIRLINE,
    flexDirection: "row",
    gap: 6 * MM,
    fontSize: 7.5,
    color: MUTED,
  },
  pageNumber: { position: "absolute", bottom: 32 * MM, right: RIGHT },
  pageNumberText: { fontSize: 7.5, color: MUTED },
});
const styles = letterStyles;

export interface Letterhead {
  logoUrl: string | null;
  /** The store's colour. */
  accent?: string;
  company: {
    name: string;
    /** Its owner, or who stands for it. */
    person: string | null;
    address: string[];
    contact: string[];
    tax: string[];
  };
}

interface LetterProps {
  letterhead: Letterhead;
  locale: Locale;
  title: string;
  /** The document's name in the file's own metadata, when it says more than the title. */
  documentTitle?: string;
  /** After DIN 5008, form B: the address shows in the window of an envelope, with fold marks. */
  isMailed?: boolean;
  /** The customer, a line each, the name first. */
  recipient: string[];
  facts: Array<{ label: string; value: string }>;
  pageLabel: (page: number, total: number) => string;
  /** Printed across every page. */
  watermark?: string | null;
  children: ReactNode;
}

const renderLines = (lines: string[], style?: unknown) =>
  lines.map((line, index) => (
    <Text key={index} style={style}>
      {line}
    </Text>
  ));

/** Keeps words whole: the renderer breaks them by the rules of English. */
export const wholeWords = (word: string) => [word];

/** A document on the company's letter paper: who it is from, for and about, then its body. */
export const Letter = ({
  letterhead: { logoUrl, accent = INK, company },
  locale,
  title,
  documentTitle = title,
  isMailed = false,
  recipient,
  facts,
  pageLabel,
  watermark,
  children,
}: LetterProps) => {
  const { regular } = getPdfFonts(locale);
  const fontFamily = regular.startsWith("LouezCJK") ? regular : PDF_BRAND_FONT_FAMILY;
  return (
    <Document title={documentTitle} author={company.name} language={locale}>
      <Page size="A4" style={[styles.page, { fontFamily }]} wrap>
        {watermark ? (
          <Text style={styles.watermark} fixed>
            {watermark}
          </Text>
        ) : null}
        {isMailed
          ? [105, 210].map((top) => <View key={top} style={[styles.foldMark, { top: top * MM }]} />)
          : null}
        <View style={isMailed ? styles.mailedLetterhead : styles.letterhead}>
          {logoUrl ? (
            <Image src={logoUrl} style={styles.logo} />
          ) : (
            <Text style={styles.companyName} hyphenationCallback={wholeWords}>
              {company.name}
            </Text>
          )}
          <View style={styles.window}>
            <Text style={styles.senderLine}>
              {[company.name, ...company.address].filter(Boolean).join(" · ")}
            </Text>
            <View style={styles.recipient}>{renderLines(recipient)}</View>
          </View>
          <View style={[styles.facts, { borderLeftColor: accent }]}>
            {facts.map((fact) => (
              <View key={fact.label} style={styles.row}>
                <Text style={styles.muted}>{fact.label}</Text>
                <Text style={styles.factValue} hyphenationCallback={wholeWords}>
                  {fact.value}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.title}>{title}</Text>
        {children}

        <PageNumber
          style={styles.pageNumber}
          textStyle={styles.pageNumberText}
          fixed
          format={({ pageNumber, totalPages }) =>
            totalPages > 1 ? pageLabel(pageNumber, totalPages) : null
          }
        />
        <View style={styles.footer} fixed>
          <View style={styles.column}>
            <Text style={styles.bold}>{company.name}</Text>
            {renderLines([company.person ?? "", ...company.address].filter(Boolean))}
          </View>
          <View style={styles.column}>{renderLines(company.contact)}</View>
          <View style={styles.column}>{renderLines(company.tax)}</View>
        </View>
      </Page>
    </Document>
  );
};

/** A part of the document under its heading, which never ends a page alone. */
export const LetterSection = ({
  title,
  wrap = true,
  children,
}: {
  title: string;
  wrap?: boolean;
  children: ReactNode;
}) => (
  <View style={styles.section} wrap={wrap}>
    <Text style={styles.sectionTitle} minPresenceAhead={60}>
      {title}
    </Text>
    {children}
  </View>
);

/** An open table: its head over a line in the store's colour, then a hairline a row. */
export const LetterTable = ({
  accent = INK,
  head,
  rows,
}: {
  accent?: string;
  head?: string[];
  rows: Array<{ cells: string[]; isChanged?: boolean }>;
}) => (
  <>
    {head ? (
      <View style={[styles.tableHead, { borderBottomColor: accent }]}>
        {head.map((cell, index) => (
          <Text key={index} style={styles.column}>
            {cell}
          </Text>
        ))}
      </View>
    ) : null}
    {rows.map(({ cells, isChanged }, index) => (
      <View key={index} style={[styles.line, { paddingVertical: 1 * MM }]} wrap={false}>
        {cells.map((cell, column) => (
          <Text
            key={column}
            style={[
              { flex: cells.length === 2 && column === 1 ? 2 : 1 },
              column === 0 ? styles.muted : {},
              isChanged && column === cells.length - 1 ? styles.bold : {},
            ]}
          >
            {cell}
          </Text>
        ))}
      </View>
    ))}
  </>
);

/** Room to sign, or the signature, over its line; under it, who and when. */
export const LetterSignature = ({
  label,
  image,
  lines,
}: {
  label: string;
  image?: string | null;
  lines: string[];
}) => (
  <View style={styles.column}>
    <Text style={styles.bold}>{label}</Text>
    <View style={styles.signatureSpace}>
      {image ? <Image src={image} style={styles.signatureImage} /> : null}
    </View>
    {renderLines(lines, styles.small)}
  </View>
);

/** Photos side by side, each with its caption. */
export const LetterPhotos = ({
  photos,
  width,
  height,
}: {
  photos: Array<{ src: string | null; caption?: string | null }>;
  width: number;
  height: number;
}) => (
  <View style={styles.photos}>
    {photos.map((photo, index) => (
      <View key={index} style={{ width }} wrap={false}>
        {photo.src ? <Image src={photo.src} style={{ width, height, objectFit: "cover" }} /> : null}
        {photo.caption ? <Text style={styles.small}>{photo.caption}</Text> : null}
      </View>
    ))}
  </View>
);

/** "Booking no. {number}" as the label of a fact. */
export const factLabel = (text: string) => text.replace(/[:：]?\s*\{\w+\}.*$/, "").trim();
