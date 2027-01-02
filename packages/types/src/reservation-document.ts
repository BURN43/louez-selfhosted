interface StoreDocument {
  /** What printing calls it: the key its printer is kept under. */
  printedAs: string;
  paper: "a4" | "label";
  /** E-mailed once finished, unless the store turns that off; or only when a member sends it. */
  sent: "by_itself" | "by_hand" | null;
}

/**
 * Every document of a store, in the order the lists show them: what is sent,
 * what is printed and where. This is the one list. A new document is an entry
 * here; the compiler then asks where its PDF comes from (apps/web
 * lib/reservations/reservation-documents.ts to send it, lib/api/printing-port.ts
 * to print it) and its name goes in the messages
 * (`dashboard.reservations.documentEmail.types`, `emails: documents.types`,
 * `printing.documents`).
 */
const STORE_DOCUMENTS = {
  unit_label: { printedAs: "unit_label", paper: "label", sent: null },
  contract: { printedAs: "rental_contract", paper: "a4", sent: "by_itself" },
  departure_inspection: { printedAs: "handover_protocol", paper: "a4", sent: "by_itself" },
  return_inspection: { printedAs: "return_protocol", paper: "a4", sent: "by_itself" },
  /** And what corrects, cancels or adds to one. */
  invoice: { printedAs: "invoice", paper: "a4", sent: "by_itself" },
  /** Comes out of the invoices' printer. */
  deposit_statement: { printedAs: "invoice", paper: "a4", sent: "by_hand" },
  incident_report: { printedAs: "incident_report", paper: "a4", sent: "by_hand" },
} as const satisfies Record<string, StoreDocument>;

type StoreDocuments = typeof STORE_DOCUMENTS;
type StoreDocumentType = keyof StoreDocuments;
type SentAs<Sent> = {
  [Type in StoreDocumentType]: StoreDocuments[Type]["sent"] extends Sent ? Type : never;
}[StoreDocumentType];

const ALL = Object.keys(STORE_DOCUMENTS) as StoreDocumentType[];

/** The documents of a reservation the store can send. */
export type ReservationDocumentType = SentAs<"by_itself" | "by_hand">;
export const RESERVATION_DOCUMENT_TYPES = ALL.filter(
  (type) => STORE_DOCUMENTS[type].sent !== null,
) as [ReservationDocumentType, ...ReservationDocumentType[]];

/** Those that go to the customer by themselves. */
export type AutoSentDocumentType = SentAs<"by_itself">;
export const AUTO_SENT_DOCUMENT_TYPES = ALL.filter(
  (type) => STORE_DOCUMENTS[type].sent === "by_itself",
) as [AutoSentDocumentType, ...AutoSentDocumentType[]];

/** What a printer is chosen for. */
export type PrintDocumentType = StoreDocuments[StoreDocumentType]["printedAs"];
export const PRINT_DOCUMENTS = Object.fromEntries(
  ALL.map((type) => [STORE_DOCUMENTS[type].printedAs, STORE_DOCUMENTS[type].paper]),
) as Record<PrintDocumentType, "a4" | "label">;

/** How a document listed as `type:id` is printed. */
export const printOfDocument = (key: string): { documentType: PrintDocumentType; id: string } => {
  const [type, id] = key.split(":");
  return { documentType: STORE_DOCUMENTS[type as ReservationDocumentType].printedAs, id };
};

/** Signed at the counter in one go: once finished they travel in one e-mail. */
const SIGNED_TOGETHER: readonly AutoSentDocumentType[] = ["contract", "departure_inspection"];

/** What is finished along with a document that was just signed. */
export const documentsSignedWith = (type: AutoSentDocumentType): readonly AutoSentDocumentType[] =>
  SIGNED_TOGETHER.includes(type) ? SIGNED_TOGETHER : [type];

/** What the customer reads: kept with the invoices, but named for what they are. */
export const RESERVATION_DOCUMENT_NAMES = [
  ...RESERVATION_DOCUMENT_TYPES,
  "credit_note",
  "supplement",
  "correction",
  "cancellation",
] as const;
export type ReservationDocumentName = (typeof RESERVATION_DOCUMENT_NAMES)[number];

/** A document an e-mail attached, as `email_logs.documents` keeps it. */
export interface SentReservationDocument {
  /** `type:id`, as the list of the reservation's documents names it. */
  key: string;
  name: ReservationDocumentName;
  number: string | null;
}
