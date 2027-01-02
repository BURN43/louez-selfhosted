import {
  documentEmailErrors,
  listReservationDocumentsInput,
  listReservationDocumentsOutput,
  sendReservationDocumentsInput,
  sendReservationDocumentsOutput,
  setDocumentAutoSendInput,
  setDocumentAutoSendOutput,
} from "../../contracts/reservation-documents";
import { reservationErrors } from "../../contracts/reservations";
import { consumeRateLimit } from "../../platform/rate-limit";
import { setDocumentAutoSend } from "../../services/document-auto-send";
import { requirePort, sessionStoreProcedure } from "./session-procedures";
import { settingsUpdated } from "./settings-context";

/** A store sends a handful of documents an hour: this stops a runaway, never a day's work. */
const SENDS = { windowMs: 60 * 60_000, max: 120 };

const list = sessionStoreProcedure("reservations.listDocuments", {
  domain: "reservations",
  level: "read",
})
  .input(listReservationDocumentsInput)
  .output(listReservationDocumentsOutput)
  .handler(async ({ context, input }) => {
    const found = await requirePort(context.ports.reservationDocuments).list({
      storeId: context.actor.storeId,
      reservationId: input.reservationId,
    });
    if (!found) throw reservationErrors.notFound(input.reservationId);
    return found;
  });

const send = sessionStoreProcedure("reservations.sendDocuments", {
  domain: "reservations",
  level: "write",
})
  .input(sendReservationDocumentsInput)
  .output(sendReservationDocumentsOutput)
  .handler(async ({ context, input }) => {
    const port = requirePort(context.ports.reservationDocuments);
    const { storeId, credential } = context.actor;
    const { allowed } = await consumeRateLimit(`document-email:${storeId}`, SENDS);
    if (!allowed) throw documentEmailErrors.tooMany();
    const problem = await port.send({ ...input, storeId, userId: credential.userId });
    if (problem === "reservation_gone") throw reservationErrors.notFound(input.reservationId);
    if (problem) throw documentEmailErrors[problem]();
    return { to: input.to };
  });

const setAutoSend = sessionStoreProcedure("settings.setDocumentAutoSend", {
  domain: "settings",
  level: "write",
  role: "manage_settings",
})
  .input(setDocumentAutoSendInput)
  .output(setDocumentAutoSendOutput)
  .handler(async ({ context, input }) => {
    await setDocumentAutoSend(context.actor.storeId, input);
    settingsUpdated(context, "notifications");
    return { ok: true as const };
  });

export const dashboardReservationDocumentsRouter = { list, send, setAutoSend };
