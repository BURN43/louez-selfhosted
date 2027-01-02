import type { PrintDocumentType } from "@louez/api/contracts/printing";
import type { PrintingPort } from "@louez/api/platform/ports/printing";
import { db, documents, inspections, invoices, reservations } from "@louez/db";
import { and, eq } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";

import { getLabelsById } from "@/app/(dashboard)/dashboard/products/units/queries";
import { isLocale } from "@/lib/i18n/format-locale";
import { generateContract } from "@/lib/pdf/generate";
import { renderGermanDepositStatement } from "@/lib/invoicing/german-service";
import { renderIncidentReportPdf } from "@/lib/pdf/generate-incident";
import { getInspectionReportPdf } from "@/lib/pdf/generate-inspection";
import { renderLabelsPdf, renderTestPdf, testLineLength } from "@/lib/pdf/print-documents";
import { storedPdfBuffer } from "@/lib/pdf/util.stored-pdf";

type Target = Parameters<PrintingPort["test"]>[0];
/** The PDF of the store's own document, or null: each checks the store itself. */
type PdfOf = (input: { storeId: string; ids: string[]; target: Target }) => Promise<Buffer | null>;

const requestLocale = async () => {
  const locale = await getLocale();
  return isLocale(locale) ? locale : "en";
};
const paperOf = ({ dpi, options }: Target) => ({ dpi, labelSize: options.labelSize });

const inspectionPdf =
  (type: "departure" | "return"): PdfOf =>
  async ({ storeId, ids: [id] }) => {
    const [inspection] = await db
      .select({ locale: reservations.locale })
      .from(inspections)
      .innerJoin(reservations, eq(reservations.id, inspections.reservationId))
      .where(
        and(eq(inspections.id, id), eq(inspections.type, type), eq(reservations.storeId, storeId)),
      );
    if (!inspection) return null;
    const { locale } = inspection;
    const report = await getInspectionReportPdf(
      id,
      locale && isLocale(locale) ? locale : await requestLocale(),
    );
    return report?.buffer ?? null;
  };

const PDF_OF: Record<PrintDocumentType, PdfOf> = {
  unit_label: async ({ storeId, ids, target }) => {
    const labels = await getLabelsById(storeId, ids);
    return labels.length > 0
      ? renderLabelsPdf(labels, paperOf(target), await requestLocale())
      : null;
  },
  invoice: async ({ storeId, ids: [id] }) => {
    const [invoice] = await db
      .select({ fileUrl: documents.fileUrl })
      .from(invoices)
      .innerJoin(documents, eq(documents.id, invoices.documentId))
      .where(and(eq(invoices.id, id), eq(invoices.storeId, storeId)));
    if (invoice) return storedPdfBuffer(invoice);
    // The deposit statement shares the invoices' printer, and goes by its reservation.
    return (await renderGermanDepositStatement(storeId, id))?.pdf ?? null;
  },
  rental_contract: async ({ storeId, ids: [id] }) => {
    const [reservation] = await db
      .select({ id: reservations.id })
      .from(reservations)
      .where(and(eq(reservations.id, id), eq(reservations.storeId, storeId)));
    if (!reservation) return null;
    // As its download: the signed PDF, or the contract as it stands.
    const contract = await generateContract({ reservationId: id, regenerate: true });
    return contract ? storedPdfBuffer(contract) : null;
  },
  handover_protocol: inspectionPdf("departure"),
  return_protocol: inspectionPdf("return"),
  incident_report: async ({ storeId, ids: [id] }) =>
    (await renderIncidentReportPdf(storeId, id, await requestLocale()))?.buffer ?? null,
};

export const printingPort: PrintingPort = {
  document: async ({ documentType, ...input }) => {
    const pdf = await PDF_OF[documentType](input);
    if (!pdf) return null;
    const t = await getTranslations("printing.documents");
    return { title: t(documentType), pdf };
  },
  test: async (target) => {
    const [t, locale] = await Promise.all([getTranslations("printing"), requestLocale()]);
    const title = t("testTitle");
    const paper = paperOf(target);
    const line = t("testLine", { length: testLineLength(paper) });
    return { title, pdf: await renderTestPdf(paper, { title, line }, locale) };
  },
};
