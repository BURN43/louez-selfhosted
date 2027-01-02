import type { ReservationDocumentsPort } from "@louez/api/platform/ports/reservation-documents";

import { readReservationDocumentEmails, sendDocumentEmail } from "./document-email";

/** A reservation's documents and their e-mails (packages/api routers/dashboard/reservation-documents.ts). */
export const reservationDocumentsPort: ReservationDocumentsPort = {
  list: readReservationDocumentEmails,
  send: ({ sendId, ...email }) => sendDocumentEmail({ ...email, logId: sendId }),
};
