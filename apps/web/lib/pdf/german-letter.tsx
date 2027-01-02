import type { PropsWithChildren } from "react";
import { StyleSheet } from "@react-pdf/renderer";

import { isRunByOwner } from "@louez/api/contracts/company-fields";
import { companyNameLine } from "@louez/api/services/company-identity";
import type {
  InvoiceAddressSnapshot,
  InvoiceBuyerSnapshot,
  InvoiceSellerSnapshot,
} from "@louez/types";

import t from "@/messages/invoices/de.json";

import { getContractTranslations } from "./contract-i18n";
import { Letter, letterStyles, MM, Text, View } from "./letter";

export { Text, View };

export const styles = {
  ...letterStyles,
  ...StyleSheet.create({
    intro: { marginTop: 1 * MM, marginBottom: 6 * MM },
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
      borderBottomColor: "#dcdcdc",
    },
    position: { width: 10 * MM },
    description: { flex: 1, paddingRight: 8 },
    quantity: { width: 15 * MM, textAlign: "right" },
    rate: { width: 15 * MM, textAlign: "right" },
    money: { width: 26 * MM, textAlign: "right" },
    date: { width: 24 * MM },
    notes: { marginTop: 10 * MM, gap: 4 },
  }),
};

export const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

export const formatDate = (day: string) => day.split("-").reverse().join(".");

/** `12.01. – 14.01.2027`; the first year is named only where it is another one. */
export const formatPeriod = ({ start, end }: { start: string; end: string }) => {
  if (start === end) return formatDate(end);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${sameYear ? formatDate(start).slice(0, 6) : formatDate(start)} – ${formatDate(end)}`;
};

const addressLines = (address: InvoiceAddressSnapshot) =>
  [
    address.address,
    address.addressComplement,
    `${address.postalCode} ${address.city}`,
    address.country === "DE"
      ? null
      : (new Intl.DisplayNames(["de"], { type: "region" }).of(address.country) ?? address.country),
  ].flatMap((line) => line || []);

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

/** The company's letter paper for an invoice: who sells and who buys, as they were when issued. */
export const GermanLetter = ({
  seller,
  buyer,
  logoUrl,
  accent,
  intro,
  children,
  ...letter
}: PropsWithChildren<GermanLetterProps>) => {
  const { parties } = getContractTranslations("de");
  const personName = `${buyer.firstName} ${buyer.lastName}`.trim();
  return (
    <Letter
      {...letter}
      isMailed
      locale="de"
      letterhead={{
        logoUrl,
        accent,
        company: {
          name: companyNameLine({ name: seller.legalName, legalForm: seller.legalForm }),
          person: seller.ownerName
            ? (isRunByOwner(seller.legalForm) ? parties.owner : parties.representedBy).replace(
                "{name}",
                seller.ownerName,
              )
            : null,
          address: addressLines(seller.address),
          contact: [seller.phone, seller.email].flatMap((line) => line || []),
          tax: [
            seller.taxNumber && `${t.german.taxNumber}: ${seller.taxNumber}`,
            seller.vatNumber && `${t.labels.vatNumber}: ${seller.vatNumber}`,
          ].flatMap((line) => line || []),
        },
      }}
      recipient={[
        buyer.customerType === "business" ? buyer.companyName : null,
        personName,
        ...(buyer.address ? addressLines(buyer.address) : []),
      ].flatMap((line) => line || [])}
      pageLabel={(page, total) => fill(t.german.page, { page: String(page), total: String(total) })}
    >
      <Text style={styles.intro}>{intro}</Text>
      {children}
    </Letter>
  );
};
