import type { ComponentType, PropsWithChildren } from "react";
import { Text as BaseText, View as BaseView } from "@react-pdf/renderer";

import { getConfiguredFormatLocale } from "@/lib/i18n/configured-format-locale";
import { formatStoreDate } from "@/lib/utils/store-date";

import { parseCgvHtml } from "./cgv-parser";
import { type ContractDocumentProps, formatCurrencyValue, placeLine } from "./contract";
import {
  factLabel,
  Letter,
  LetterSection,
  LetterSignature,
  letterStyles as styles,
  MM,
  type Letterhead,
  wholeWords,
} from "./letter";
import { letterRecipient } from "./letterhead";
import { getContractTotalsRows } from "./util.contract-totals";

// Cast react-pdf components to React types for TS/React 19 compatibility.
type PdfComponent = ComponentType<PropsWithChildren<Record<string, unknown>>>;
const Text = BaseText as unknown as PdfComponent;
const View = BaseView as unknown as PdfComponent;

const COLUMNS = {
  name: { flex: 1 },
  quantity: { width: 15 * MM, textAlign: "right" },
  money: { width: 28 * MM, textAlign: "right" },
} as const;

interface GermanContractProps extends ContractDocumentProps {
  letterhead: Letterhead;
  /** § 19 UStG: no VAT is charged, and the contract says so. */
  isSmallBusiness?: boolean;
  /** The terms are the whole of them: no summary of conditions or legal mention beside them. */
  hasRentalTerms: boolean;
}

/** A German store's contract, on its letter paper like its invoice; its terms follow the signatures. */
export const GermanContractDocument = ({
  letterhead,
  isSmallBusiness = false,
  hasRentalTerms,
  reservation,
  document,
  locale,
  translations: t,
  currency = "EUR",
  timezone,
  fullCgvHtml,
  watermark,
}: GermanContractProps) => {
  const { accent, company } = letterhead;
  const { customer } = reservation;
  const money = (amount: number | string) => formatCurrencyValue(amount, locale, currency);
  const date = (
    value: Date,
    preset: "FULL_DATE" | "TIME_ONLY" | "SHORT_DATE" | "MEDIUM_DATE" | "PRECISE_DATETIME",
  ) => formatStoreDate(value, timezone, preset, locale);
  const recipient = letterRecipient(customer);

  const places = [
    {
      label: t.period.start,
      at: reservation.startDate,
      delivery:
        reservation.outboundMethod === "address" && reservation.deliveryAddress
          ? [
              reservation.deliveryAddress,
              [reservation.deliveryPostalCode, reservation.deliveryCity].filter(Boolean).join(" "),
            ]
          : null,
      location: reservation.pickupLocationSnapshot,
    },
    {
      label: t.period.end,
      at: reservation.endDate,
      delivery:
        reservation.returnMethod === "address" && reservation.returnAddress
          ? [
              reservation.returnAddress,
              [reservation.returnPostalCode, reservation.returnCity].filter(Boolean).join(" "),
            ]
          : null,
      location: reservation.returnLocationSnapshot ?? reservation.pickupLocationSnapshot,
    },
  ];
  const parties = [
    {
      label: t.parties.landlord,
      lines: [company.name, company.person, ...company.address, ...company.contact],
    },
    {
      label: t.parties.customer,
      lines: [
        ...recipient,
        customer.email,
        customer.phone,
        customer.vatNumber && t.parties.vatNumber.replace("{number}", customer.vatNumber),
        ...(customer.customFieldLines ?? []).map(({ label, value }) =>
          value === null ? label : `${label}: ${value}`,
        ),
      ],
    },
  ];

  const { signedAt, signatureMethod, drawnSignature } = reservation;
  const isSignedAtBooking = signatureMethod === "checkout";
  const signedHow = !signedAt
    ? t.signature.pending
    : isSignedAtBooking
      ? t.signature.atBooking
      : signatureMethod === "in_store"
        ? t.signature.inStore
        : signatureMethod === "signing_link"
          ? t.signature.onLink
          : t.signature.signed;

  return (
    <Letter
      letterhead={letterhead}
      locale={locale}
      title={t.documentType}
      recipient={recipient}
      facts={[
        { label: t.documentType, value: t.documentNumber.replace("{number}", document.number) },
        { label: factLabel(t.reservationNumber), value: reservation.number },
        {
          label: t.signature.dateLabel.replace(/[:：]$/, ""),
          value: date(document.generatedAt, "MEDIUM_DATE"),
        },
      ]}
      watermark={watermark}
      pageLabel={(page, total) =>
        t.footer.page.replace("{page}", String(page)).replace("{total}", String(total))
      }
    >
      <View style={[styles.columns, { marginTop: 3 * MM }]}>
        {parties.map(({ label, lines }) => (
          <View key={label} style={styles.column}>
            <Text style={styles.muted}>{label}</Text>
            {lines.filter(Boolean).map((line, index) => (
              <Text key={index} style={index === 0 ? styles.bold : {}}>
                {line}
              </Text>
            ))}
          </View>
        ))}
      </View>

      <LetterSection title={t.sections.rentalPeriod} wrap={false}>
        <View style={styles.columns}>
          {places.map(({ label, at, delivery, location }) => (
            <View key={label} style={styles.column}>
              <Text style={styles.muted}>{label}</Text>
              <Text style={styles.bold}>
                {date(at, "FULL_DATE")} {t.period.at} {date(at, "TIME_ONLY")}
              </Text>
              <Text>
                {delivery
                  ? `${t.period.delivery}: ${delivery.filter(Boolean).join(", ")}`
                  : location
                    ? placeLine(location)
                    : t.period.pickup}
              </Text>
            </View>
          ))}
        </View>
        {reservation.pickupDayUnbilledNote ? (
          <Text style={styles.small}>{reservation.pickupDayUnbilledNote}</Text>
        ) : null}
      </LetterSection>

      <LetterSection title={t.sections.rentedEquipment}>
        <View style={[styles.tableHead, { borderBottomColor: accent }]}>
          <Text style={COLUMNS.name}>{t.table.designation}</Text>
          <Text style={COLUMNS.quantity}>{t.table.qty}</Text>
          <Text style={COLUMNS.money}>{t.table.unitPrice}</Text>
          <Text style={COLUMNS.money}>{t.table.total}</Text>
        </View>
        {reservation.items.map((item, index) => {
          // What tells this very unit apart, a line each under its name.
          const details = [
            ...(item.unitLines ?? []),
            item.insured ? t.table.insured : null,
            ...(item.detailLines ?? []).map(({ text }) => text),
          ].filter(Boolean);
          return (
            <View key={index} style={styles.line} wrap={false}>
              <View style={COLUMNS.name}>
                <Text style={styles.bold}>{item.productSnapshot.name}</Text>
                {details.map((detail, line) => (
                  <Text key={line} style={styles.small}>
                    {detail}
                  </Text>
                ))}
              </View>
              <Text style={COLUMNS.quantity}>{item.quantity}</Text>
              <Text style={COLUMNS.money}>{money(item.unitPrice)}</Text>
              <Text style={COLUMNS.money}>{money(item.totalPrice)}</Text>
            </View>
          );
        })}
        <View style={styles.totals} wrap={false}>
          {getContractTotalsRows(reservation, t.totals, getConfiguredFormatLocale(locale).intl).map(
            (row) =>
              row.kind === "total" ? (
                <View key={row.kind} style={[styles.total, { borderTopColor: accent }]}>
                  <Text style={styles.totalLabel}>{row.label}</Text>
                  <Text style={styles.totalValue}>{row.value ?? money(row.amount)}</Text>
                </View>
              ) : (
                <View
                  key={row.kind}
                  style={row.kind === "deposit" ? [styles.row, styles.bold] : styles.row}
                >
                  <Text style={row.kind === "deposit" ? {} : styles.muted}>{row.label}</Text>
                  <Text>{row.value ?? money(row.amount)}</Text>
                </View>
              ),
          )}
          {isSmallBusiness ? <Text style={styles.small}>{t.totals.smallBusiness}</Text> : null}
        </View>
      </LetterSection>

      {reservation.payments.length > 0 ? (
        <LetterSection title={t.sections.payments}>
          {reservation.payments.map((payment) => (
            <View key={payment.id} style={styles.line} wrap={false}>
              <Text style={COLUMNS.name}>
                {[
                  t.paymentTypes[payment.type],
                  t.paymentMethods[payment.method],
                  date(payment.paidAt ?? payment.createdAt, "SHORT_DATE"),
                ].join(", ")}
              </Text>
              <Text style={styles.muted}>
                {payment.status === "completed"
                  ? t.paymentStatus.completed
                  : payment.status === "authorized"
                    ? t.paymentStatus.authorized
                    : t.paymentStatus.pending}
              </Text>
              <Text style={COLUMNS.money}>
                {payment.type === "deposit_return" ? "-" : ""}
                {money(payment.amount)}
              </Text>
            </View>
          ))}
        </LetterSection>
      ) : null}

      {hasRentalTerms ? null : (
        <LetterSection title={t.sections.conditions} wrap={false}>
          {[
            t.conditions.condition1,
            t.conditions.condition2,
            t.conditions.condition3,
            t.legal.text1,
            t.legal.text2,
          ].map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </LetterSection>
      )}

      <LetterSection title={t.sections.signatures} wrap={false}>
        {hasRentalTerms ? <Text>{t.signature.termsIntro}</Text> : null}
        <View style={[styles.columns, { marginTop: 3 * MM }]}>
          <LetterSignature
            label={t.parties.landlord}
            lines={[
              company.name,
              `${t.signature.validated}, ${date(document.generatedAt, "PRECISE_DATETIME")}`,
            ]}
          />
          <LetterSignature
            label={t.parties.customer}
            image={signedAt ? drawnSignature?.image : null}
            lines={[
              drawnSignature?.signerName ?? `${customer.firstName} ${customer.lastName}`.trim(),
              signedAt ? `${signedHow}, ${date(signedAt, "PRECISE_DATETIME")}` : signedHow,
              ...(signedAt && isSignedAtBooking ? [t.signature.atBookingText] : []),
              // In store, the address is the renter's own.
              ...(signedAt && signatureMethod !== "in_store" && reservation.signatureIp
                ? [`${t.signature.ipLabel} ${reservation.signatureIp}`]
                : []),
              ...(signedAt && reservation.signedVersionMissing
                ? [t.signature.signedVersionMissing]
                : []),
            ]}
          />
        </View>
      </LetterSection>

      {fullCgvHtml ? (
        <>
          <Text style={[styles.title, { fontSize: 18, marginTop: 10 * MM }]} minPresenceAhead={120}>
            {hasRentalTerms ? t.sections.conditions : t.sections.fullCgvAnnex}
          </Text>
          {parseCgvHtml(fullCgvHtml).map((block, index) =>
            block.type === "heading" ? (
              <Text
                key={index}
                style={[
                  styles.sectionTitle,
                  { fontSize: 11, marginTop: 4 * MM, marginBottom: 1 * MM },
                ]}
                minPresenceAhead={48}
              >
                {block.text}
              </Text>
            ) : block.type === "list" ? (
              block.items.map((item, line) => (
                <View key={`${index}-${line}`} style={[styles.row, { marginBottom: 1 * MM }]}>
                  <Text>{block.ordered ? `${line + 1}.` : "•"}</Text>
                  <Text style={styles.column} hyphenationCallback={wholeWords}>
                    {item}
                  </Text>
                </View>
              ))
            ) : (
              <Text key={index} style={{ marginBottom: 1.2 * MM }} hyphenationCallback={wholeWords}>
                {block.text}
              </Text>
            ),
          )}
        </>
      ) : null}
    </Letter>
  );
};
