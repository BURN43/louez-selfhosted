import type {
  DocumentEmailProblem,
  ReservationDocuments,
  SendReservationDocumentsInput,
} from "../../contracts/reservation-documents";

/** A reservation's documents and their e-mails (apps/web lib/reservations/document-email.ts). */
export interface ReservationDocumentsPort {
  /** Null when the store has no such reservation. */
  list: (scope: { storeId: string; reservationId: string }) => Promise<ReservationDocuments | null>;
  /** Sends them once, whatever `sendId` is asked twice; or says why not. */
  send: (
    input: SendReservationDocumentsInput & { storeId: string; userId: string },
  ) => Promise<DocumentEmailProblem | null>;
}
