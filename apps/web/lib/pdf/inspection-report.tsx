import type { Locale } from "@/i18n/config";
import frMessages from "@/messages/inspections/fr.json";
import enMessages from "@/messages/inspections/en.json";
import type { ComponentType, PropsWithChildren } from "react";
import {
  Document as BaseDocument,
  Page as BasePage,
  Text as BaseText,
  View as BaseView,
  Image as BaseImage,
} from "@react-pdf/renderer";
import type { InspectionDefect, InspectionDepositSettlement } from "@louez/db/schema";
import { formatCurrencyValue } from "./contract";
import type { InspectionPointValue } from "./inspection-content";
import { CONDITION_COLORS, createInspectionStyles } from "./inspection-styles";
import { PageNumber } from "./page-number";
import { getConfiguredFormatLocale } from "@/lib/i18n/configured-format-locale";
import { formatStoreDate } from "@/lib/utils/store-date";
import { formatReading } from "@/lib/utils/util.reading";

// Cast react-pdf components to React types for TS/React 19 compatibility.
type PdfComponent = ComponentType<PropsWithChildren<Record<string, unknown>>>;
const Document = BaseDocument as unknown as PdfComponent;
const Page = BasePage as unknown as PdfComponent;
const Text = BaseText as unknown as PdfComponent;
const View = BaseView as unknown as PdfComponent;
const Image = BaseImage as unknown as PdfComponent;

export type SupportedLocale = Locale;

export interface InspectionTranslations {
  documentType: {
    departure: string;
    return: string;
  };
  documentNumber: string;
  reservationNumber: string;
  sections: {
    inspectionDetails: string;
    equipment: string;
    signature: string;
    notes: string;
  };
  parties: {
    store: string;
    customer: string;
  };
  period: {
    date: string;
    time: string;
    performedBy: string;
  };
  condition: {
    excellent: string;
    good: string;
    fair: string;
    damaged: string;
    label: string;
  };
  table: {
    equipment: string;
    condition: string;
    photos: string;
    notes: string;
    photoUnavailable: string;
    point: string;
    departure: string;
    return: string;
    cleanliness: string;
    clean: string;
    notClean: string;
    yes: string;
    no: string;
    /** Heads what was wrong with the item before the customer took it. */
    presentAtHandover: string;
    newDamage: string;
    unsafe: string;
  };
  settlement: {
    title: string;
    collected: string;
    agreed: string;
    refund: string;
    owed: string;
    proof: string;
  };
  signature: {
    customerSignature: string;
    signedAt: string;
    signer: string;
    ipAddress: string;
    notSigned: string;
    staffSignature: string;
    objection: string;
    signedVersionMissing: string;
  };
  footer: {
    poweredBy: string;
    generatedOn: string;
    page: string;
    of: string;
  };
  summary: {
    totalItems: string;
    withIssues: string;
    photos: string;
    damageDetected: string;
    noDamage: string;
  };
}

interface Store {
  name: string;
  logoUrl?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  primaryColor?: string;
}

/** The photos an item card shows; the generator reads only these. */
export const INSPECTION_REPORT_PHOTOS_PER_ITEM = 4;

interface InspectionPhoto {
  /** A JPEG or PNG the renderer embeds; null for a photo that could not be read. */
  src: string | null;
  caption?: string | null;
}

interface InspectionItem {
  productName: string;
  condition: "excellent" | "good" | "fair" | "damaged";
  isClean?: boolean | null;
  notes?: string | null;
  /** How it left, on a return. */
  departure?: {
    condition: "excellent" | "good" | "fair" | "damaged";
    isClean: boolean | null;
    notes: string | null;
  } | null;
  points?: Array<{
    name: string;
    value: InspectionPointValue | null;
    departure: InspectionPointValue | null;
  }>;
  /** The unit's own numbers, on a German store's report. */
  unitLine?: string;
  defects?: InspectionDefect[];
  /** The photos shown: at most INSPECTION_REPORT_PHOTOS_PER_ITEM, and each defect's. */
  photos: InspectionPhoto[];
  /** Every photo of the item, shown or not. */
  photoCount: number;
}

interface Inspection {
  id: string;
  type: "departure" | "return";
  status: "draft" | "completed" | "signed";
  reservationNumber: string;
  customerName: string;
  hasDamage: boolean;
  notes?: string | null;
  performedByName?: string | null;
  createdAt: Date;
  signedAt?: Date | null;
  signatureIp?: string | null;
  customerSignature?: string | null;
  /** The name the customer signed under, on a signing link. */
  signerName?: string | null;
  /** A signature recorded before Louez kept signed PDFs: this is not the copy signed. */
  signedVersionMissing?: boolean;
  /** What the customer does not agree with. */
  objection?: string | null;
  departureAt?: Date | null;
  settlement?: InspectionDepositSettlement | null;
  staff?: { signature: string; name: string | null; signedAt: Date | null } | null;
  items: InspectionItem[];
}

export interface InspectionReportProps {
  inspection: Inspection;
  store: Store;
  document: {
    number: string;
    generatedAt: Date;
  };
  locale: SupportedLocale;
  translations: InspectionTranslations;
  currency?: string;
  timezone?: string;
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/** An item's state and points, a line each: as it left, on a return, and as it is now. */
export const inspectionLines = (
  item: InspectionItem,
  t: InspectionTranslations,
  locale: SupportedLocale,
): Array<{ name: string; departure: string | null; value: string; isChanged: boolean }> => {
  const showPoint = (value: InspectionPointValue | null): string => {
    if (!value) return "–";
    if (value.type === "checkbox") return value.checked ? t.table.yes : t.table.no;
    if (value.type === "number") {
      return value.number === null
        ? "–"
        : formatReading(value.number, value.unit, getConfiguredFormatLocale(locale).intl);
    }
    return value.text || "–";
  };
  const showClean = (isClean: boolean | null) =>
    isClean === null ? "–" : isClean ? t.table.clean : t.table.notClean;
  const { departure } = item;
  const lines = [
    {
      name: t.condition.label,
      departure: departure && t.condition[departure.condition],
      value: t.condition[item.condition],
    },
    ...(typeof item.isClean === "boolean" || typeof departure?.isClean === "boolean"
      ? [
          {
            name: t.table.cleanliness,
            departure: departure && showClean(departure.isClean),
            value: showClean(item.isClean ?? null),
          },
        ]
      : []),
    ...(item.points ?? []).map((point) => ({
      name: point.name,
      departure: departure && showPoint(point.departure),
      value: showPoint(point.value),
    })),
    ...(item.notes || departure?.notes
      ? [
          {
            name: t.table.notes,
            departure: departure && (departure.notes ?? "–"),
            value: item.notes || "–",
          },
        ]
      : []),
  ];
  return lines.map((line) => ({
    ...line,
    departure: line.departure ?? null,
    // A point only the departure asks for did not change.
    isChanged: Boolean(line.departure) && line.value !== line.departure && line.value !== "–",
  }));
};

/** What is wrong with an item: what it left with, then apart from it what its return found. */
export const defectGroups = (
  { defects = [] }: Pick<InspectionItem, "defects">,
  t: InspectionTranslations,
): Array<{ title: string; lines: string[] }> =>
  [
    { title: t.table.presentAtHandover, listed: defects.filter(({ isNew }) => !isNew) },
    { title: t.table.newDamage, listed: defects.filter(({ isNew }) => isNew) },
  ]
    .filter(({ listed }) => listed.length > 0)
    .map(({ title, listed }) => ({
      title,
      lines: listed.map(
        ({ description, isUnsafe }) => `${description}${isUnsafe ? ` (${t.table.unsafe})` : ""}`,
      ),
    }));

export function InspectionReportDocument({
  inspection,
  store,
  document: doc,
  locale,
  translations: t,
  currency = "EUR",
  timezone,
}: InspectionReportProps) {
  const primaryColor = store.primaryColor || "#0066FF";
  const styles = createInspectionStyles(primaryColor, locale);

  // Date formatting helpers using store timezone
  const formatFullDate = (date: Date) => formatStoreDate(date, timezone, "FULL_DATE", locale);
  const formatTime = (date: Date) => formatStoreDate(date, timezone, "TIME_ONLY", locale);
  const formatDateTimePrecise = (date: Date) =>
    formatStoreDate(date, timezone, "PRECISE_DATETIME", locale);

  const formatShortDate = (date: Date) => formatStoreDate(date, timezone, "SHORT_DATE", locale);
  const money = (amount: number) => formatCurrencyValue(amount, locale, currency);

  const { settlement } = inspection;
  const kept = (settlement?.deductions ?? []).reduce((sum, { amount }) => sum + Number(amount), 0);
  const refund = settlement ? Number(settlement.deposit) - kept : 0;

  // Calculate summary stats
  const totalItems = inspection.items.length;
  const totalPhotos = inspection.items.reduce((sum, item) => sum + item.photoCount, 0);

  return (
    <Document>
      <Page size="A4" style={styles.page} wrap>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            {store.logoUrl ? (
              <Image src={store.logoUrl} style={styles.logo} />
            ) : (
              <Text style={styles.storeName}>{store.name}</Text>
            )}
          </View>
          <View style={styles.headerRight}>
            <View style={styles.documentTypeContainer}>
              <Text style={styles.documentType}>
                {inspection.type === "departure" ? t.documentType.departure : t.documentType.return}
              </Text>
            </View>
            <View style={styles.documentInfo}>
              <Text style={styles.documentNumber}>
                {t.documentNumber.replace("{number}", doc.number)}
              </Text>
              <Text style={styles.documentDate}>
                {t.reservationNumber.replace("{number}", inspection.reservationNumber)}
              </Text>
            </View>
          </View>
        </View>

        {/* Inspection Details */}
        <View style={styles.detailsSection} wrap={false}>
          <Text style={styles.sectionTitle}>{t.sections.inspectionDetails}</Text>
          <View style={styles.detailsGrid}>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t.period.date}</Text>
              <Text style={styles.detailValue}>
                {capitalize(formatFullDate(inspection.createdAt))}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t.period.time}</Text>
              <Text style={styles.detailValue}>{formatTime(inspection.createdAt)}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t.parties.customer}</Text>
              <Text style={styles.detailValue}>{inspection.customerName}</Text>
            </View>
            {inspection.performedByName && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>{t.period.performedBy}</Text>
                <Text style={styles.detailValue}>{inspection.performedByName}</Text>
              </View>
            )}
          </View>

          {/* Summary badges */}
          <View style={styles.summaryBadges}>
            <View style={styles.summaryBadge}>
              <Text style={styles.summaryValue}>{totalItems}</Text>
              <Text style={styles.summaryLabel}>{t.summary.totalItems}</Text>
            </View>
            <View style={styles.summaryBadge}>
              <Text style={styles.summaryValue}>{totalPhotos}</Text>
              <Text style={styles.summaryLabel}>{t.summary.photos}</Text>
            </View>
            <View
              style={
                inspection.hasDamage
                  ? [styles.summaryBadge, styles.summaryBadgeDanger]
                  : styles.summaryBadge
              }
            >
              <Text
                style={
                  inspection.hasDamage
                    ? [styles.summaryValue, styles.summaryValueDanger]
                    : styles.summaryValue
                }
              >
                {inspection.hasDamage ? "!" : "✓"}
              </Text>
              <Text
                style={
                  inspection.hasDamage
                    ? [styles.summaryLabel, styles.summaryLabelDanger]
                    : styles.summaryLabel
                }
              >
                {inspection.hasDamage ? t.summary.damageDetected : t.summary.noDamage}
              </Text>
            </View>
          </View>
        </View>

        {/* Equipment List */}
        {/* On the page itself, not in a block: a block that does not fit would leave the page half empty. */}
        <>
          <Text style={styles.sectionTitle} minPresenceAhead={80}>
            {t.sections.equipment}
          </Text>

          {inspection.items.map((item, index) => (
            <View key={index} style={styles.itemCard} wrap={false}>
              <View style={styles.itemHeader}>
                <Text style={styles.itemName}>{item.productName}</Text>
                <View style={styles.conditionBadge}>
                  <Text style={[styles.conditionText, { color: CONDITION_COLORS[item.condition] }]}>
                    {t.condition[item.condition]}
                  </Text>
                </View>
              </View>

              <View style={styles.points}>
                {item.departure ? (
                  <View style={styles.pointRow}>
                    <Text style={[styles.pointCell, styles.pointHead]}>{t.table.point}</Text>
                    <Text style={[styles.pointCell, styles.pointHead]}>
                      {t.table.departure}
                      {inspection.departureAt ? ` ${formatShortDate(inspection.departureAt)}` : ""}
                    </Text>
                    <Text style={[styles.pointCell, styles.pointHead]}>
                      {t.table.return} {formatShortDate(inspection.createdAt)}
                    </Text>
                  </View>
                ) : null}
                {inspectionLines(item, t, locale).map((line, lineIndex) => (
                  <View key={lineIndex} style={styles.pointRow}>
                    <Text style={[styles.pointCell, styles.pointName]}>{line.name}</Text>
                    {item.departure ? <Text style={styles.pointCell}>{line.departure}</Text> : null}
                    <Text
                      style={
                        line.isChanged ? [styles.pointCell, styles.pointChanged] : styles.pointCell
                      }
                    >
                      {line.value}
                    </Text>
                  </View>
                ))}
                {defectGroups(item, t).map(({ title, lines }) => (
                  <View key={title} style={styles.pointRow}>
                    <Text style={[styles.pointCell, styles.pointName]}>{title}</Text>
                    <Text style={styles.pointCell}>{lines.join("\n")}</Text>
                  </View>
                ))}
              </View>

              {item.photoCount > 0 && (
                <View style={styles.photosGrid}>
                  {item.photos.map((photo, photoIndex) => (
                    <View key={photoIndex} style={styles.photoContainer}>
                      {photo.src ? (
                        <Image src={photo.src} style={styles.photo} />
                      ) : (
                        <View style={styles.photoUnavailable}>
                          <Text style={styles.photoUnavailableText}>
                            {t.table.photoUnavailable}
                          </Text>
                        </View>
                      )}
                      {photo.caption && <Text style={styles.photoCaption}>{photo.caption}</Text>}
                    </View>
                  ))}
                  {item.photoCount > item.photos.length && (
                    <View style={styles.morePhotos}>
                      <Text style={styles.morePhotosText}>
                        +{item.photoCount - item.photos.length}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          ))}
        </>

        {/* Global Notes */}
        {inspection.notes && (
          <View style={styles.globalNotes} wrap={false}>
            <Text style={styles.sectionTitle}>{t.sections.notes}</Text>
            <Text style={styles.globalNotesText}>{inspection.notes}</Text>
          </View>
        )}

        {/* What is kept from the deposit, and what goes back. */}
        {settlement ? (
          <View style={styles.globalNotes} wrap={false}>
            <Text style={styles.sectionTitle}>{t.settlement.title}</Text>
            <View style={styles.amountRow}>
              <Text style={styles.globalNotesText}>
                {settlement.isCollected ? t.settlement.collected : t.settlement.agreed}
              </Text>
              <Text style={styles.globalNotesText}>{money(Number(settlement.deposit))}</Text>
            </View>
            {settlement.deductions.map((deduction, index) => (
              <View key={index} style={styles.amountRow}>
                <Text style={[styles.globalNotesText, styles.amountLabel]}>{deduction.label}</Text>
                <Text style={styles.globalNotesText}>- {money(Number(deduction.amount))}</Text>
              </View>
            ))}
            <View style={[styles.amountRow, styles.amountTotal]}>
              <Text style={styles.itemName}>
                {refund >= 0 ? t.settlement.refund : t.settlement.owed}
              </Text>
              <Text style={styles.detailValue}>{money(Math.abs(refund))}</Text>
            </View>
            {settlement.deductions.length > 0 ? (
              <Text style={styles.signatureDetailText}>{t.settlement.proof}</Text>
            ) : null}
          </View>
        ) : null}

        {/* Signature */}
        <View style={styles.signatureSection} wrap={false}>
          <Text style={styles.sectionTitle}>{t.sections.signature}</Text>
          {inspection.objection ? (
            <View style={styles.itemNotes}>
              <Text style={styles.notesLabel}>{t.signature.objection}</Text>
              <Text style={styles.notesText}>{inspection.objection}</Text>
            </View>
          ) : null}
          {inspection.staff ? (
            <View style={[styles.signatureContent, styles.itemNotes]}>
              <View style={styles.signatureBox}>
                <Text style={styles.signatureLabel}>{t.signature.staffSignature}</Text>
                <Image src={inspection.staff.signature} style={styles.signatureImage} />
              </View>
              <View style={styles.signatureDetails}>
                {inspection.staff.name ? (
                  <Text style={styles.signatureDetailText}>
                    {t.signature.signer}: {inspection.staff.name}
                  </Text>
                ) : null}
                {inspection.staff.signedAt ? (
                  <Text style={styles.signatureDetailText}>
                    {t.signature.signedAt}: {formatDateTimePrecise(inspection.staff.signedAt)}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}

          {inspection.customerSignature ? (
            <View style={styles.signatureContent}>
              <View style={styles.signatureBox}>
                <Text style={styles.signatureLabel}>{t.signature.customerSignature}</Text>
                <Image src={inspection.customerSignature} style={styles.signatureImage} />
              </View>
              <View style={styles.signatureDetails}>
                {inspection.signerName && (
                  <Text style={styles.signatureDetailText}>
                    {t.signature.signer}: {inspection.signerName}
                  </Text>
                )}
                {inspection.signedAt && (
                  <Text style={styles.signatureDetailText}>
                    {t.signature.signedAt}: {formatDateTimePrecise(inspection.signedAt)}
                  </Text>
                )}
                {inspection.signatureIp && (
                  <Text style={styles.signatureDetailText}>
                    {t.signature.ipAddress}: {inspection.signatureIp}
                  </Text>
                )}
                {inspection.signedVersionMissing && (
                  <Text style={styles.signatureDetailText}>{t.signature.signedVersionMissing}</Text>
                )}
              </View>
            </View>
          ) : (
            <View style={styles.noSignature}>
              <Text style={styles.noSignatureText}>{t.signature.notSigned}</Text>
            </View>
          )}
        </View>

        {/* Footer */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerLeft}>
            {t.footer.generatedOn} {formatDateTimePrecise(doc.generatedAt)}
          </Text>
          <PageNumber
            textStyle={styles.footerRight}
            format={({ pageNumber, totalPages }) =>
              `${t.footer.page} ${pageNumber} ${t.footer.of} ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}

// Compatibility exports for existing callers.
export const defaultTranslationsFr: InspectionTranslations = frMessages;
export const defaultTranslationsEn: InspectionTranslations = enMessages;
