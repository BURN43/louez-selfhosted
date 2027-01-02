import type { InvoiceBuyerSnapshot, InvoiceSellerSnapshot } from "@louez/types";

import type { DepositStatement } from "@/lib/invoicing/deposit-statement";
import t from "@/messages/invoices/de.json";

import { fill, formatDate, formatMoney, GermanLetter, styles, Text, View } from "./german-letter";

const methodName = (method: string) =>
  t.methods[method as keyof typeof t.methods] ?? t.methods.other;

/**
 * What became of the deposit: received, kept and why, given back. No invoice: it has no number of
 * the invoice series and states no VAT. Rendered from the payments each time it is asked for.
 */
export const GermanDepositStatementDocument = ({
  statement,
  seller,
  buyer,
  reservationNumber,
  currency,
  today,
  logoUrl,
  primaryColor,
}: {
  statement: DepositStatement;
  seller: InvoiceSellerSnapshot;
  buyer: InvoiceBuyerSnapshot;
  reservationNumber: string;
  currency: string;
  today: string;
  logoUrl: string | null;
  primaryColor?: string;
}) => {
  const rows = [
    ...statement.received.map((entry) => ({
      date: entry.date,
      text: t.deposit.received,
      detail: methodName(entry.method),
      cents: entry.cents,
    })),
    ...statement.kept.map((entry) => ({
      date: entry.date,
      text: t.deposit.kept,
      detail: [
        entry.reason ?? t.deposit.keptUnstated,
        entry.invoiceNumber ? fill(t.deposit.seeInvoice, { number: entry.invoiceNumber }) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      cents: -entry.cents,
    })),
    ...statement.returned.map((entry) => ({
      date: entry.date,
      text: t.deposit.returned,
      detail: methodName(entry.method),
      cents: -entry.cents,
    })),
  ];
  const isSettled = statement.openCents === 0;

  return (
    <GermanLetter
      seller={seller}
      buyer={buyer}
      logoUrl={logoUrl}
      accent={primaryColor}
      title={t.deposit.title}
      documentTitle={`${t.deposit.title} ${reservationNumber}`}
      intro={t.deposit.intro}
      facts={[
        { label: t.german.reservation, value: reservationNumber },
        { label: t.german.issueDate, value: formatDate(today) },
      ]}
    >
      <View
        style={[styles.tableHead, primaryColor ? { borderBottomColor: primaryColor } : {}]}
        fixed
      >
        <Text style={styles.date}>{t.german.issueDate}</Text>
        <Text style={styles.description}>{t.deposit.entry}</Text>
        <Text style={styles.money}>{t.deposit.amount}</Text>
      </View>
      {rows.map((row, index) => (
        <View key={index} style={styles.line} wrap={false}>
          <Text style={[styles.date, styles.muted]}>{formatDate(row.date)}</Text>
          <View style={styles.description}>
            <Text style={styles.bold}>{row.text}</Text>
            <Text style={styles.muted}>{row.detail}</Text>
          </View>
          <Text style={styles.money}>{formatMoney(row.cents / 100, currency)}</Text>
        </View>
      ))}
      <View style={styles.totals} wrap={false}>
        <View style={[styles.total, primaryColor ? { borderTopColor: primaryColor } : {}]}>
          <Text style={styles.totalLabel}>{t.deposit.open}</Text>
          <Text style={styles.totalValue}>{formatMoney(statement.openCents / 100, currency)}</Text>
        </View>
      </View>
      <View style={styles.notes} wrap={false}>
        {isSettled ? <Text>{t.deposit.settled}</Text> : null}
        <Text>{t.deposit.noInvoice}</Text>
      </View>
    </GermanLetter>
  );
};
