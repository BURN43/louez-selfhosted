import type { ComponentType, PropsWithChildren } from "react";
import { Text as BaseText, View as BaseView } from "@react-pdf/renderer";

import { formatStoreDate } from "@/lib/utils/store-date";

import { formatCurrencyValue } from "./contract";
import { defectGroups, inspectionLines, type InspectionReportProps } from "./inspection-report";
import {
  factLabel,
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

interface GermanInspectionProps extends InspectionReportProps {
  letterhead: Letterhead;
  recipient: string[];
}

/** A German store's handover or return report, on its letter paper like its invoice. */
export const GermanInspectionDocument = ({
  letterhead,
  recipient,
  inspection,
  document,
  locale,
  translations: t,
  currency = "EUR",
  timezone,
}: GermanInspectionProps) => {
  const { accent, company } = letterhead;
  const { settlement, staff } = inspection;
  const date = (value: Date, preset: "MEDIUM_DATE" | "TIME_ONLY" | "PRECISE_DATETIME") =>
    formatStoreDate(value, timezone, preset, locale);
  const money = (amount: number) => formatCurrencyValue(amount, locale, currency);
  const title = t.documentType[inspection.type];
  const kept = (settlement?.deductions ?? []).reduce((sum, { amount }) => sum + Number(amount), 0);
  const refund = Number(settlement?.deposit ?? 0) - kept;
  const signedLine = (at: Date) => `${t.signature.signedAt} ${date(at, "PRECISE_DATETIME")}`;

  return (
    <Letter
      letterhead={letterhead}
      locale={locale}
      title={title}
      recipient={recipient}
      facts={[
        { label: title, value: t.documentNumber.replace("{number}", document.number) },
        { label: factLabel(t.reservationNumber), value: inspection.reservationNumber },
        {
          label: t.period.date,
          value: `${date(inspection.createdAt, "MEDIUM_DATE")}, ${date(inspection.createdAt, "TIME_ONLY")}`,
        },
        ...(inspection.performedByName
          ? [{ label: t.period.performedBy, value: inspection.performedByName }]
          : []),
      ]}
      pageLabel={(page, total) => `${t.footer.page} ${page} ${t.footer.of} ${total}`}
    >
      {inspection.items.map((item, index) => (
        <LetterSection key={index} title={item.productName}>
          {item.unitLine ? (
            <Text style={[styles.small, { marginTop: -1 * MM, marginBottom: 2 * MM }]}>
              {item.unitLine}
            </Text>
          ) : null}
          <LetterTable
            accent={accent}
            head={
              item.departure
                ? [
                    t.table.point,
                    [
                      t.table.departure,
                      inspection.departureAt && date(inspection.departureAt, "MEDIUM_DATE"),
                    ]
                      .filter(Boolean)
                      .join(" "),
                    `${t.table.return} ${date(inspection.createdAt, "MEDIUM_DATE")}`,
                  ]
                : undefined
            }
            rows={inspectionLines(item, t, locale).map((line) => ({
              cells: item.departure
                ? [line.name, line.departure ?? "–", line.value]
                : [line.name, line.value],
              isChanged: line.isChanged,
            }))}
          />
          {defectGroups(item, t).map(({ title: groupTitle, lines }) => (
            <View key={groupTitle} style={{ marginTop: 2 * MM }} wrap={false}>
              <Text style={styles.bold}>{groupTitle}</Text>
              {lines.map((line, lineIndex) => (
                <Text key={lineIndex}>{line}</Text>
              ))}
            </View>
          ))}
          {item.photos.length > 0 ? (
            <LetterPhotos
              photos={item.photos.map((photo) => ({
                src: photo.src,
                caption: photo.src ? photo.caption : t.table.photoUnavailable,
              }))}
              width={38 * MM}
              height={30 * MM}
            />
          ) : null}
          {item.photoCount > item.photos.length ? (
            <Text style={styles.small}>
              + {item.photoCount - item.photos.length} {t.table.photos}
            </Text>
          ) : null}
        </LetterSection>
      ))}

      {inspection.notes ? (
        <LetterSection title={t.sections.notes}>
          <Text>{inspection.notes}</Text>
        </LetterSection>
      ) : null}

      {settlement ? (
        <LetterSection title={t.settlement.title} wrap={false}>
          <View style={{ gap: 1.6 * MM }}>
            {Number(settlement.deposit) > 0 ? (
              <View style={styles.row}>
                <Text>{settlement.isCollected ? t.settlement.collected : t.settlement.agreed}</Text>
                <Text>{money(Number(settlement.deposit))}</Text>
              </View>
            ) : null}
            {settlement.deductions.map((deduction, index) => (
              <View key={index} style={styles.row}>
                <Text style={styles.column}>{deduction.label}</Text>
                <Text>- {money(Number(deduction.amount))}</Text>
              </View>
            ))}
            <View style={[styles.total, { borderTopColor: accent }]}>
              <Text style={styles.totalLabel}>
                {refund >= 0 ? t.settlement.refund : t.settlement.owed}
              </Text>
              <Text style={styles.totalValue}>{money(Math.abs(refund))}</Text>
            </View>
            {kept > 0 ? <Text style={styles.small}>{t.settlement.proof}</Text> : null}
          </View>
        </LetterSection>
      ) : null}

      <LetterSection title={t.sections.signature} wrap={false}>
        {inspection.objection ? (
          <Text style={{ marginBottom: 4 * MM }}>
            {t.signature.objection}: {inspection.objection}
          </Text>
        ) : null}
        <View style={styles.columns}>
          <LetterSignature
            label={t.parties.store}
            image={staff?.signature}
            lines={[
              staff?.name ?? company.name,
              staff?.signedAt ? signedLine(staff.signedAt) : t.signature.notSigned,
            ]}
          />
          <LetterSignature
            label={t.parties.customer}
            image={inspection.customerSignature}
            lines={[
              inspection.signerName ?? inspection.customerName,
              inspection.signedAt ? signedLine(inspection.signedAt) : t.signature.notSigned,
              ...(inspection.signatureIp
                ? [`${t.signature.ipAddress}: ${inspection.signatureIp}`]
                : []),
              ...(inspection.signedVersionMissing ? [t.signature.signedVersionMissing] : []),
            ]}
          />
        </View>
      </LetterSection>
    </Letter>
  );
};
