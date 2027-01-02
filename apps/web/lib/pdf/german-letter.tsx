import type { ComponentType, PropsWithChildren } from "react";
import {
  Document as BaseDocument,
  Image as BaseImage,
  Page as BasePage,
  StyleSheet,
  Text as BaseText,
  View as BaseView,
} from "@react-pdf/renderer";

import type {
  InvoiceAddressSnapshot,
  InvoiceBuyerSnapshot,
  InvoiceSellerSnapshot,
} from "@louez/types";

import t from "@/messages/invoices/de.json";

import { PDF_BRAND_FONT_FAMILY } from "./fonts";
import { PageNumber } from "./page-number";

type PdfComponent = ComponentType<PropsWithChildren<Record<string, unknown>>>;
const Document = BaseDocument as unknown as PdfComponent;
const Image = BaseImage as unknown as PdfComponent;
const Page = BasePage as unknown as PdfComponent;
export const Text = BaseText as unknown as PdfComponent;
export const View = BaseView as unknown as PdfComponent;

const MM = 72 / 25.4;
const LEFT = 25 * MM;
const RIGHT = 20 * MM;
const INK = "#111111";
const MUTED = "#6b6b6b";
const HAIRLINE = "#dcdcdc";
const DEFAULT_ACCENT = "#111111";

// A letter after DIN 5008, form B: the address shows in the window of a DIN long envelope, the
// fold marks are where the sheet is folded for it. The store's colour is only ever a line.
export const styles = StyleSheet.create({
  page: {
    paddingTop: 20 * MM,
    paddingBottom: 38 * MM,
    paddingLeft: LEFT,
    paddingRight: RIGHT,
    fontFamily: PDF_BRAND_FONT_FAMILY,
    fontSize: 9.5,
    lineHeight: 1.4,
    color: INK,
  },
  bold: { fontWeight: 700 },
  muted: { color: MUTED },
  foldMark: {
    position: "absolute",
    left: 5 * MM,
    width: 4 * MM,
    height: 0.5,
    backgroundColor: MUTED,
  },
  letterhead: { height: 78 * MM },
  logo: {
    position: "absolute",
    top: -8 * MM,
    right: 0,
    width: 75 * MM,
    height: 26 * MM,
    objectFit: "contain",
    objectPosition: "right top",
  },
  storeName: { position: "absolute", top: -4 * MM, right: 0, fontSize: 18, fontWeight: 700 },
  window: { position: "absolute", top: 29 * MM, left: 0, width: 82 * MM },
  senderLine: { fontSize: 6.5, color: MUTED, marginBottom: 2.5 * MM },
  addressLines: { fontSize: 10.5 },
  infoBlock: {
    position: "absolute",
    top: 29 * MM,
    right: 0,
    width: 75 * MM,
    paddingLeft: 4 * MM,
    borderLeftWidth: 2.5,
    gap: 1.4 * MM,
  },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  title: { fontSize: 24, fontWeight: 700, lineHeight: 1.1 },
  intro: { marginTop: 3 * MM, marginBottom: 6 * MM },
  tableHead: {
    flexDirection: "row",
    paddingBottom: 2 * MM,
    borderBottomWidth: 1.5,
    fontSize: 8.5,
    fontWeight: 700,
  },
  line: {
    flexDirection: "row",
    paddingVertical: 2.8 * MM,
    borderBottomWidth: 0.5,
    borderBottomColor: HAIRLINE,
  },
  position: { width: 10 * MM },
  description: { flex: 1, paddingRight: 8 },
  quantity: { width: 15 * MM, textAlign: "right" },
  rate: { width: 15 * MM, textAlign: "right" },
  money: { width: 26 * MM, textAlign: "right" },
  date: { width: 24 * MM },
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
  totalLabel: { fontSize: 11 },
  totalValue: { fontSize: 20, lineHeight: 1 },
  notes: { marginTop: 10 * MM, gap: 4 },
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
  footerColumn: { flex: 1 },
  pageNumber: { position: "absolute", bottom: 32 * MM, right: RIGHT },
  pageNumberText: { fontSize: 7.5, color: MUTED },
});

export const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

export const formatDate = (day: string) => day.split("-").reverse().join(".");

/** `12.01. – 14.01.2027`; the first year is named only where it is another one. */
export const formatPeriod = ({ start, end }: { start: string; end: string }) => {
  if (start === end) return formatDate(end);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${sameYear ? formatDate(start).slice(0, 6) : formatDate(start)} – ${formatDate(end)}`;
};

const renderAddress = (address: InvoiceAddressSnapshot) => (
  <>
    <Text>{address.address}</Text>
    {address.addressComplement ? <Text>{address.addressComplement}</Text> : null}
    <Text>
      {address.postalCode} {address.city}
    </Text>
    {address.country !== "DE" ? (
      <Text>
        {new Intl.DisplayNames(["de"], { type: "region" }).of(address.country) ?? address.country}
      </Text>
    ) : null}
  </>
);

/** An amount as a German letter writes it; the spaces are ones the PDF's font has. */
export const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency })
    .format(amount || 0)
    .replace(/\u00A0|\u202F/g, " ");

export interface GermanLetterProps {
  seller: InvoiceSellerSnapshot;
  buyer: InvoiceBuyerSnapshot;
  logoUrl: string | null;
  accent?: string;
  title: string;
  /** The document's name in the file's own metadata. */
  documentTitle: string;
  intro: string;
  facts: { label: string; value: string }[];
}

/** The sheet every German document is written on: letterhead, address window, facts and footer. */
export const GermanLetter = ({
  seller,
  buyer,
  logoUrl,
  accent = DEFAULT_ACCENT,
  title,
  documentTitle,
  intro,
  facts,
  children,
}: PropsWithChildren<GermanLetterProps>) => {
  const isCompany = buyer.customerType === "business" && Boolean(buyer.companyName);
  const personName = `${buyer.firstName} ${buyer.lastName}`.trim();
  return (
    <Document title={documentTitle} author={seller.legalName} language="de">
      <Page size="A4" style={styles.page} wrap>
        <View style={[styles.foldMark, { top: 105 * MM }]} />
        <View style={[styles.foldMark, { top: 210 * MM }]} />

        <View style={styles.letterhead}>
          {logoUrl ? (
            <Image src={logoUrl} style={styles.logo} />
          ) : (
            <Text style={styles.storeName}>{seller.legalName}</Text>
          )}
          <View style={styles.window}>
            <Text style={styles.senderLine}>
              {seller.legalName} · {seller.address.address} · {seller.address.postalCode}{" "}
              {seller.address.city}
            </Text>
            <View style={styles.addressLines}>
              <Text>{isCompany ? buyer.companyName : personName}</Text>
              {isCompany && personName ? <Text>{personName}</Text> : null}
              {buyer.address ? renderAddress(buyer.address) : null}
            </View>
          </View>
          <View style={[styles.infoBlock, { borderLeftColor: accent }]}>
            {facts.map((fact) => (
              <View key={fact.label} style={styles.row}>
                <Text style={styles.muted}>{fact.label}</Text>
                <Text style={styles.bold}>{fact.value}</Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.intro}>{intro}</Text>

        {children}

        <PageNumber
          style={styles.pageNumber}
          textStyle={styles.pageNumberText}
          fixed
          format={({ pageNumber, totalPages }) =>
            totalPages > 1
              ? fill(t.german.page, { page: String(pageNumber), total: String(totalPages) })
              : null
          }
        />
        <View style={styles.footer} fixed>
          <View style={styles.footerColumn}>
            <Text style={styles.bold}>{seller.legalName}</Text>
            {seller.ownerName ? (
              <Text>
                {t.german.owner}: {seller.ownerName}
              </Text>
            ) : null}
            {renderAddress(seller.address)}
          </View>
          <View style={styles.footerColumn}>
            {seller.phone ? <Text>{seller.phone}</Text> : null}
            {seller.email ? <Text>{seller.email}</Text> : null}
          </View>
          <View style={styles.footerColumn}>
            {seller.taxNumber ? (
              <Text>
                {t.german.taxNumber}: {seller.taxNumber}
              </Text>
            ) : null}
            {seller.vatNumber ? (
              <Text>
                {t.labels.vatNumber}: {seller.vatNumber}
              </Text>
            ) : null}
          </View>
        </View>
      </Page>
    </Document>
  );
};
