import type { ReservationDocuments } from "@louez/api/contracts/reservation-documents";

/**
 * The newest e-mail that took what was finished last. An earlier one may have
 * taken the contract alone, before it was signed again with the report.
 */
export const emailOfFinished = (
  documents: ReadonlyArray<Pick<ReservationDocuments["documents"][number], "key" | "finishedAt">>,
  sent: ReservationDocuments["sent"],
) => {
  const finishedAt = Math.max(...documents.map((document) => Number(document.finishedAt)));
  const finished = documents.filter((document) => Number(document.finishedAt) === finishedAt);
  return sent.find(
    (email) =>
      Number(email.sentAt) >= finishedAt &&
      finished.every((document) => email.documents.some(({ key }) => key === document.key)),
  );
};
