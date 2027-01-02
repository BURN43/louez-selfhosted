import {
  cancelInvoiceInput,
  cancelInvoiceOutput,
  correctInvoiceInput,
  generateReservationInvoiceInput,
  generateReservationInvoiceOutput,
  getInvoiceCorrectionDraftInput,
  getInvoiceCorrectionDraftOutput,
  getInvoiceDraftInput,
  getInvoiceDraftOutput,
  getInvoiceSupplementDraftInput,
  getInvoiceSupplementDraftOutput,
  invoiceSupplementInput,
  issuedInvoiceOutput,
  previewInvoiceCorrectionOutput,
  recheckInvoiceTransmissionInput,
  recheckInvoiceTransmissionOutput,
} from "../../contracts/invoices";
import {
  checkAvailabilityInput,
  checkAvailabilityOutput,
  generateAccessUrlInput,
  generateAccessUrlOutput,
  reassignItemUnitInput,
  reassignItemUnitOutput,
  rejectReturnDateChangeInput,
  rejectReturnDateChangeOutput,
} from "../../contracts/reservation-actions";
import {
  setIdentityCheckedInput,
  setIdentityCheckedOutput,
} from "../../contracts/reservation-identity-check";
import { getStorefrontAvailability } from "../../services/availability";
import { rejectDateChangeRequest } from "../../services/date-change-requests";
import { createReservationAccessLink } from "../../services/reservation-access-link";
import { setReservationIdentityChecked } from "../../services/reservation-identity-check";
import { reassignReservationItemUnit } from "../../services/reservation-unit-move";
import { toORPCError } from "../../utils/orpc-error";
import { requirePort, sessionStoreProcedure } from "./session-procedures";
import { settingsActor } from "./settings-context";

const READ = { domain: "reservations", level: "read" } as const;
const WRITE = { domain: "reservations", level: "write" } as const;

/** The stock the online store would offer over a period, for a reservation typed by hand. */
export const checkAvailability = sessionStoreProcedure("reservations.checkAvailability", READ)
  .input(checkAvailabilityInput)
  .output(checkAvailabilityOutput)
  .handler(async ({ context, input }) => {
    try {
      return await getStorefrontAvailability({ store: context.store, ...input });
    } catch (error) {
      throw toORPCError(error);
    }
  });

export const rejectReturnDateChange = sessionStoreProcedure(
  "reservations.rejectReturnDateChange",
  WRITE,
)
  .input(rejectReturnDateChangeInput)
  .output(rejectReturnDateChangeOutput)
  .handler(async ({ context, input }) => {
    await rejectDateChangeRequest({ storeId: context.actor.storeId, ...input });
    context.ports.afterCommit({
      type: "reservation.dateChangeRejected",
      store: settingsActor(context).store,
      reservationId: input.reservationId,
    });
    return { ok: true as const };
  });

export const reassignItemUnit = sessionStoreProcedure("reservations.reassignItemUnit", WRITE)
  .input(reassignItemUnitInput)
  .output(reassignItemUnitOutput)
  .handler(async ({ context, input }) => {
    const moved = await reassignReservationItemUnit(
      { store: context.store, actorUserId: context.actor.credential.userId },
      input,
    );
    context.ports.afterCommit({
      type: "reservation.unitReassigned",
      store: settingsActor(context).store,
      ...moved,
    });
    return { ok: true as const };
  });

/** The team looked at the customer's identity document, or takes that back. */
export const setIdentityChecked = sessionStoreProcedure("reservations.setIdentityChecked", WRITE)
  .input(setIdentityCheckedInput)
  .output(setIdentityCheckedOutput)
  .handler(async ({ context, input }) => {
    const changed = await setReservationIdentityChecked(
      {
        storeId: context.actor.storeId,
        userId: context.actor.credential.userId,
        enabled: context.store.settings?.identityCheckEnabled === true,
      },
      input,
    );
    if (changed) {
      context.ports.afterCommit({
        type: "reservation.preparationChanged",
        store: settingsActor(context).store,
        reservationId: input.reservationId,
      });
    }
    return { changed };
  });

/** The link signs the customer in: it is never kept with the call's record. */
export const generateAccessUrl = sessionStoreProcedure("reservations.generateAccessUrl", WRITE)
  .meta({ secretOutput: true })
  .input(generateAccessUrlInput)
  .output(generateAccessUrlOutput)
  .handler(({ context, input }) =>
    createReservationAccessLink({
      store: context.store,
      reservationId: input.reservationId,
      urls: context.ports.urls,
    }),
  );

export const generateInvoice = sessionStoreProcedure("reservations.generateInvoice", WRITE)
  .input(generateReservationInvoiceInput)
  .output(generateReservationInvoiceOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).generateForReservation({
      storeId: context.actor.storeId,
      reservationId: input.reservationId,
      sendToCustomer: input.sendToCustomer,
    }),
  );

export const getInvoiceDraft = sessionStoreProcedure("reservations.getInvoiceDraft", READ)
  .input(getInvoiceDraftInput)
  .output(getInvoiceDraftOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).getDraft({
      storeId: context.actor.storeId,
      reservationId: input.reservationId,
    }),
  );

export const cancelInvoice = sessionStoreProcedure("reservations.cancelInvoice", WRITE)
  .input(cancelInvoiceInput)
  .output(cancelInvoiceOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).cancel({
      storeId: context.actor.storeId,
      invoiceId: input.invoiceId,
    }),
  );

export const getInvoiceCorrectionDraft = sessionStoreProcedure(
  "reservations.getInvoiceCorrectionDraft",
  READ,
)
  .input(getInvoiceCorrectionDraftInput)
  .output(getInvoiceCorrectionDraftOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).getCorrectionDraft({
      ...input,
      storeId: context.actor.storeId,
    }),
  );

export const previewInvoiceCorrection = sessionStoreProcedure(
  "reservations.previewInvoiceCorrection",
  READ,
)
  .input(correctInvoiceInput)
  .output(previewInvoiceCorrectionOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).previewCorrection({
      ...input,
      storeId: context.actor.storeId,
    }),
  );

export const correctInvoice = sessionStoreProcedure("reservations.correctInvoice", WRITE)
  .input(correctInvoiceInput)
  .output(issuedInvoiceOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).correct({ ...input, storeId: context.actor.storeId }),
  );

export const getInvoiceSupplementDraft = sessionStoreProcedure(
  "reservations.getInvoiceSupplementDraft",
  READ,
)
  .input(getInvoiceSupplementDraftInput)
  .output(getInvoiceSupplementDraftOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).getSupplementDraft({
      ...input,
      storeId: context.actor.storeId,
    }),
  );

export const previewInvoiceSupplement = sessionStoreProcedure(
  "reservations.previewInvoiceSupplement",
  READ,
)
  .input(invoiceSupplementInput)
  .output(getInvoiceDraftOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).previewSupplement({
      ...input,
      storeId: context.actor.storeId,
    }),
  );

export const issueInvoiceSupplement = sessionStoreProcedure(
  "reservations.issueInvoiceSupplement",
  WRITE,
)
  .input(invoiceSupplementInput)
  .output(issuedInvoiceOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).issueSupplement({
      ...input,
      storeId: context.actor.storeId,
    }),
  );

export const recheckInvoiceTransmission = sessionStoreProcedure(
  "reservations.recheckInvoiceTransmission",
  WRITE,
)
  .input(recheckInvoiceTransmissionInput)
  .output(recheckInvoiceTransmissionOutput)
  .handler(({ context, input }) =>
    requirePort(context.ports.invoices).recheckTransmission({
      storeId: context.actor.storeId,
      invoiceId: input.invoiceId,
    }),
  );
