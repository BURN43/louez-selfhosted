import { germanInvoiceTitle, type NumberedGermanInvoice } from "@/lib/invoicing/german-e-invoice";
import t from "@/messages/invoices/de.json";

import {
  fill,
  formatDate,
  formatMoney,
  formatPeriod,
  GermanLetter,
  styles,
  Text,
  View,
} from "./german-letter";

const formatRate = (rate: string) => Number(rate).toLocaleString("de-DE");

const introOf = ({
  cancels,
  corrects,
  supplements,
  reservationNumber,
}: NumberedGermanInvoice["details"]) => {
  const named = (document: { number: string; issueDate: string }) => ({
    number: document.number,
    date: formatDate(document.issueDate),
  });
  if (cancels?.corrections) {
    return fill(t.german.cancelledWithCorrections, {
      ...named(cancels),
      corrections: cancels.corrections.join(", "),
    });
  }
  if (cancels) return fill(t.german.cancelled, named(cancels));
  if (corrects) {
    return fill(t.german.corrected, { ...named(corrects), reason: corrects.reason });
  }
  if (supplements) {
    return fill(t.german.supplementIntro, {
      ...named(supplements),
      reservation: reservationNumber,
    });
  }
  return t.german.intro;
};

/**
 * The German invoice, a later charge, its correction and its cancellation, with every statement of
 * § 14 Abs. 4 UStG. Rendered once, when it is issued; the copy stored is the one everybody
 * downloads.
 */
export const GermanInvoiceDocument = ({
  invoice,
  logoUrl,
  primaryColor,
}: {
  invoice: NumberedGermanInvoice;
  logoUrl: string | null;
  primaryColor?: string;
}) => {
  const { seller, buyer, details, totals } = invoice;
  const { cancels, corrects, compensation } = details;
  const lowers = Boolean(cancels ?? corrects);
  const accentLine = (side: "borderBottomColor" | "borderTopColor") =>
    primaryColor ? { [side]: primaryColor } : {};
  const money = (amount: string) =>
    formatMoney(Number(amount) * (lowers ? -1 : 1), invoice.currency);
  const exemptions = invoice.vatBreakdown.flatMap((entry) => entry.exemptionReason ?? []);
  const isPaid = Number(details.amountDue) === 0;
  const title = germanInvoiceTitle(details);

  return (
    <GermanLetter
      seller={seller}
      buyer={buyer}
      logoUrl={logoUrl}
      accent={primaryColor}
      title={title}
      documentTitle={`${title} ${invoice.number}`}
      intro={introOf(details)}
      facts={[
        {
          label: cancels
            ? t.german.cancellationNumber
            : corrects
              ? t.german.correctionNumber
              : t.german.number,
          value: invoice.number,
        },
        { label: t.german.issueDate, value: formatDate(invoice.issueDate) },
        {
          label: compensation ? t.german.rentalPeriod : t.german.servicePeriod,
          value: formatPeriod(details.servicePeriod),
        },
        { label: t.german.reservation, value: details.reservationNumber },
        ...(buyer.vatNumber ? [{ label: t.german.buyerVatNumber, value: buyer.vatNumber }] : []),
      ]}
    >
      <View style={[styles.tableHead, accentLine("borderBottomColor")]} fixed>
        <Text style={styles.position}>{t.german.position}</Text>
        <Text style={styles.description}>{t.table.description}</Text>
        <Text style={styles.quantity}>{t.table.quantity}</Text>
        <Text style={styles.rate}>{t.table.vatRate}</Text>
        <Text style={styles.money}>{t.table.totalExclTax}</Text>
        <Text style={styles.money}>{t.german.gross}</Text>
      </View>
      {invoice.lines.map((line, index) => (
        <View key={line.id} style={styles.line} wrap={false}>
          <Text style={[styles.position, styles.muted]}>{index + 1}</Text>
          <Text style={[styles.description, styles.bold]}>{line.description}</Text>
          <Text style={styles.quantity}>{line.quantity}</Text>
          <Text style={styles.rate}>{compensation ? "–" : `${formatRate(line.taxRate)} %`}</Text>
          <Text style={styles.money}>{money(line.totalExclTax)}</Text>
          <Text style={styles.money}>{money(line.totalInclTax)}</Text>
        </View>
      ))}

      <View style={styles.totals} wrap={false}>
        {compensation ? null : (
          <>
            <View style={styles.row}>
              <Text style={styles.muted}>{t.totals.exclTax}</Text>
              <Text>{money(totals.totalExclTax)}</Text>
            </View>
            {invoice.vatBreakdown.map((entry) => (
              <View key={entry.taxRate} style={styles.row}>
                <Text style={styles.muted}>
                  {fill(t.german.taxAtRate, { rate: formatRate(entry.taxRate) })}
                  {invoice.vatBreakdown.length > 1 ? ` (${money(entry.taxableAmount)})` : ""}
                </Text>
                <Text>{money(entry.taxAmount)}</Text>
              </View>
            ))}
          </>
        )}
        <View style={[styles.total, accentLine("borderTopColor")]}>
          <Text style={styles.totalLabel}>{t.totals.inclTax}</Text>
          <Text style={styles.totalValue}>{money(totals.totalInclTax)}</Text>
        </View>
        {corrects ? (
          <View style={[styles.row, styles.bold]}>
            <Text>{fill(t.german.newTotal, { number: corrects.number })}</Text>
            <Text>{formatMoney(Number(corrects.newTotal), invoice.currency)}</Text>
          </View>
        ) : null}
        {details.payments.map((payment, index) => (
          <View key={`${payment.date}:${index}`} style={styles.row}>
            <Text style={[styles.muted, { flex: 1 }]}>
              {t.german.paid}:{" "}
              {fill(t.german.paidOn, {
                method: t.methods[payment.method as keyof typeof t.methods] ?? t.methods.other,
                date: formatDate(payment.date),
              })}
            </Text>
            <Text>{money(payment.amount)}</Text>
          </View>
        ))}
        {details.payments.length > 0 && !isPaid ? (
          <View style={[styles.row, styles.bold]}>
            <Text>{t.german.due}</Text>
            <Text>{money(details.amountDue)}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.notes} wrap={false}>
        {exemptions.map((reason) => (
          <Text key={reason}>{reason}.</Text>
        ))}
        {lowers ? null : <Text>{isPaid ? t.german.settled : t.german.dueNow}</Text>}
      </View>
    </GermanLetter>
  );
};
