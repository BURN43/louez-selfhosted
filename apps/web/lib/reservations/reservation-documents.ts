import { and, asc, eq, inArray, ne } from "drizzle-orm";

import { listReservationIncidents } from "@louez/api/services/reservation-incidents";
import { db, documents, inspections, invoices, reservations, stores } from "@louez/db";
import {
  RESERVATION_DOCUMENT_TYPES,
  type ReservationDocumentType,
  type SentReservationDocument,
} from "@louez/types";

import { germanDocumentType } from "@/lib/invoicing/german-document";
import {
  hasGermanDepositStatement,
  renderGermanDepositStatement,
} from "@/lib/invoicing/german-service";
import { isGermanStore } from "@/lib/utils/util.german-store";
import type { SupportedLocale } from "@/lib/pdf/contract";
import { generateContract } from "@/lib/pdf/generate";
import { renderIncidentReportPdf } from "@/lib/pdf/generate-incident";
import { getInspectionReportPdf } from "@/lib/pdf/generate-inspection";
import { storedPdfBuffer } from "@/lib/pdf/util.stored-pdf";

/**
 * Where the PDFs of a reservation's documents come from, one source per type
 * of the one list (`STORE_DOCUMENTS`, packages/types). Sending reads
 * them here, and so does whatever else takes a document by its key.
 */

/** Reservations are read with their store: a key of another store's reservation finds nothing. */
interface Scope {
  storeId: string;
  reservationId: string;
}

export interface ReservationDocument extends SentReservationDocument {
  /** When it was signed, or issued: only then does it go out by itself. */
  finishedAt: Date | null;
  /** Where the dashboard downloads it. */
  href: string;
}

interface DocumentSource {
  list: (scope: Scope) => Promise<Array<Omit<ReservationDocument, "key"> & { id: string }>>;
  /** The PDF of a listed document, as the dashboard downloads it. */
  read: (
    scope: Scope,
    id: string,
    locale: SupportedLocale,
  ) => Promise<{ fileName: string; pdf: Buffer } | null>;
}

const inspectionSource = (side: "departure" | "return"): DocumentSource => ({
  list: async ({ storeId, reservationId }) => {
    const rows = await db
      .select({
        id: inspections.id,
        number: inspections.reportNumber,
        signedAt: inspections.signedAt,
      })
      .from(inspections)
      .where(
        and(
          eq(inspections.storeId, storeId),
          eq(inspections.reservationId, reservationId),
          eq(inspections.type, side),
          ne(inspections.status, "draft"),
        ),
      )
      .orderBy(asc(inspections.createdAt));
    return rows.map(({ signedAt, ...row }) => ({
      ...row,
      name: `${side}_inspection` as const,
      finishedAt: signedAt,
      href: `/api/inspections/${row.id}/report`,
    }));
  },
  read: async (_scope, id, locale) => {
    const report = await getInspectionReportPdf(id, locale);
    return report && { fileName: report.fileName, pdf: report.buffer };
  },
});

/** Whether the store's invoices are the German ones, each named for what it does. */
const invoicesTheGermanWay = async (storeId: string) => {
  const [store] = await db
    .select({ settings: stores.settings })
    .from(stores)
    .where(eq(stores.id, storeId));
  return isGermanStore(store?.settings);
};

/** A contract holds from the confirmation on; before, there is nothing to send. */
const CONTRACT_STATUSES = ["confirmed", "ongoing", "completed"] as const;

const SOURCES: Record<ReservationDocumentType, DocumentSource> = {
  contract: {
    list: async ({ storeId, reservationId }) => {
      const [row] = await db
        .select({ id: reservations.id, signedAt: reservations.signedAt })
        .from(reservations)
        .where(
          and(
            eq(reservations.id, reservationId),
            eq(reservations.storeId, storeId),
            inArray(reservations.status, [...CONTRACT_STATUSES]),
          ),
        );
      if (!row) return [];
      return [
        {
          id: row.id,
          number: null,
          name: "contract",
          finishedAt: row.signedAt,
          href: `/api/reservations/${row.id}/contract`,
        },
      ];
    },
    // The signed version when there is one; otherwise rendered as it stands.
    read: async ({ reservationId }, _id, locale) => {
      const contract = await generateContract({ reservationId, regenerate: true, locale });
      const pdf = contract && storedPdfBuffer(contract);
      return pdf ? { fileName: contract.fileName, pdf } : null;
    },
  },
  departure_inspection: inspectionSource("departure"),
  return_inspection: inspectionSource("return"),
  invoice: {
    list: async ({ storeId, reservationId }) => {
      const rows = await db
        .select({
          id: invoices.id,
          number: invoices.number,
          type: invoices.type,
          kind: invoices.kind,
          createdAt: invoices.createdAt,
        })
        .from(invoices)
        .where(and(eq(invoices.storeId, storeId), eq(invoices.reservationId, reservationId)))
        .orderBy(asc(invoices.createdAt));
      const isGerman = rows.length > 0 && (await invoicesTheGermanWay(storeId));
      return rows.map(({ id, number, type, kind, createdAt }) => ({
        id,
        number,
        name: isGerman ? germanDocumentType({ type, kind }) : type,
        finishedAt: createdAt,
        href: `/api/reservations/${reservationId}/invoices/${id}`,
      }));
    },
    read: async (_scope, id) => {
      const [row] = await db
        .select({ fileName: documents.fileName, fileUrl: documents.fileUrl })
        .from(invoices)
        .innerJoin(documents, eq(documents.id, invoices.documentId))
        .where(eq(invoices.id, id));
      const pdf = row && storedPdfBuffer(row);
      return pdf ? { fileName: row.fileName, pdf } : null;
    },
  },
  // Drawn from the payments as they stand: never finished, so only sent by hand.
  deposit_statement: {
    list: async ({ storeId, reservationId }) =>
      (await invoicesTheGermanWay(storeId)) &&
      (await hasGermanDepositStatement(storeId, reservationId))
        ? [
            {
              id: reservationId,
              number: null,
              name: "deposit_statement",
              finishedAt: null,
              href: `/api/reservations/${reservationId}/deposit-statement`,
            },
          ]
        : [],
    read: ({ storeId, reservationId }) => renderGermanDepositStatement(storeId, reservationId),
  },
  // As it stands, for the police or the insurer: a member decides who gets it.
  incident_report: {
    list: async ({ storeId, reservationId }) =>
      (await listReservationIncidents(storeId, reservationId)).map(({ id, itemName }) => ({
        id,
        number: itemName,
        name: "incident_report",
        finishedAt: null,
        href: `/api/incidents/${id}/report`,
      })),
    read: async ({ storeId }, id, locale) => {
      const report = await renderIncidentReportPdf(storeId, id, locale);
      return report && { fileName: report.fileName, pdf: report.buffer };
    },
  },
};

const listOfType = async (type: ReservationDocumentType, scope: Scope) =>
  (await SOURCES[type].list(scope)).map(({ id, ...document }): ReservationDocument => ({
    key: `${type}:${id}`,
    ...document,
  }));

/** The reservation's documents there are to send now, in the list's order. */
export async function listReservationDocuments(
  scope: Scope,
  types: readonly ReservationDocumentType[] = RESERVATION_DOCUMENT_TYPES,
): Promise<ReservationDocument[]> {
  return (await Promise.all(types.map((type) => listOfType(type, scope)))).flat();
}

/** A document the list just gave, with its PDF. Never call it with a key from a request. */
export async function readReservationDocument(
  scope: Scope,
  { key }: SentReservationDocument,
  locale: SupportedLocale,
) {
  const [type, id] = key.split(":");
  const source = RESERVATION_DOCUMENT_TYPES.find((candidate) => candidate === type);
  return source && id ? SOURCES[source].read(scope, id, locale) : null;
}
